/**
 * The engine guard (M3 privacy design 3.1 to 3.6, build part 4). Wired into
 * `run-checks.ts` for results that carry `sourced` (the interface is in the
 * comment there); providers move to sources in part 5.
 *
 * Two halves:
 * - **In the page** (`IN_PAGE_BODY`), one evaluation per piece: the node's
 *   protected-context verdict (flat-tree ancestry through `assignedSlot` and
 *   shadow hosts, `designMode`; 2.2, 2.3, 3.4a), the field rule (2.1:
 *   allow-list, contents withheld, live-value match on decoded values with
 *   normalisation), and, for composites, the guarded serialisation of 3.4a:
 *   a walk over the emitted nodes only, template content entered explicitly,
 *   `noscript` by its parsed form, all or nothing. Escaping happens only at
 *   serialisation. Any failure or unknown case gives "withheld" with a reason
 *   code.
 * - **In Node**: source resolution (Playwright handle or CDP backend id), the
 *   hosting frame chain read before and after the evaluation, then the pieces:
 *   `[redacted]` replacements and counts (3.5), fingerprints (3.6). Every page
 *   string goes through the existing sanitiser afterwards.
 *
 * The page-side code is plain JavaScript in a string: the TypeScript
 * configuration has no DOM library.
 */
import { createHash } from "node:crypto";
import type { CDPSession, Frame, JSHandle, Page } from "playwright";
import type { CheckContext, DeclaredText, Derivation, FrameKey, NodeRef, NoteSlot, SourcedEvidence, SourcedFingerprint, SourcedNote } from "../checks/types.ts";
import type { Evidence } from "../schema/index.ts";
import { MASK, TEXTBOX_ROLE_LIST } from "./sanitise.ts";
import type { Sanitiser } from "./sanitise.ts";

/** Fingerprint text for a part that is not plain (3.6). */
export const WITHHELD_PART = "[withheld]";

/** Attributes whose values a form field keeps (2.1). Every other attribute keeps its name only. */
export const FIELD_ATTRIBUTE_ALLOW_LIST: readonly string[] = [
  "type", "name", "id", "class", "form", "list", "autocomplete", "inputmode", "required", "disabled", "readonly", "multiple",
  "size", "minlength", "maxlength", "min", "max", "step", "pattern", "accept", "alt", "src", "width", "height", "title",
  "placeholder", "role", "tabindex", "hidden", "lang", "dir", "aria-label", "aria-labelledby", "aria-describedby",
  "aria-required", "aria-invalid", "aria-hidden", "aria-autocomplete", "aria-controls", "aria-expanded",
];

/** Most nodes a composite walk visits before it withholds the whole composite (3.4a, size cap before the cap). */
export const WALK_NODE_CAP = 5000;

/** Reason codes for a withheld piece. Fixed strings, no page text. */
export type WithheldReason =
  | "protected"
  | "protected-frame"
  | "value-match"
  | "not-element"
  | "detached"
  | "unsupported-document"
  | "unsupported-namespace"
  | "unsupported-kind"
  | "unsupported-source"
  | "unparsed-raw-text"
  | "template-unreachable"
  | "too-large"
  | "stale-frame"
  | "frame-chain"
  | "frame-chain-changed"
  | "resolution-failed"
  | "evaluation-failed"
  | "bad-range"
  | "closed-shadow"
  | "timeout"
  | "contains-field-or-box"
  | "axe-identity-unavailable"
  | "axe-not-unique"
  | "axe-frame-identity"
  | "axe-document-changed"
  | "frame-identity-changed"
  | "shared-value"
  | "unstable-chain"
  | "contains-protected-frame";

/** What the in-page evaluation returns. `probe` is the resolved node's `data-probe` value, only when asked (tests). */
export type InPageResult =
  | { readonly ok: true; readonly value: string; readonly count: number; readonly probe?: string | null; readonly frames?: boolean }
  | { readonly ok: false; readonly reason: WithheldReason; readonly probe?: string | null };

/** One step of a path from a document to a node: element index, non-whitespace text index, entry into a shadow root, entry into template content. */
export type PathStep = { readonly e: number } | { readonly t: number } | { readonly s: 1 } | { readonly c: 1 };

/** The in-page request: what to derive from the node. */
export interface InPageRequest {
  readonly op: "verdict" | "outer" | "startTag" | "startTagAndText" | "textRange" | "attr" | "id" | "locator" | "accguard";
  readonly name?: string;
  readonly start?: number;
  readonly end?: number;
  readonly roles: readonly string[];
  readonly allow: readonly string[];
  readonly cap: number;
  /** Test-only probe hook: a forced failure, or a forced timeout of `ms`, at the walk's n-th node. */
  readonly hook?: { readonly at: number; readonly kind: "failure" | "timeout"; readonly ms: number };
  /** Test-only: return the resolved node's `data-probe` value. */
  readonly probe?: boolean;
}

/**
 * The nodes the engine found through CDP for one document (`DocGuard`),
 * resolved from their backend node ids in the same isolated world as the
 * piece's node (3.9): `closed`, nodes slotted into a protected slot of a
 * closed root (Q80); `manual`, hosts of shadow roots whose slot assignment is
 * manual or unreadable (3.8 rule 2: every light-DOM child of such a host, and
 * everything inside its root, is protected); `framed`, frame owner elements
 * withheld under 3.8 rule 1 (a composite holding one is withheld whole).
 */
export interface InPageLists {
  readonly closed: readonly unknown[];
  readonly manual: readonly unknown[];
  readonly framed: readonly unknown[];
}

/**
 * The in-page function body. Arguments: `node`, `req` (an `InPageRequest`),
 * `lists` (`InPageLists`). It runs only in an engine-owned isolated world
 * (3.9), so the built-ins it calls are not the page's. Returns an
 * `InPageResult`. Every exception becomes `{ ok: false }`.
 */
export const IN_PAGE_BODY = String.raw`
var MASK = "[redacted]";
var HTML_NS = "http://www.w3.org/1999/xhtml", SVG_NS = "http://www.w3.org/2000/svg", MATH_NS = "http://www.w3.org/1998/Math/MathML";
var VOID = { area:1, base:1, basefont:1, bgsound:1, br:1, col:1, embed:1, frame:1, hr:1, img:1, input:1, keygen:1, link:1, meta:1, param:1, source:1, track:1, wbr:1 };
var RAW = { style:1, script:1, xmp:1, iframe:1, noembed:1, noframes:1, plaintext:1 };
/* Raw text the guard does not parse (3.4a, raw text fragments): script source
   and markup-bearing raw text can hold strings bound for a protected context
   or a field's value in another form (JS escapes). Its text is withheld whole
   (count 1) wherever it is emitted; style text is kept. */
var OPAQUE = { script:1, xmp:1, iframe:1, noembed:1, noframes:1, plaintext:1 };
function opaqueParent(t) { var p = t.parentNode; return !!(p && p.nodeType === 1 && isHtml(p) && OPAQUE[XML ? p.localName : local(p)] === 1); }
var FIELD = { input:1, textarea:1, select:1 };
var allow = {}; for (var i = 0; i < req.allow.length; i++) allow[req.allow[i]] = 1;
function Fail(reason) { this.reason = reason; }
function lower(s) { return String(s).replace(/[A-Z]/g, function (c) { return String.fromCharCode(c.charCodeAt(0) + 32); }); }
function isHtml(el) { return el.namespaceURI === HTML_NS; }
function local(el) { return isHtml(el) ? lower(el.localName) : el.localName; }
function attrOf(el, name) {
  for (var i = 0; i < el.attributes.length; i++) { var a = el.attributes[i]; if (a.namespaceURI === null && lower(a.name) === name) return a.value; }
  return null;
}
function isBox(el) {
  var ce = attrOf(el, "contenteditable");
  if (ce !== null && lower(ce.trim()) !== "false") return true;
  var role = attrOf(el, "role");
  if (role === null) return false;
  var toks = role.split(/[\t\n\f\r ]+/);
  for (var i = 0; i < toks.length; i++) if (toks[i] !== "" && req.roles.indexOf(lower(toks[i])) !== -1) return true;
  return false;
}
function isField(el) { return el.nodeType === 1 && isHtml(el) && FIELD[local(el)] === 1; }
/* Q85: an area made editable by CSS alone (-webkit-user-modify: read-write or
   read-write-plaintext-only, from a stylesheet or a style attribute) is
   typeable in Chromium, so it is a box. The computed value is read in this
   isolated world; a field element itself is left to the field rule (2.1).
   Unreadable (no view, as in template content, or any exception): false, the
   node keeps its other rules. */
function cssBox(el) {
  if (isField(el)) return false;
  try {
    var d = el.ownerDocument, v = d ? d.defaultView : null;
    if (!v) return false;
    var m = v.getComputedStyle(el).webkitUserModify;
    return typeof m === "string" && m.slice(0, 10) === "read-write";
  } catch (e) { return false; }
}
function isOption(el) { return el.nodeType === 1 && isHtml(el) && (local(el) === "option" || local(el) === "optgroup"); }
/* Flat-tree parent: the assigned slot, else the parent, a shadow root's host. */
function flatParent(n) {
  var p = n.assignedSlot ? n.assignedSlot : n.parentNode;
  if (p && p.nodeType === 11) { if (p.host) return p.host; return { fragment: p }; }
  return p;
}
/* The verdict of a node: "plain", "protected", or throws Fail. The node itself
   counts when it is a box or an option; a field element itself is not protected
   (2.1), but its contents are. Template content resolves to its template. */
function verdict(n, templateOf) {
  var self = n;
  var cur = n, first = true;
  while (cur) {
    if (cur.fragment) {
      var t = templateOf ? templateOf(cur.fragment) : null;
      if (!t) t = hostTemplate(cur.fragment);
      if (!t) throw new Fail("detached");
      cur = t; first = false; continue;
    }
    if (cur.nodeType === 9) break;
    if (closedNodes.indexOf(cur) !== -1) return "protected";
    /* 3.8 rule 2: a node whose tree parent is a manual (or unreadable-mode)
       shadow root, or (Q83) a light-DOM child of that root's host, whatever
       its current assignment. */
    var tp = cur.parentNode;
    if (tp && tp.nodeType === 11 && tp.host && manualHosts.indexOf(tp.host) !== -1) return "protected";
    if (tp && tp.nodeType === 1 && manualHosts.indexOf(tp) !== -1) return "protected";
    if (cur.nodeType === 1) {
      if (isBox(cur) || cssBox(cur)) return "protected";
      if (isOption(cur)) return "protected";
      if (!first && isField(cur)) return "protected";
    }
    first = false;
    cur = flatParent(cur);
  }
  if (!cur) throw new Fail("detached");
  if (lower(String(cur.designMode)) === "on") return "protected";
  return "plain";
}
/* The template whose content is frag, searched from the node's document
   through template content and open shadow roots (3.4a: an inert node takes
   its host template's context). The content's owner document is the inert
   template document, so the search starts from this frame's document. Not
   found (a template outside the document, or under a closed shadow root):
   null, and the caller fails closed. */
function hostTemplate(frag) {
  var doc = typeof document === "object" ? document : null;
  if (!doc || !doc.documentElement) return null;
  var stack = [doc], seen = 0;
  while (stack.length) {
    var r = stack.pop();
    var all = r.querySelectorAll("*");
    for (var i = 0; i < all.length; i++) {
      var el = all[i];
      if (++seen > 200000) throw new Fail("too-large");
      if (el.shadowRoot) stack.push(el.shadowRoot);
      if (el.namespaceURI === HTML_NS && el.localName === "template" && el.content) {
        if (el.content === frag) return el;
        stack.push(el.content);
      }
    }
  }
  return null;
}
function documentOf(n) { return n.ownerDocument || n; }
/* HTML and XHTML documents are walked (3.4a). XML is true in an XHTML
   document: the serialiser then follows the XML serialisation of outerHTML. */
var XML = false;
function checkDocument(doc) {
  if (doc.contentType === "text/html") { XML = false; return; }
  if (doc.contentType === "application/xhtml+xml") { XML = true; return; }
  throw new Fail("unsupported-document");
}
/* 2.1 normalisation: NFC, case-folded, whitespace runs collapsed, trimmed. */
function norm(s) { return String(s).normalize("NFC").toLowerCase().replace(/\s+/g, " ").trim(); }
function addValue(vals, v) { if (typeof v === "string") { var n = norm(v); if (n !== "") vals.push(n); } }
function fieldValues(el, vals) {
  var name = local(el);
  if (name === "input" || name === "textarea") { addValue(vals, el.value); addValue(vals, el.defaultValue); }
  if (name === "select") { for (var i = 0; i < el.options.length; i++) optionValues(el.options[i], vals); }
  if (name === "input" && el.list) { for (var j = 0; j < el.list.options.length; j++) optionValues(el.list.options[j], vals); }
}
function optionValues(o, vals) { addValue(vals, o.text); addValue(vals, o.label); addValue(vals, o.value); }
function matches(vals, s) { var n = norm(s); if (n === "") return false; for (var i = 0; i < vals.length; i++) if (n.indexOf(vals[i]) !== -1) return true; return false; }
/* Serialisation escapes (HTML fragment serialisation algorithm). */
function escText(s) { return s.replace(/&/g, "&amp;").replace(/ /g, "&nbsp;").replace(/</g, "&lt;").replace(/>/g, "&gt;"); }
function escAttr(s) { return s.replace(/&/g, "&amp;").replace(/ /g, "&nbsp;").replace(/"/g, "&quot;"); }
/* XML serialisation escapes (XHTML): no named entities, no raw text. */
function escTextFor(s) { return XML ? s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;") : escText(s); }
function escAttrFor(s) {
  if (!XML) return escAttr(s);
  return s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/\t/g, "&#9;").replace(/\n/g, "&#10;").replace(/\r/g, "&#13;");
}
function attrName(a) {
  var n;
  if (a.namespaceURI === null) n = a.localName;
  else if (a.namespaceURI === "http://www.w3.org/XML/1998/namespace") n = "xml:" + a.localName;
  else if (a.namespaceURI === "http://www.w3.org/2000/xmlns/") n = a.localName === "xmlns" ? "xmlns" : "xmlns:" + a.localName;
  else if (a.namespaceURI === "http://www.w3.org/1999/xlink") n = "xlink:" + a.localName;
  else throw new Fail("unsupported-namespace");
  /* In XHTML the serialiser writes the attribute's own prefix: only the usual one is modelled. */
  if (XML && a.name !== n) throw new Fail("unsupported-namespace");
  return n;
}
function tagName(el) {
  if (el.namespaceURI !== HTML_NS && el.namespaceURI !== SVG_NS && el.namespaceURI !== MATH_NS) throw new Fail("unsupported-namespace");
  if (!XML) return local(el);
  /* XHTML: the qualified name, case kept; a prefixed element is not modelled. */
  if (el.prefix !== null) throw new Fail("unsupported-namespace");
  return el.localName;
}
/* One start tag under the field rule when the element is a field, and the
   live-value match of vals on every attribute value. extra: a namespace
   declaration the XML serialiser adds right after the name (XHTML). */
function startTag(el, vals, st, extra, scope) {
  var field = isField(el);
  var out = "<" + tagName(el) + (extra || "");
  /* XHTML: prefixes declared in the composite so far (scope, updated here); an
     xlink attribute whose prefix is not declared gets the declaration the XML
     serialiser writes just before it. */
  if (XML && scope) for (var j = 0; j < el.attributes.length; j++) {
    var d = el.attributes[j];
    if (d.namespaceURI === "http://www.w3.org/2000/xmlns/" && d.localName !== "xmlns") scope[d.localName] = d.value;
  }
  for (var i = 0; i < el.attributes.length; i++) {
    var a = el.attributes[i], name = attrName(a), ln = lower(name);
    if (XML && scope && a.namespaceURI === "http://www.w3.org/1999/xlink" && scope.xlink !== a.namespaceURI) {
      out += ' xmlns:xlink="' + a.namespaceURI + '"';
      scope.xlink = a.namespaceURI;
    }
    if (field && (ln === "checked" || ln === "selected")) continue;
    var hit = matches(vals, a.value);
    if (hit && (!field || allow[ln] === 1)) st.valueHit = true; /* an allow-listed (kept) value that holds a live value */
    if ((field && allow[ln] !== 1) || hit) {
      out += " " + name + '="' + MASK + '"';
      if (a.value !== "") st.count++;
      else out = out.slice(0, out.length - MASK.length - 1) + '"';
      continue;
    }
    out += " " + name + '="' + escAttrFor(a.value) + '"';
  }
  return out + ">";
}
/* XHTML: the default-namespace declaration of the element, the namespace its
   children inherit, and the declaration the serialiser adds when the element's
   namespace differs from the inherited one (XML serialisation). */
function xmlNamespace(el, inherited) {
  var declared = null;
  for (var i = 0; i < el.attributes.length; i++) {
    var a = el.attributes[i];
    if (a.namespaceURI === "http://www.w3.org/2000/xmlns/" && a.localName === "xmlns") declared = a.value;
  }
  if (declared !== null) {
    if (declared !== el.namespaceURI) throw new Fail("unsupported-namespace");
    return { extra: "", ns: el.namespaceURI };
  }
  if (el.namespaceURI === inherited) return { extra: "", ns: inherited };
  return { extra: ' xmlns="' + escAttrFor(el.namespaceURI) + '"', ns: el.namespaceURI };
}
function templateResolver(root) {
  /* Map each template content fragment met in the walk to its template. */
  var map = [];
  return {
    add: function (t) { map.push([t.content, t]); },
    of: function (frag) { for (var i = 0; i < map.length; i++) if (map[i][0] === frag) return map[i][1]; return null; },
  };
}
/* The guarded walk (3.4a). Emits exactly what outerHTML would emit for the
   node, with protected nodes replaced whole, fields under the field rule, and
   the live-value match of every contained field on every attribute and text. */
function walkOuter(root, vals, st) {
  var out = "";
  function visit(n, parentRaw, inheritedNs, parentScope) {
    st.nodes++;
    if (st.nodes > req.cap) throw new Fail("too-large");
    probeHook(st);
    if (n.nodeType === 3) {
      if (verdict(n, st.templates.of) === "protected") { if (n.data !== "") { out += MASK; st.count++; } return; }
      if (matches(vals, n.data)) { out += MASK; st.count++; return; }
      out += parentRaw ? n.data : escTextFor(n.data);
      return;
    }
    if (n.nodeType === 8) {
      if (matches(vals, n.data)) { out += "<!--" + MASK + "-->"; st.count++; return; }
      out += "<!--" + n.data + "-->"; return;
    }
    if (n.nodeType === 7 || n.nodeType === 4) throw new Fail("unsupported-document");
    if (n.nodeType !== 1) throw new Fail("not-element");
    /* 3.8 (Q83): the start tag of a frame owner withheld under rule 1 never reaches a composite. */
    if (framedHosts.indexOf(n) !== -1) throw new Fail("contains-protected-frame");
    if (verdict(n, st.templates.of) === "protected") { out += MASK; st.count++; return; }
    /* In XHTML, names keep their case: <BR> is not the void br element. */
    var name = XML ? n.localName : local(n);
    if (isFrameOwner(n)) st.frames = true;
    var nsInfo = XML ? xmlNamespace(n, inheritedNs) : { extra: "", ns: inheritedNs };
    var scope = {}; for (var pk in parentScope) scope[pk] = parentScope[pk];
    var tag = startTag(n, vals, st, nsInfo.extra, scope);
    var isTemplate = isHtml(n) && name === "template";
    if (isTemplate && !n.content) throw new Fail("template-unreachable");
    var kids = isTemplate ? n.content.childNodes : n.childNodes;
    if (XML && kids.length === 0) {
      /* XML serialisation of a childless element: " />" for an HTML void element, "/>" outside HTML. */
      if (isHtml(n) && VOID[name] === 1) { out += tag.slice(0, -1) + " />"; return; }
      if (!isHtml(n)) { out += tag.slice(0, -1) + "/>"; return; }
    }
    out += tag;
    if (!XML && isHtml(n) && VOID[name] === 1) return;
    if (isTemplate) {
      st.templates.add(n);
      for (var t = 0; t < kids.length; t++) visit(kids[t], false, nsInfo.ns, scope);
    } else if (isHtml(n) && (name === "textarea" || OPAQUE[name] === 1)) {
      if (n.textContent !== "") { out += MASK; st.count++; }
    } else if (!XML && isHtml(n) && name === "noscript" && n.childNodes.length === 1 && n.firstChild.nodeType === 3 && /[<&]/.test(n.firstChild.data)) {
      /* noscript parsed with scripting on: one raw text node whose markup this guard does not parse. */
      out += MASK; st.count++;
    } else {
      /* XHTML has no raw text elements: script and style text is escaped. */
      var raw = !XML && isHtml(n) && (RAW[name] === 1 || name === "noscript");
      for (var c = 0; c < kids.length; c++) visit(kids[c], raw, nsInfo.ns, scope);
    }
    out += "</" + tagName(n) + ">";
  }
  visit(root, false, null, {});
  return out;
}
/* Every live value of every field the walk would emit (its own, and template content). */
function collectValues(root, vals) {
  var stack = [root];
  while (stack.length) {
    var n = stack.pop();
    if (n.nodeType !== 1 && n.nodeType !== 11) continue;
    if (n.nodeType === 1 && isField(n)) fieldValues(n, vals);
    if (n.nodeType === 1 && isHtml(n) && local(n) === "option") optionValues(n, vals);
    if (n.nodeType === 1 && isHtml(n) && local(n) === "template" && n.content) stack.push(n.content);
    for (var i = 0; i < n.childNodes.length; i++) stack.push(n.childNodes[i]);
  }
}
/* True when n is in this world's document, or in template content (whose
   template the verdict then finds from this document, or fails closed). A node
   of another document is never judged with this document's context. */
function inThisDocument(n) {
  var cur = n;
  for (var guard = 0; cur && guard < 100000; guard++) {
    if (cur.nodeType === 9) return cur === document;
    if (cur.nodeType === 11) { if (cur.host) { cur = cur.host; continue; } return true; }
    cur = cur.parentNode;
  }
  return false;
}
/* Test-only probe hook (design 4.2): a forced failure, or a forced timeout (busy wait) at the n-th walked node. */
function probeHook(st) {
  var h = req.hook;
  if (!h || st.nodes !== h.at) return;
  if (h.kind === "failure") throw new Fail("evaluation-failed");
  var until = Date.now() + h.ms; while (Date.now() < until) { /* forced composite walk timeout */ }
}
var closedNodes = [], manualHosts = [], framedHosts = [];
/* A frame owner element: a composite or start tag that emits one reports it (Q83), so the piece's own document joins the chain comparison. */
var FRAME_OWNER = { iframe:1, frame:1, object:1, embed:1 };
function isFrameOwner(el) { return el.nodeType === 1 && isHtml(el) && FRAME_OWNER[local(el)] === 1; }
function main() {
try {
  if (!node || (node.nodeType !== 1 && node.nodeType !== 3)) return { ok: false, reason: "not-element" };
  if (!lists || !lists.closed || !lists.manual || !lists.framed) return { ok: false, reason: "stale-frame" };
  closedNodes = lists.closed; manualHosts = lists.manual; framedHosts = lists.framed;
  if (!inThisDocument(node)) return { ok: false, reason: "stale-frame" };
  var doc = documentOf(node);
  checkDocument(doc);
  var st = { count: 0, nodes: 0, frames: false, templates: templateResolver(node) };
  var op = req.op;
  if (op === "startTagAndText") {
    if (node.nodeType !== 3 || !node.parentNode || node.parentNode.nodeType !== 1) return { ok: false, reason: "not-element" };
    var parent = node.parentNode;
    if (verdict(parent, null) === "protected") return { ok: false, reason: "protected" };
    if (framedHosts.indexOf(parent) !== -1) return { ok: false, reason: "contains-protected-frame" };
    var pv = []; if (isField(parent)) fieldValues(parent, pv);
    var tag = startTag(parent, pv, st);
    var text;
    if (verdict(node, null) === "protected" || opaqueParent(node)) text = node.data === "" ? "" : (st.count++, MASK);
    else if (matches(pv, node.data)) { text = MASK; st.count++; }
    else text = (!XML && isHtml(parent) && (RAW[local(parent)] === 1 || local(parent) === "noscript")) ? node.data : escTextFor(node.data);
    return { ok: true, value: tag + text, count: st.count, frames: isFrameOwner(parent) };
  }
  if (node.nodeType !== 1 && op !== "textRange") return { ok: false, reason: "not-element" };
  if (op === "verdict") return verdict(node, null) === "protected" ? { ok: false, reason: "protected" } : { ok: true, value: "", count: 0 };
  if (verdict(node, null) === "protected") return { ok: false, reason: "protected" };
  var own = []; if (node.nodeType === 1 && isField(node)) fieldValues(node, own);
  /* 2.1 live-value match: a field's own snippet (its start tag, or its outer
     markup) that contains one of its live values is withheld whole, never
     masked in place. Inside a composite whose source is not the field, the
     match masks values in place (3.4a). */
  if (op === "startTag") {
    if (framedHosts.indexOf(node) !== -1) return { ok: false, reason: "contains-protected-frame" };
    var tagOnly = startTag(node, own, st);
    if (isField(node) && st.valueHit) return { ok: false, reason: "value-match" };
    return { ok: true, value: tagOnly, count: st.count, frames: isFrameOwner(node) };
  }
  if (op === "attr" || op === "id") {
    var an = op === "id" ? "id" : lower(String(req.name));
    var v = attrOf(node, an);
    if (v === null) return { ok: true, value: "", count: 0 };
    if (isField(node) && (an === "checked" || an === "selected" || allow[an] !== 1)) return { ok: false, reason: "value-match" };
    if (matches(own, v)) return { ok: false, reason: "value-match" };
    return { ok: true, value: v, count: 0 };
  }
  if (op === "locator") {
    /* Engine syntax: tag:nth-of-type chains, " >> " into a shadow root (frames are prefixed in Node with " >>> "). */
    var segs = [], hostEl = node;
    while (hostEl && hostEl.nodeType === 1) {
      var chain = [], c = hostEl;
      while (c && c.nodeType === 1) {
        var k = 1; for (var sb = c.previousElementSibling; sb; sb = sb.previousElementSibling) if (sb.localName === c.localName) k++;
        chain.unshift(local(c) + ":nth-of-type(" + k + ")");
        c = c.parentNode;
      }
      segs.unshift(chain.join(" > "));
      if (c && c.nodeType === 11) { if (!c.host) throw new Fail("detached"); hostEl = c.host; }
      else if (c && c.nodeType === 9) hostEl = null;
      else throw new Fail("detached");
    }
    var loc = segs.join(" >> ");
    if (matches(own, loc)) return { ok: false, reason: "value-match" };
    return { ok: true, value: loc, count: 0 };
  }
  if (op === "accguard") {
    /* 2.1: an accessible name or value is withheld if its node is, or contains, a field or a box (light DOM, open shadow roots, template content). */
    if (isField(node) || isBox(node) || cssBox(node)) return { ok: false, reason: "contains-field-or-box" };
    var stk = [node];
    if (node.shadowRoot) stk.push(node.shadowRoot);
    while (stk.length) {
      var sn = stk.pop();
      for (var ch = sn.firstChild; ch; ch = ch.nextSibling) {
        if (ch.nodeType !== 1) continue;
        if (isField(ch) || isBox(ch) || cssBox(ch)) return { ok: false, reason: "contains-field-or-box" };
        stk.push(ch);
        if (ch.shadowRoot) stk.push(ch.shadowRoot);
        if (isHtml(ch) && local(ch) === "template" && ch.content) stk.push(ch.content);
      }
    }
    return { ok: true, value: "", count: 0 };
  }
  if (op === "outer") {
    var vals = []; collectValues(node, vals);
    if (isField(node)) {
      var own2 = []; fieldValues(node, own2);
      var probeSt = { count: 0, nodes: 0, valueHit: false };
      startTag(node, own2, probeSt);
      if (probeSt.valueHit) return { ok: false, reason: "value-match" };
    }
    var outer = walkOuter(node, vals, st);
    return { ok: true, value: outer, count: st.count, frames: st.frames };
  }
  if (op === "textRange") {
    var start = req.start, end = req.end;
    if (typeof start !== "number" || typeof end !== "number" || start < 0 || end < start) return { ok: false, reason: "bad-range" };
    if (!XML && node.nodeType === 1 && isHtml(node) && local(node) === "noscript" && node.childNodes.length === 1 && node.firstChild.nodeType === 3 && /[<&]/.test(node.firstChild.data)) return { ok: false, reason: "unparsed-raw-text" };
    var rv = []; collectValues(node, rv);
    var texts = [];
    (function gather(n) {
      st.nodes++;
      if (st.nodes > req.cap) throw new Fail("too-large");
      probeHook(st);
      if (n.nodeType === 3) { texts.push(n); return; }
      for (var k = 0; k < n.childNodes.length; k++) gather(n.childNodes[k]);
    })(node);
    var outText = "", pos = 0;
    for (var q = 0; q < texts.length; q++) {
      var tn = texts[q], len = tn.data.length, a0 = Math.max(start, pos), a1 = Math.min(end, pos + len);
      if (a1 > a0) {
        var piece = tn.data.slice(a0 - pos, a1 - pos);
        if (verdict(tn, null) === "protected" || opaqueParent(tn) || matches(rv, piece)) { outText += MASK; st.count++; }
        else outText += piece;
      }
      pos += len;
    }
    if (end > pos) return { ok: false, reason: "bad-range" };
    return { ok: true, value: outText, count: st.count };
  }
  return { ok: false, reason: "unsupported-kind" };
} catch (e) {
  return { ok: false, reason: e instanceof Fail ? e.reason : "evaluation-failed" };
}
}
var result = main();
if (req.probe) {
  var pk = null;
  try { var pe = node && node.nodeType === 1 ? node : node && node.parentNode; pk = pe && pe.getAttribute ? pe.getAttribute("data-probe") : null; } catch (e) { pk = null; }
  result.probe = pk;
}
return result;
`;

/** The in-page function, as Playwright and CDP `callFunctionOn` take it. */
// eslint-disable-next-line @typescript-eslint/no-implied-eval
const inPageFunction = new Function("node", "req", "lists", IN_PAGE_BODY) as (node: unknown, req: InPageRequest, lists: InPageLists) => InPageResult;
export const IN_PAGE_FUNCTION_SOURCE: string = inPageFunction.toString();

function request(op: InPageRequest["op"], extra: Partial<InPageRequest> = {}): InPageRequest {
  return { op, roles: TEXTBOX_ROLE_LIST, allow: FIELD_ATTRIBUTE_ALLOW_LIST, cap: WALK_NODE_CAP, ...extra };
}

/** Guard timeout per piece (3.3: a resolution past the guard timeout is withheld). */
export const GUARD_TIMEOUT_MS = 5000;

/** The kind of a piece, as the probe reports it. */
export type PieceKind = `snippet:${"outer" | "startTag" | "startTagAndText" | "textRange"}` | Exclude<Derivation["kind"], "snippet">;

export const pieceKind = (d: Derivation): PieceKind => (d.kind === "snippet" ? `snippet:${d.shape}` : d.kind);

/** One probe entry (design 4.2): per piece, its kind, verdict, count, and the resolved node's `data-probe` key. */
export interface ProbeEntry {
  readonly pieceKind: PieceKind;
  readonly verdict: "plain" | "withheld";
  readonly reason?: WithheldReason;
  readonly count: number;
  readonly probeKey: string | null;
}

/**
 * Test-only, in-memory probe seam (design 4.2). A measurement only: it never
 * decides anything and is never written to disk. The two hooks force a
 * failure, or a timeout, at the n-th node of a composite walk (3.4a, qx218).
 */
export interface PrivacyProbe {
  record(entry: ProbeEntry): void;
  readonly forceCompositeWalkFailure?: { readonly atNode: number };
  readonly forceCompositeWalkTimeout?: { readonly atNode: number };
  /**
   * Test-only: runs after the in-page read and before the second frame-identity
   * read (to re-navigate or move a frame). Receives the Playwright `Frame` whose
   * piece is being read; zero-argument hooks stay valid.
   */
  readonly betweenReads?: (frame: Frame) => Promise<void>;
  /** Test-only: the DOM event log's set-up fails for every frame this returns true for (no working log there). */
  readonly failEventLog?: (frame: Frame) => boolean;
}

/** Options for the guard. */
export interface DeriveOptions {
  /** Test-only probe seam. */
  readonly probe?: PrivacyProbe;
  /** Guard timeout per piece; default `GUARD_TIMEOUT_MS` (250 ms when a forced timeout is set). */
  readonly timeoutMs?: number;
  /** The DOM event log of the run window; required to accept an `axeTarget` source (3.3). */
  readonly domLog?: DomEventLog;
  /**
   * Epoch milliseconds after which no piece is derived (the per-provider guard
   * budget, 3.3): a piece started later is withheld at once, and a piece's own
   * timeout never runs past it.
   */
  readonly deadline?: number;
  /** Sessions and per-frame reads shared across pieces; when absent, each piece makes and disposes its own. */
  readonly cache?: GuardCache;
}

/* The axe identity condition (3.3): conditional, never called proven. */

/** The CDP events that end selector identity for a document (3.3), plus character data. */
export const LOGGED_EVENTS: readonly string[] = [
  "DOM.childNodeInserted",
  "DOM.childNodeRemoved",
  "DOM.childNodeCountUpdated",
  "DOM.attributeModified",
  "DOM.attributeRemoved",
  "DOM.characterDataModified",
  "DOM.shadowRootPushed",
  "DOM.shadowRootPopped",
  "DOM.pseudoElementAdded",
  "DOM.documentUpdated",
  "Page.frameNavigated",
  "Page.frameAttached",
  "Page.frameDetached",
];

/**
 * An engine-owned CDP DOM event log, one session per frame target, separate
 * from `cdpFor`. Same-process frames share their page's session, so an event
 * on that session marks every frame on it (conservative).
 */
export interface DomEventLog {
  /** True when the frame's session logged an event, or its set-up failed, since `start`. */
  changed(frame: Frame): boolean;
  /**
   * The number of events logged so far on the frame's session; `null` when
   * the frame has no working log. Two equal readings mean no logged event
   * reached that session in between (used to reuse per-frame guard reads).
   */
  generation(frame: Frame): number | null;
  /**
   * Resolves once every event the frames' sessions sent before the call has
   * been counted (one command round trip per distinct session), so a
   * mutation made just before is in the next `generation` reading.
   */
  flush?(frames: readonly Frame[]): Promise<void>;
  stop(): Promise<void>;
}

/** Longest set-up of the log for one frame target; past it, that frame reads as changed. */
export const LOG_SETUP_TIMEOUT_MS = 3000;

/**
 * The frame whose CDP target hosts `frame`'s document: the frame itself when
 * it is out of process (it has its own target), else the nearest such
 * ancestor, else the main frame. `hasOwn` says whether a child frame has its
 * own target.
 */
async function hostingRoot(frame: Frame, hasOwn: (f: Frame) => Promise<boolean>): Promise<Frame> {
  let cur: Frame = frame;
  for (let parent = cur.parentFrame(); parent !== null; parent = cur.parentFrame()) {
    if (await hasOwn(cur)) return cur;
    cur = parent;
  }
  return cur;
}

/** Start the log for every frame of the target: `DOM.enable`, a pierced `DOM.getDocument`, `Page.enable`, then the events. */
export async function startDomEventLog(ctx: Pick<CheckContext, "frames" | "page">, probe?: PrivacyProbe): Promise<DomEventLog> {
  const sessions: CDPSession[] = [];
  const sessionOf = new Map<Frame, CDPSession | null>();
  const counts = new Map<CDPSession, number>();
  const context = ctx.page.context();
  const open = async (target: Frame | null): Promise<CDPSession | null> => {
    try {
      const s = target === null ? await context.newCDPSession(ctx.page) : await context.newCDPSession(target);
      sessions.push(s);
      counts.set(s, 0);
      for (const ev of LOGGED_EVENTS) s.on(ev as never, () => counts.set(s, (counts.get(s) ?? 0) + 1));
      await s.send("DOM.enable");
      await s.send("Page.enable");
      await s.send("DOM.getDocument", { depth: -1, pierce: true });
      return s;
    } catch {
      return null;
    }
  };
  // A set-up that does not finish in time (a busy frame) counts as failed: the
  // frame reads as changed. Its pending session is detached by `stop`.
  const main = await withTimeout(open(null), LOG_SETUP_TIMEOUT_MS, null);
  // An out-of-process frame needs its own session; a same-process one refuses
  // and shares the session of the target hosting it (the page's, or that of
  // the out-of-process frame it is nested in).
  const own = new Map<Frame, Promise<boolean>>();
  const hasOwn = (f: Frame): Promise<boolean> => {
    let p = own.get(f);
    if (p === undefined) {
      p = context.newCDPSession(f).then(
        async (probe) => {
          await probe.detach().catch(() => undefined);
          return true;
        },
        () => false,
      );
      own.set(f, p);
    }
    return p;
  };
  const opened = new Map<Frame, CDPSession | null>();
  for (const info of ctx.frames) {
    if (info.parent === null) {
      sessionOf.set(info.frame, main);
      continue;
    }
    if (!info.readable) {
      sessionOf.set(info.frame, null); // never a source anyway (frameUsable)
      continue;
    }
    const s = await withTimeout(
      (async (): Promise<CDPSession | null> => {
        const root = await hostingRoot(info.frame, hasOwn);
        if (root.parentFrame() === null) return main;
        if (!opened.has(root)) opened.set(root, await open(root));
        return opened.get(root) ?? null;
      })(),
      LOG_SETUP_TIMEOUT_MS,
      null,
    );
    sessionOf.set(info.frame, s);
  }
  if (probe?.failEventLog !== undefined) for (const info of ctx.frames) if (probe.failEventLog(info.frame)) sessionOf.set(info.frame, null);
  return {
    changed(frame: Frame): boolean {
      const s = sessionOf.get(frame);
      return s === undefined || s === null || (counts.get(s) ?? 1) > 0;
    },
    generation(frame: Frame): number | null {
      const s = sessionOf.get(frame);
      return s === undefined || s === null ? null : (counts.get(s) ?? null);
    },
    async flush(frames: readonly Frame[]): Promise<void> {
      const distinct = new Set<CDPSession>();
      for (const f of frames) {
        const s = sessionOf.get(f);
        if (s !== undefined && s !== null) distinct.add(s);
      }
      // Any command works: its response comes after the events the session sent before it.
      await Promise.all([...distinct].map((s) => s.send("Runtime.evaluate", { expression: "0", returnByValue: true }).catch(() => undefined)));
    },
    async stop(): Promise<void> {
      for (const s of sessions) await s.detach().catch(() => undefined);
    },
  };
}

/**
 * Engine CDP sessions and per-frame reads shared by the pieces of one guard
 * run (one provider, or one `derivePiece` call when none is given). Sessions
 * are the engine's own, separate from `cdpFor` and from the DOM event log,
 * and are detached by `dispose`. The closed-slot read of a frame is reused
 * only while the DOM event log shows no event on that frame's session since
 * the read; without a log it is read again for every piece (fail closed).
 */
export class GuardCache {
  private readonly sessions = new Map<Page | Frame, Promise<CDPSession | null>>();
  private readonly docs = new Map<Frame, { generation: number; value: Promise<DocGuard | null> }>();
  private readonly worlds = new Map<CDPSession, Map<string, { loaderId: string; world: Promise<number | null> }>>();
  private readonly failedFrames = new Set<string>();
  private readonly listObjects = new WeakMap<DocGuard, Map<number, Promise<ListsArgument | null>>>();
  private readonly nodeObjects = new Map<number, Map<number, Promise<string | null>>>();
  private readonly handleSpots = new WeakMap<JSHandle, { doc: DocGuard; spot: Promise<Located | WithheldReason> }>();
  private readonly identities = new Map<Frame, { generation: number; id: Promise<{ frameId: string; loaderId: string } | null> }>();
  private disposed = false;

  private readonly log: DomEventLog | undefined;

  constructor(log?: DomEventLog) {
    this.log = log;
  }

  /** The engine session of a page, or of an out-of-process frame; `null` for a same-process child frame. */
  private own(owner: Page | Frame): Promise<CDPSession | null> {
    let p = this.sessions.get(owner);
    if (p === undefined) {
      const context = ("page" in owner && typeof owner.page === "function" ? (owner as Frame).page() : (owner as Page)).context();
      p = (async (): Promise<CDPSession | null> => {
        if (this.disposed) return null;
        try {
          return await context.newCDPSession(owner);
        } catch {
          return null;
        }
      })();
      this.sessions.set(owner, p);
    }
    return p;
  }

  /** The session of the target hosting `frame`'s document, and that target's root frame. */
  async hosting(frame: Frame): Promise<{ session: CDPSession; root: Frame } | null> {
    const root = await hostingRoot(frame, async (f) => (await this.own(f)) !== null);
    const session = await this.own(root.parentFrame() === null ? root.page() : root);
    return session === null ? null : { session, root };
  }

  /** The DOM event log's generation for a frame; null without a working log. */
  generation(frame: Frame): number | null {
    return this.log?.generation(frame) ?? null;
  }

  /** The generation after a round trip on the frame's log session (events already sent are counted). */
  async settle(frames: readonly Frame[]): Promise<void> {
    await this.log?.flush?.(frames);
  }

  /**
   * The document guard read of a frame, reused while the log shows no event
   * for it, and never for a document with a manual or unreadable-mode root
   * (3.8 rule 2: `slot.assign()` logs no event).
   */
  async docGuard(frame: Frame): Promise<DocGuard | null> {
    const generation = this.generation(frame);
    const hit = this.docs.get(frame);
    if (generation !== null && hit !== undefined && hit.generation === generation) {
      const v = await hit.value;
      if (v === null || !v.manual) return v;
    }
    const value = readDocGuard(frame, this);
    if (generation !== null) this.docs.set(frame, { generation, value });
    return value;
  }

  /**
   * The engine-owned isolated world of a frame document on an engine session
   * (3.9), for reads page scripts cannot redefine. Cached per frame and
   * loader: a new `loaderId` (a navigation) makes a new world, and `fresh`
   * replaces a cached one whose context is gone.
   */
  isolatedWorld(session: CDPSession, frameId: string, loaderId: string, fresh: boolean): Promise<number | null> {
    let bySession = this.worlds.get(session);
    if (bySession === undefined) {
      bySession = new Map();
      this.worlds.set(session, bySession);
    }
    const hit = bySession.get(frameId);
    if (hit !== undefined && hit.loaderId === loaderId && !fresh) return hit.world;
    const world = (session.send("Page.createIsolatedWorld", { frameId, worldName: "rgaa-guard" }) as Promise<{ executionContextId: number }>).then(
      (r) => (typeof r.executionContextId === "number" ? r.executionContextId : null),
      () => null,
    );
    bySession.set(frameId, { loaderId, world });
    return world;
  }

  /**
   * The isolated world of `frame`'s document and its hosting session (3.9).
   * `identity` is the frame's CDP identity when the caller has just read it.
   * Null when the world cannot be created, or when a guard read already failed
   * in this frame document (fail closed: every later piece is withheld).
   */
  async worldOf(frame: Frame, identity?: { frameId: string; loaderId: string } | null, fresh = false): Promise<GuardWorld | null> {
    const host = await this.hosting(frame);
    if (host === null) return null;
    const id = identity ?? (await this.identity(frame));
    if (id === null) return null;
    const key = `${id.frameId}|${id.loaderId}`;
    if (this.failedFrames.has(key)) return null;
    const world = await this.isolatedWorld(host.session, id.frameId, id.loaderId, fresh);
    if (world === null) {
      this.failedFrames.add(key);
      return null;
    }
    return { session: host.session, world, key };
  }

  /**
   * The frame's CDP identity (`readFrameIdentity`), reused while the DOM event
   * log shows no event on the frame's session (a navigation logs
   * `Page.frameNavigated`); read again every time without a log. Used to find
   * the frame's world and owner element; the frame-identity bracket of a piece
   * (3.3) always reads afresh.
   */
  identity(frame: Frame): Promise<{ frameId: string; loaderId: string } | null> {
    const generation = this.generation(frame);
    const hit = this.identities.get(frame);
    if (generation !== null && hit !== undefined && hit.generation === generation) return hit.id;
    const id = readFrameIdentity(frame, this);
    if (generation !== null) this.identities.set(frame, { generation, id });
    return id;
  }

  /** Marks a frame document whose guard read failed in its isolated world: every later piece from it is withheld (3.9). */
  fail(world: GuardWorld): void {
    this.failedFrames.add(world.key);
  }

  /**
   * A node of the world, resolved from its backend node id, kept for the
   * cache's life (the same node serves a snippet, a locator and fingerprint
   * parts). Null when it cannot be resolved; `fresh` resolves it again.
   */
  nodeObject(world: GuardWorld, backendNodeId: number, fresh: boolean): Promise<string | null> {
    let byWorld = this.nodeObjects.get(world.world);
    if (byWorld === undefined) {
      byWorld = new Map();
      this.nodeObjects.set(world.world, byWorld);
    }
    let p = byWorld.get(backendNodeId);
    if (p === undefined || fresh) {
      p = (world.session.send("DOM.resolveNode", { backendNodeId, executionContextId: world.world, objectGroup: "rgaa-guard-nodes" }) as Promise<{ object?: { objectId?: string } }>).then(
        (r) => r.object?.objectId ?? null,
        () => null,
      );
      byWorld.set(backendNodeId, p);
    }
    return p;
  }

  /** Where a provider's handle is in `doc` (`handlePath`, then `DocGuard.locate`), reused while `doc` is the frame's current read. */
  handleSpot(handle: JSHandle, doc: DocGuard): Promise<Located | WithheldReason> {
    const hit = this.handleSpots.get(handle);
    if (hit !== undefined && hit.doc === doc) return hit.spot;
    const spot = handlePath(handle).then((p): Located | WithheldReason => (typeof p === "string" ? p : (doc.locate(p.path, p.name) ?? "resolution-failed")));
    this.handleSpots.set(handle, { doc, spot });
    return spot;
  }

  /**
   * The document's CDP-found nodes (`InPageLists`) as one argument for the
   * in-page function, resolved from their backend node ids in `world` and
   * kept for as long as `doc` is (one object per world). Null when a node
   * cannot be resolved there.
   */
  lists(world: GuardWorld, doc: DocGuard): Promise<ListsArgument | null> {
    if (doc.closedIds.length === 0 && doc.manualHostIds.length === 0 && doc.framedIds.length === 0) return Promise.resolve({ value: { closed: [], manual: [], framed: [] } });
    let byWorld = this.listObjects.get(doc);
    if (byWorld === undefined) {
      byWorld = new Map();
      this.listObjects.set(doc, byWorld);
    }
    let p = byWorld.get(world.world);
    if (p === undefined) {
      p = buildLists(world, doc);
      byWorld.set(world.world, p);
    }
    return p;
  }

  async dispose(): Promise<void> {
    this.disposed = true;
    for (const p of this.sessions.values()) {
      const s = await p.catch(() => null);
      await s?.detach().catch(() => undefined);
    }
    this.sessions.clear();
    this.docs.clear();
    this.worlds.clear();
    this.failedFrames.clear();
  }
}

/** Finds the one element an axe target entry names in this document (string, or shadow-piercing chain); else the match count. */
const AXE_FIND_BODY = String.raw`
var chain = typeof entry === "string" ? [entry] : entry;
if (!Array.isArray(chain) || chain.length === 0) return -1;
var roots = [document], found = [];
for (var i = 0; i < chain.length; i++) {
  if (typeof chain[i] !== "string") return -1;
  found = [];
  for (var r = 0; r < roots.length; r++) found = found.concat(Array.prototype.slice.call(roots[r].querySelectorAll(chain[i])));
  if (i < chain.length - 1) roots = found.map(function (m) { return m.shadowRoot; }).filter(function (x) { return x; });
}
return found.length === 1 ? found[0] : found.length;
`;
const AXE_FIND_FUNCTION = `function (entry) {\n${AXE_FIND_BODY}\n}`;

/* Guard reads in an isolated world (3.9). */

/** A frame document's engine-owned isolated world: its hosting session, its execution context id, and its cache key (frame and loader). */
export interface GuardWorld {
  readonly session: CDPSession;
  readonly world: number;
  readonly key: string;
}

/** The `lists` argument of the in-page function, as a CDP call argument: by value when empty, else an object of the isolated world. */
type ListsArgument = { readonly value: InPageLists } | { readonly objectId: string };

const releaseGroup = (session: CDPSession, objectGroup: string): void => {
  // Not awaited: commands on a session run in order, so later reads never see the group.
  session.send("Runtime.releaseObjectGroup", { objectGroup }).catch(() => undefined);
};

const objectGroupName = (what: string): string => `rgaa-guard-${what}-${Math.random().toString(36).slice(2)}`;

/**
 * The CDP call of one guard read: `this` is the node resolved in the isolated
 * world. `rest` is the part of a handle's path below a template element
 * (template content is not in the pierced CDP tree): it is walked here, in
 * the same world, and its last node's name must match.
 */
const IN_WORLD_CALL = `function (req, lists, rest) {
  var n = this;
  if (rest) {
    for (var i = 0; i < rest.steps.length; i++) {
      var s = rest.steps[i], next = null, k = 0, c;
      if (s.s === 1) next = n.shadowRoot || null;
      else if (s.c === 1) next = n.nodeType === 1 && n.localName === "template" && n.namespaceURI === "http://www.w3.org/1999/xhtml" ? n.content : null;
      else if (typeof s.e === "number") { for (c = n.firstChild; c; c = c.nextSibling) if (c.nodeType === 1) { if (k === s.e) { next = c; break; } k++; } }
      else if (typeof s.t === "number") { for (c = n.firstChild; c; c = c.nextSibling) if (c.nodeType === 3 && /\\S/.test(c.data)) { if (k === s.t) { next = c; break; } k++; } }
      if (!next) return { ok: false, reason: "resolution-failed" };
      n = next;
    }
    if (n.nodeName !== rest.name) return { ok: false, reason: "resolution-failed" };
  }
  return (${IN_PAGE_FUNCTION_SOURCE})(n, req, lists);
}`;

/** Resolves the document's CDP-found nodes in the world and gathers them in one object of that world (one round trip per node, then one call). */
async function buildLists(world: GuardWorld, doc: DocGuard): Promise<ListsArgument | null> {
  const temp = objectGroupName("list-nodes");
  try {
    const ids = [...doc.closedIds, ...doc.manualHostIds, ...doc.framedIds];
    const objects: { objectId: string }[] = [];
    for (const backendNodeId of ids) {
      const r = (await world.session.send("DOM.resolveNode", { backendNodeId, executionContextId: world.world, objectGroup: temp })) as { object?: { objectId?: string } };
      const objectId = r.object?.objectId;
      if (objectId === undefined) return null;
      objects.push({ objectId });
    }
    const made = (await world.session.send("Runtime.callFunctionOn", {
      executionContextId: world.world,
      functionDeclaration:
        "function (c, m) { var all = Array.prototype.slice.call(arguments, 2); return { closed: all.slice(0, c), manual: all.slice(c, c + m), framed: all.slice(c + m) }; }",
      arguments: [{ value: doc.closedIds.length }, { value: doc.manualHostIds.length }, ...objects],
      objectGroup: "rgaa-guard-lists",
    })) as { result?: { objectId?: string }; exceptionDetails?: unknown };
    const objectId = made.exceptionDetails === undefined ? made.result?.objectId : undefined;
    return objectId === undefined ? null : { objectId };
  } catch {
    return null;
  } finally {
    releaseGroup(world.session, temp);
  }
}

/** Where a node is: its backend node id, and the part of its path below a template element, if any (walked in the world). */
interface Located {
  readonly backendNodeId: number;
  readonly rest?: { readonly steps: readonly PathStep[]; readonly name: string };
}

/**
 * One guard read (3.9): the node is resolved from its backend node id in the
 * frame's isolated world, and the in-page function runs there with the
 * document's lists resolved in the same world. A world that cannot be
 * created, or a node or list that cannot be resolved in it, gives
 * `stale-frame`, and every later piece from that frame document is withheld
 * too. A cached world whose context is gone is replaced once.
 */
async function readInWorld(
  frame: Frame,
  cache: GuardCache,
  doc: DocGuard,
  target: Located,
  req: InPageRequest,
  identity?: { frameId: string; loaderId: string } | null,
): Promise<InPageResult> {
  for (const fresh of [false, true]) {
    const world = await cache.worldOf(frame, identity, fresh);
    if (world === null) return { ok: false, reason: "stale-frame" };
    const objectId = await cache.nodeObject(world, target.backendNodeId, fresh);
    if (objectId === null) {
      if (!fresh) continue;
      cache.fail(world);
      return { ok: false, reason: "stale-frame" };
    }
    const lists = await cache.lists(world, doc);
    if (lists === null) {
      cache.fail(world);
      return { ok: false, reason: "stale-frame" };
    }
    let r: { result?: { value?: unknown }; exceptionDetails?: unknown };
    try {
      r = (await world.session.send("Runtime.callFunctionOn", {
        objectId,
        functionDeclaration: IN_WORLD_CALL,
        arguments: [{ value: req }, lists, { value: target.rest ?? null }],
        returnByValue: true,
      })) as { result?: { value?: unknown }; exceptionDetails?: unknown };
    } catch {
      // A cached node or world whose context is gone: once more, afresh.
      if (!fresh) continue;
      return { ok: false, reason: "evaluation-failed" };
    }
    if (r.exceptionDetails !== undefined) return { ok: false, reason: "evaluation-failed" };
    return (r.result?.value as InPageResult | undefined) ?? { ok: false, reason: "evaluation-failed" };
  }
  return { ok: false, reason: "stale-frame" };
}

/**
 * Node identity, run in the page's main world (the one page-world call left
 * in the guard, allow-listed in `tests/engine/isolated-world.static.test.ts`).
 * It maps a provider's Playwright handle to a path from its document
 * (element index, non-whitespace text index, entry into a shadow root or into
 * template content), which the engine then maps to a backend node id through
 * its own pierced CDP tree. It reads no context and no text for a piece: a
 * page that redefines what it calls can only change which node is then read,
 * and that node is judged and derived in the isolated world, from its own
 * context. `detached` when the node is not in a document (or its template is
 * not found).
 */
const NODE_PATH_BODY = String.raw`
if (!node || (node.nodeType !== 1 && node.nodeType !== 3)) return { reason: "not-element" };
function findTemplate(frag) {
  var stack = [document], seen = 0;
  while (stack.length) {
    var all = stack.pop().querySelectorAll("*");
    for (var i = 0; i < all.length; i++) {
      var el = all[i];
      if (++seen > 200000) return null;
      if (el.shadowRoot) stack.push(el.shadowRoot);
      if (el.namespaceURI === "http://www.w3.org/1999/xhtml" && el.localName === "template" && el.content) { if (el.content === frag) return el; stack.push(el.content); }
    }
  }
  return null;
}
var steps = [], cur = node, c, i;
for (var guard = 0; guard < 100000; guard++) {
  if (cur.nodeType === 9) return cur === document ? { path: steps, name: node.nodeName } : { reason: "detached" };
  if (cur.nodeType === 11) {
    if (cur.host) { steps.unshift({ s: 1 }); cur = cur.host; continue; }
    var t = findTemplate(cur);
    if (!t) return { reason: "detached" };
    steps.unshift({ c: 1 }); cur = t; continue;
  }
  var p = cur.parentNode;
  if (!p) return { reason: "detached" };
  i = 0;
  if (cur.nodeType === 1) { for (c = p.firstChild; c && c !== cur; c = c.nextSibling) if (c.nodeType === 1) i++; steps.unshift({ e: i }); }
  else if (cur.nodeType === 3 && /\S/.test(cur.data)) { for (c = p.firstChild; c && c !== cur; c = c.nextSibling) if (c.nodeType === 3 && /\S/.test(c.data)) i++; steps.unshift({ t: i }); }
  else return { reason: "resolution-failed" };
  cur = p;
}
return { reason: "resolution-failed" };
`;
const nodePath = new Function("node", NODE_PATH_BODY);

/** The path of a provider's handle (`NODE_PATH_BODY`), or the reason it has none. */
async function handlePath(handle: JSHandle): Promise<{ path: PathStep[]; name: string } | WithheldReason> {
  try {
    const r = (await handle.evaluate(nodePath as never)) as { path?: unknown; name?: unknown; reason?: unknown } | null;
    if (r !== null && typeof r === "object" && Array.isArray(r.path) && typeof r.name === "string") return { path: r.path as PathStep[], name: r.name };
    return r !== null && typeof r === "object" && r.reason === "detached" ? "detached" : r !== null && typeof r === "object" && r.reason === "not-element" ? "not-element" : "resolution-failed";
  } catch {
    return "resolution-failed";
  }
}

/** One axe target entry, found in the frame's isolated world: the element's backend node id, and the child frame's CDP id for a frame owner. */
async function findInWorld(frame: Frame, cache: GuardCache, entry: unknown): Promise<{ backendNodeId: number; frameId?: string } | WithheldReason> {
  const world = await cache.worldOf(frame);
  if (world === null) return "axe-identity-unavailable";
  const group = objectGroupName("axe");
  try {
    const r = (await world.session.send("Runtime.callFunctionOn", {
      executionContextId: world.world,
      functionDeclaration: AXE_FIND_FUNCTION,
      arguments: [{ value: entry }],
      objectGroup: group,
    })) as { result?: { type?: string; subtype?: string; objectId?: string }; exceptionDetails?: unknown };
    if (r.exceptionDetails !== undefined) return "axe-identity-unavailable";
    const objectId = r.result?.type === "object" && r.result.subtype === "node" ? r.result.objectId : undefined;
    if (objectId === undefined) return "axe-not-unique";
    const d = (await world.session.send("DOM.describeNode", { objectId })) as { node?: { backendNodeId?: number; nodeType?: number; frameId?: string } };
    if (d.node?.nodeType !== 1 || typeof d.node.backendNodeId !== "number") return "axe-not-unique";
    return d.node.frameId === undefined ? { backendNodeId: d.node.backendNodeId } : { backendNodeId: d.node.backendNodeId, frameId: d.node.frameId };
  } finally {
    releaseGroup(world.session, group);
  }
}

/**
 * Resolve an axe target under the identity condition: every frame entry and
 * the last entry name exactly one element, found in the frame's isolated
 * world (3.9); each frame element is the owner element of the child frame
 * (by CDP `frameId`, in the parent's pierced CDP tree); and no frame of the
 * chain logged an event.
 */
export async function resolveAxeTarget(
  target: readonly unknown[],
  ctx: Pick<CheckContext, "frames">,
  log: DomEventLog | undefined,
  cache?: GuardCache,
): Promise<{ frame: FrameKey; backendNodeId: number } | WithheldReason> {
  if (log === undefined) return "axe-identity-unavailable";
  const main = ctx.frames.find((f) => f.parent === null)?.frame;
  if (main === undefined || target.length === 0) return "axe-not-unique";
  const own = cache ?? new GuardCache(log);
  let frame: Frame = main;
  const chain: Frame[] = [main];
  try {
    for (let i = 0; i < target.length; i++) {
      const found = await findInWorld(frame, own, target[i]);
      if (typeof found === "string") return found;
      if (i === target.length - 1) {
        for (const f of chain) if (log.changed(f)) return "axe-document-changed";
        return { frame: { frame }, backendNodeId: found.backendNodeId };
      }
      if (found.frameId === undefined) return "axe-frame-identity";
      let child: Frame | null = null;
      for (const c of frame.childFrames()) {
        if ((await readFrameIdentity(c, own))?.frameId === found.frameId) {
          child = c;
          break;
        }
      }
      if (child === null || !ctx.frames.some((f) => f.frame === child)) return "axe-frame-identity";
      const doc = await own.docGuard(frame);
      if (doc?.owners.get(found.frameId)?.backendNodeId !== found.backendNodeId) return "axe-frame-identity";
      frame = child;
      chain.push(child);
    }
  } catch {
    return "axe-identity-unavailable";
  } finally {
    if (cache === undefined) await own.dispose();
  }
  return "axe-not-unique";
}

/* Frame identity stability (3.3): frameId and loaderId before and after each read. */

/**
 * The frame's CDP `frameId` and `loaderId`, from `Page.getFrameTree` of the
 * target hosting the frame (the page, or the out-of-process frame it is in),
 * matched by child position and URL; null when not established.
 */
export async function readFrameIdentity(frame: Frame, cache?: GuardCache): Promise<{ frameId: string; loaderId: string } | null> {
  const own = cache ?? new GuardCache();
  try {
    const host = await own.hosting(frame);
    if (host === null) return null;
    const path: number[] = [];
    for (let cur: Frame = frame; cur !== host.root; ) {
      const parent = cur.parentFrame();
      if (parent === null) return null;
      path.unshift(parent.childFrames().indexOf(cur));
      cur = parent;
    }
    type Tree = { frame: { id: string; loaderId: string; url: string }; childFrames?: Tree[] };
    let tree = ((await host.session.send("Page.getFrameTree")) as { frameTree: Tree }).frameTree;
    if (tree.frame.url.split("#")[0] !== host.root.url().split("#")[0]) return null;
    for (const i of path) {
      const next = i < 0 ? undefined : tree.childFrames?.[i];
      if (next === undefined) return null;
      tree = next;
    }
    if (tree.frame.url.split("#")[0] !== frame.url().split("#")[0]) return null;
    return { frameId: tree.frame.id, loaderId: tree.frame.loaderId };
  } catch {
    return null;
  } finally {
    if (cache === undefined) await own.dispose();
  }
}

function hookFor(probe: PrivacyProbe | undefined, timeoutMs: number): InPageRequest["hook"] | undefined {
  if (probe?.forceCompositeWalkTimeout !== undefined) return { at: probe.forceCompositeWalkTimeout.atNode, kind: "timeout", ms: timeoutMs + 1000 };
  if (probe?.forceCompositeWalkFailure !== undefined) return { at: probe.forceCompositeWalkFailure.atNode, kind: "failure", ms: 0 };
  return undefined;
}

/** The in-page request for a derivation, or null when it is not an in-page op. */
function requestFor(d: Derivation, extra: Partial<InPageRequest>): InPageRequest | null {
  switch (d.kind) {
    case "snippet":
      if (d.shape === "textRange") return request("textRange", { start: d.start, end: d.end, ...extra });
      return request(d.shape, extra);
    case "attr":
      return request("attr", { name: d.name, ...extra });
    case "id":
      return request("id", extra);
    case "locator":
      return request("locator", extra);
    case "accname":
    case "accvalue":
      return request("accguard", extra);
    default:
      return null;
  }
}

/** One piece after the guard and the sanitiser. */
export interface Piece {
  /** The written string: the sanitised plain value, or exactly `[redacted]`. */
  readonly value: string;
  /** Redactions: the guard's own (1 for a withheld piece, or per replaced node and value in a kept composite), plus the sanitiser's. */
  readonly redactions: number;
  readonly withheld: boolean;
  readonly reason?: WithheldReason;
}

const withheld = (reason: WithheldReason): Piece => ({ value: MASK, redactions: 1, withheld: true, reason });

type GuardCtx = Pick<CheckContext, "frames" | "cdpFor">;

/** True when the frame key is in the target's frames and not detached. */
function frameUsable(key: FrameKey, ctx: Pick<CheckContext, "frames">): boolean {
  if (key.frame.isDetached()) return false;
  const info = ctx.frames.find((f) => f.frame === key.frame);
  return info !== undefined && info.readable;
}

/**
 * One in-page read of `frame`'s own frame element, judged in its parent's
 * document with the parent's CDP-found nodes, in the parent's isolated world
 * (3.9). The element is the owner of the frame's CDP `frameId` in the
 * parent's pierced CDP tree, resolved from its backend node id. Withhold on
 * uncertainty: when the parent's read, the frame's identity or the owner is
 * not established, or the element cannot be read, the chain is not plain.
 */
async function hostElementRead(frame: Frame, op: "verdict" | "locator", cache: GuardCache | undefined): Promise<InPageResult> {
  const parent = frame.parentFrame();
  if (parent === null) return { ok: false, reason: "frame-chain" };
  const own = cache ?? new GuardCache();
  try {
    const read = await own.docGuard(parent).catch(() => null);
    if (read === null) return { ok: false, reason: "frame-chain" };
    const id = await own.identity(frame);
    const owner = id === null ? undefined : read.owners.get(id.frameId);
    if (owner === undefined) return { ok: false, reason: "frame-chain" };
    return await readInWorld(parent, own, read, { backendNodeId: owner.backendNodeId }, request(op));
  } catch {
    return { ok: false, reason: "frame-chain" };
  } finally {
    if (cache === undefined) await own.dispose();
  }
}

/**
 * The context of every hosting frame element, from the frame up to the top
 * (3.3): "plain" only when every frame element and its document are plain,
 * each frame element judged with its parent's closed-slot read.
 * Read through `frameElement()`, never by selector.
 */
async function frameChainVerdict(frame: Frame, cache?: GuardCache): Promise<"plain" | WithheldReason> {
  let cur: Frame | null = frame;
  while (cur !== null && cur.parentFrame() !== null) {
    const r = await hostElementRead(cur, "verdict", cache);
    if (!r.ok) return r.reason === "protected" ? "protected-frame" : "frame-chain";
    cur = cur.parentFrame();
  }
  return "plain";
}

/** Reads the chain twice around `fn` (3.3). The documents' own `designMode` is judged in the page. */
async function withFrameChain(frame: Frame, cache: GuardCache | undefined, fn: () => Promise<InPageResult>): Promise<InPageResult> {
  const before = await frameChainVerdict(frame, cache);
  if (before !== "plain") return { ok: false, reason: before };
  const r = await fn();
  const after = await frameChainVerdict(frame, cache);
  if (after !== "plain") return { ok: false, reason: after === "protected-frame" ? "protected-frame" : "frame-chain-changed" };
  return r;
}

/* Closed shadow roots, through CDP (`DOM.getDocument` with `pierce`). */

interface CdpNode {
  backendNodeId: number;
  nodeType: number;
  nodeName: string;
  localName?: string;
  nodeValue?: string;
  attributes?: string[];
  children?: CdpNode[];
  shadowRoots?: CdpNode[];
  shadowRootType?: string;
  distributedNodes?: { backendNodeId: number }[];
  assignedSlot?: { backendNodeId: number };
  contentDocument?: CdpNode;
  documentURL?: string;
  /** Set on frame owner elements: the child frame's id. */
  frameId?: string;
}

function cdpEditable(n: CdpNode): boolean {
  if (n.nodeType !== 1 || n.attributes === undefined) return false;
  let ce: string | null = null;
  let role: string | null = null;
  for (let i = 0; i + 1 < n.attributes.length; i += 2) {
    const name = (n.attributes[i] ?? "").toLowerCase();
    if (name === "contenteditable" && ce === null) ce = n.attributes[i + 1] ?? "";
    if (name === "role" && role === null) role = n.attributes[i + 1] ?? "";
  }
  if (ce !== null && ce.trim().toLowerCase() !== "false") return true;
  return role !== null && role.split(/[\t\n\f\r ]+/).some((t) => t !== "" && TEXTBOX_ROLE_LIST.includes(t.toLowerCase()));
}

/** A frame owner element of a document, by the child frame's CDP `frameId` (3.8 rule 1). */
export interface FrameOwner {
  readonly backendNodeId: number;
  /** True when its tree root is an author shadow root, or it or a light-DOM ancestor is a child of an author shadow host. */
  readonly shadowHosted: boolean;
}

/** One document's guard read through the engine's CDP session (pierced, closed roots included). */
export interface DocGuard {
  /** Backend node ids of nodes slotted into a protected slot of a closed root (Q80). */
  readonly closedIds: readonly number[];
  /**
   * Backend node ids of hosts of shadow roots whose `slotAssignment` is manual
   * or could not be read (3.8 rule 2): every light-DOM child of such a host,
   * whatever its assignment (Q83), and everything inside its root, is protected.
   */
  readonly manualHostIds: readonly number[];
  /** Backend node ids of frame owners withheld under 3.8 rule 1: a composite holding one is withheld whole (Q83). */
  readonly framedIds: readonly number[];
  /** True when the document has a manual or unreadable-mode root: this read is never reused from the cache (3.8 rule 2). */
  readonly manual: boolean;
  /** The rule-2 verdict as a comparable string: each such root and its host. */
  readonly signature: string;
  /** The document's frame owner elements, by the child frame's CDP `frameId`. */
  readonly owners: ReadonlyMap<string, FrameOwner>;
  /**
   * True when the in-page verdict of this document uses data read outside
   * the in-page evaluation: a closed root (the closed-slot read), a manual or
   * unreadable-mode root (rule 2), or a frame owner beside an author shadow
   * root (the rule-1 list for the frame start tag, Q83). The document is then part of rule 3's comparison
   * for its own pieces.
   */
  readonly external: boolean;
  /** Maps a path from this document (a handle's, `NODE_PATH_BODY`) to the node's backend node id in this read; null when it names no node of the right name. */
  locate(path: readonly PathStep[], name: string): Located | null;
}

/** The frame's document in a pierced CDP tree (the root for the hosting target's root frame, else the one document with the frame's URL); null when ambiguous. */
function frameDocument(root: CdpNode, frame: Frame, isRoot: boolean): CdpNode | null {
  if (isRoot) return root;
  const found: CdpNode[] = [];
  const visit = (n: CdpNode): void => {
    if (n.nodeType === 9 && n.documentURL === frame.url()) found.push(n);
    for (const c of [...(n.children ?? []), ...(n.shadowRoots ?? [])]) visit(c);
    if (n.contentDocument !== undefined) visit(n.contentDocument);
  };
  visit(root);
  return found.length === 1 ? (found[0] ?? null) : null;
}

const FRAME_OWNERS = new Set(["iframe", "frame", "object", "embed"]);
const isAuthorRoot = (n: CdpNode): boolean => n.shadowRootType === "open" || n.shadowRootType === "closed";
const isTextStep = (c: CdpNode): boolean => c.nodeType === 3 && /\S/.test(c.nodeValue ?? "");

/** The document guard read of a frame (reused by `cache` under its rules); `null` when it cannot be established. */
export async function docGuard(frame: Frame, cache?: GuardCache): Promise<DocGuard | null> {
  if (cache !== undefined) return cache.docGuard(frame);
  const own = new GuardCache();
  try {
    return await readDocGuard(frame, own);
  } finally {
    await own.dispose();
  }
}

/**
 * The `slotAssignment` of each root, read in the frame's isolated world
 * (page scripts cannot redefine it there). A root whose mode cannot be read
 * is reported as `null`.
 */
async function slotModes(frame: Frame, roots: readonly CdpNode[], cache: GuardCache): Promise<(string | null)[]> {
  const read = async (fresh: boolean): Promise<(string | null)[] | null> => {
    const world = await cache.worldOf(frame, null, fresh);
    if (world === null) return null;
    const group = objectGroupName("mode");
    try {
      const out: (string | null)[] = [];
      for (const r of roots) {
        const resolved = (await world.session.send("DOM.resolveNode", { backendNodeId: r.backendNodeId, executionContextId: world.world, objectGroup: group })) as {
          object?: { objectId?: string };
        };
        const objectId = resolved.object?.objectId;
        if (objectId === undefined) return null;
        const v = (await world.session.send("Runtime.callFunctionOn", { objectId, functionDeclaration: "function () { return String(this.slotAssignment); }", returnByValue: true })) as {
          result?: { value?: unknown };
          exceptionDetails?: unknown;
        };
        out.push(v.exceptionDetails === undefined && typeof v.result?.value === "string" ? v.result.value : null);
      }
      return out;
    } catch {
      return null;
    } finally {
      releaseGroup(world.session, group);
    }
  };
  // A cached world whose context is gone: one retry with a fresh world.
  return (await read(false)) ?? (await read(true)) ?? roots.map(() => null);
}

async function readDocGuard(frame: Frame, cache: GuardCache): Promise<DocGuard | null> {
  // The engine's own session, separate from `cdpFor`: `getDocument` resets the node ids a provider's session holds.
  let root: CdpNode;
  let isRoot: boolean;
  try {
    const host = await cache.hosting(frame);
    if (host === null) return null;
    isRoot = host.root === frame;
    root = ((await host.session.send("DOM.getDocument", { depth: -1, pierce: true })) as { root: CdpNode }).root;
  } catch {
    return null;
  }
  const doc = frameDocument(root, frame, isRoot);
  if (doc === null) return null;
  const parent = new Map<CdpNode, CdpNode>();
  const byBackend = new Map<number, CdpNode>();
  const slots: { slot: CdpNode; root: CdpNode }[] = [];
  const authorRoots: CdpNode[] = [];
  const ownerNodes: CdpNode[] = [];
  const assigned = new Map<number, Set<number>>();
  const visit = (n: CdpNode, containing: CdpNode | null): void => {
    byBackend.set(n.backendNodeId, n);
    if (n.localName === "slot" && containing !== null && isAuthorRoot(containing)) slots.push({ slot: n, root: containing });
    if (n.nodeType === 1 && n.frameId !== undefined && FRAME_OWNERS.has(n.localName ?? "")) ownerNodes.push(n);
    if (n.assignedSlot !== undefined) {
      const set = assigned.get(n.assignedSlot.backendNodeId) ?? new Set<number>();
      set.add(n.backendNodeId);
      assigned.set(n.assignedSlot.backendNodeId, set);
    }
    for (const sr of n.shadowRoots ?? []) {
      parent.set(sr, n);
      if (isAuthorRoot(sr)) authorRoots.push(sr);
      visit(sr, sr);
    }
    for (const c of n.children ?? []) {
      parent.set(c, n);
      visit(c, containing);
    }
    // Frame documents and template content are not entered here.
  };
  visit(doc, null);
  const slotProtected = (slot: CdpNode): boolean => {
    let cur: CdpNode | undefined = slot;
    for (let guard = 0; cur !== undefined && guard < 10000; guard++) {
      if (cur === doc) return false;
      if (cdpEditable(cur)) return true;
      if (cur.assignedSlot !== undefined) {
        const next = byBackend.get(cur.assignedSlot.backendNodeId);
        if (next === undefined) return true; // unknown: fail closed
        cur = next;
      } else cur = parent.get(cur);
    }
    return true; // never reached the document: fail closed
  };
  const assignedTo = (slot: CdpNode): Set<number> => new Set<number>([...(slot.distributedNodes ?? []).map((d) => d.backendNodeId), ...(assigned.get(slot.backendNodeId) ?? [])]);
  // Q80: nodes slotted into a protected slot of a closed root.
  const closedIds = new Set<number>();
  for (const { slot, root: r } of slots) {
    if (r.shadowRootType !== "closed" || !slotProtected(slot)) continue;
    for (const id of assignedTo(slot)) {
      if (!byBackend.has(id)) return null;
      closedIds.add(id);
    }
  }
  // 3.8 rule 2: roots whose slot assignment is manual, or whose mode cannot be
  // read. Q83: the verdict covers every light-DOM child of the host, whatever
  // its assignment, so it no longer uses the snapshot's assignment list.
  const modes = authorRoots.length === 0 ? [] : await slotModes(frame, authorRoots, cache);
  const manualRoots = authorRoots.filter((_r, i) => modes[i] !== "named");
  const manualHostIds: number[] = [];
  const signature: string[] = [];
  for (const r of manualRoots) {
    const h = parent.get(r);
    if (h === undefined) return null;
    manualHostIds.push(h.backendNodeId);
    signature.push(`${h.backendNodeId}:${r.backendNodeId}`);
  }
  // 3.8 rule 1: each frame owner's shadow ancestry, in this document.
  const shadowHosted = (owner: CdpNode): boolean => {
    let cur: CdpNode = owner;
    for (let guard = 0; cur !== doc && guard < 100000; guard++) {
      const p = parent.get(cur);
      if (p === undefined) return true; // unknown: fail closed
      if ((p.shadowRoots ?? []).includes(cur)) {
        if (isAuthorRoot(cur)) return true; // its tree root is a shadow root
      } else if ((p.shadowRoots ?? []).some(isAuthorRoot)) return true; // a child of a shadow host
      cur = p;
    }
    return cur !== doc;
  };
  const owners = new Map<string, FrameOwner>();
  const framedIds: number[] = [];
  for (const o of ownerNodes) {
    if (o.frameId === undefined) continue;
    const hosted = shadowHosted(o);
    owners.set(o.frameId, { backendNodeId: o.backendNodeId, shadowHosted: hosted });
    if (hosted) framedIds.push(o.backendNodeId);
  }
  const external = manualRoots.length > 0 || (ownerNodes.length > 0 && authorRoots.length > 0) || authorRoots.some((r) => r.shadowRootType === "closed");
  const locate = (path: readonly PathStep[], name: string): Located | null => {
    let cur: CdpNode = doc;
    for (let i = 0; i < path.length; i++) {
      const s = path[i];
      if (s === undefined) return null;
      let next: CdpNode | undefined;
      if ("c" in s) {
        // Template content is not in the pierced tree: the rest is walked in the isolated world, from this template.
        if (cur.nodeType !== 1 || cur.localName !== "template") return null;
        return { backendNodeId: cur.backendNodeId, rest: { steps: path.slice(i), name } };
      }
      if ("s" in s) next = (cur.shadowRoots ?? []).find(isAuthorRoot);
      else if ("e" in s) next = (cur.children ?? []).filter((c) => c.nodeType === 1)[s.e];
      else if ("t" in s) next = (cur.children ?? []).filter(isTextStep)[s.t];
      if (next === undefined) return null;
      cur = next;
    }
    return cur.nodeName === name ? { backendNodeId: cur.backendNodeId } : null;
  };
  return {
    closedIds: [...closedIds].sort((a, b) => a - b),
    manualHostIds,
    framedIds,
    manual: manualRoots.length > 0,
    external,
    signature: signature.join("|"),
    owners,
    locate,
  };
}

/* Chain stability per piece (3.8 rule 3). */

/**
 * One entry of a chain reading. For each frame from the top's child down to
 * the piece's frame, one entry read in the document that holds its owner
 * element. The piece's own document adds an entry (`host` null) only when its
 * verdict uses data read outside the in-page evaluation (`DocGuard.external`)
 * or the piece itself reads that document again outside it (`accname`,
 * `accvalue`); otherwise its read is one synchronous in-page evaluation, and
 * a top-document piece has an empty chain.
 */
interface ChainEntry {
  /** The event-log generation of the document's session (shared by same-process frames: conservative). Never null in a reading. */
  readonly generation: number;
  /** The backend node id of the frame's owner element in its parent's document; null for the piece's own document. */
  readonly host: number | null;
  /** Rule 1: the owner element is under a shadow host. */
  readonly shadowHosted: boolean;
  /** Rule 2 (and the closed-slot read for the own document): the document's guard data as a comparable string. */
  readonly manual: string;
}

/**
 * One reading of the chain of `frame`, top first. Null when any part cannot
 * be read, including an absent event-log generation (no working log): a
 * piece is kept only when both readings are present and equal. Generations
 * are read before any document read. `settle` (the reading after the piece)
 * first waits for the events already sent (`DomEventLog.flush`), so a change
 * made during the piece is counted; an event from before the piece that
 * arrives late can only withhold, never keep.
 */
async function readChain(frame: Frame, cache: GuardCache, ownAlways: boolean, settle: boolean): Promise<ChainEntry[] | null> {
  const frames: Frame[] = [];
  for (let f: Frame | null = frame; f !== null; f = f.parentFrame()) frames.unshift(f);
  const out: ChainEntry[] = [];
  try {
    if (settle) await cache.settle(frames);
    const generations = new Map<Frame, number | null>(frames.map((f) => [f, cache.generation(f)]));
    for (const f of frames) {
      const parent = f.parentFrame();
      if (parent === null) continue; // the top frame has no host element
      const generation = generations.get(parent) ?? null;
      if (generation === null) return null;
      const parentDoc = await cache.docGuard(parent);
      if (parentDoc === null) return null;
      const id = await readFrameIdentity(f, cache);
      if (id === null) return null;
      const owner = parentDoc.owners.get(id.frameId);
      if (owner === undefined) return null;
      out.push({ generation, host: owner.backendNodeId, shadowHosted: owner.shadowHosted, manual: parentDoc.signature });
    }
    const generation = generations.get(frame) ?? null;
    const doc = await cache.docGuard(frame);
    if (doc === null) return null;
    if (ownAlways || doc.external) {
      if (generation === null) return null;
      out.push({ generation, host: null, shadowHosted: false, manual: `${doc.signature}#${doc.closedIds.join(",")}#${doc.manualHostIds.join(",")}#${doc.framedIds.join(",")}` });
    }
  } catch {
    return null;
  }
  return out;
}

const sameChain = (a: readonly ChainEntry[], b: readonly ChainEntry[]): boolean =>
  a.length === b.length &&
  a.every((e, i) => {
    const o = b[i];
    return o !== undefined && e.generation === o.generation && e.host === o.host && e.shadowHosted === o.shadowHosted && e.manual === o.manual;
  });

/** `frames`: the kept piece emits a frame owner element (a composite, start tag or start tag and text): its own document joins the comparison (Q83). */
type Derived = { piece: Piece; probeKey: string | null; frames?: boolean };

/**
 * The piece's own document as one comparable reading (Q83): its event-log
 * generation, then its rule-1 verdicts (every frame owner, its backend node id
 * and whether it is under a shadow host) and rule-2 data. Null when a part is
 * missing (no working log included). `settle` first waits for events already
 * sent.
 */
async function ownReading(frame: Frame, cache: GuardCache, settle: boolean): Promise<string | null> {
  try {
    if (settle) await cache.settle([frame]);
    const generation = cache.generation(frame);
    if (generation === null) return null;
    const doc = await cache.docGuard(frame);
    if (doc === null) return null;
    const owners = [...doc.owners].map(([id, o]) => `${id}:${o.backendNodeId}:${o.shadowHosted ? 1 : 0}`).join(",");
    return `${generation}#${doc.signature}#${doc.framedIds.join(",")}#${owners}`;
  } catch {
    return null;
  }
}

/**
 * Brackets one piece's derivation with two chain readings (3.8 rules 1 and
 * 3). A frame under a shadow host anywhere in the chain withholds the piece
 * before it is read ("protected-frame"). A kept piece stays kept only when
 * both readings exist and are equal; otherwise it is withheld as
 * `unstable-chain`. A piece the derivation withheld keeps its own reason.
 */
async function inChain(frame: Frame, cache: GuardCache | undefined, fn: () => Promise<Derived>, ownAlways = false): Promise<Derived> {
  const own = cache ?? new GuardCache();
  try {
    const before = await readChain(frame, own, ownAlways, false);
    const ownBefore = await ownReading(frame, own, false);
    if (before !== null && before.some((e) => e.shadowHosted)) return { piece: withheld("protected-frame"), probeKey: null };
    const out = await fn();
    if (out.piece.withheld) return out;
    if (out.frames === true) {
      // Q83: a kept piece that emits a frame owner is kept only if its own document's reading is present and unchanged.
      const ownAfter = await ownReading(frame, own, true);
      if (ownBefore === null || ownAfter === null || ownBefore !== ownAfter) return { piece: withheld("unstable-chain"), probeKey: out.probeKey };
    }
    const after = await readChain(frame, own, ownAlways, true);
    if (before === null || after === null || !sameChain(before, after)) return { piece: withheld("unstable-chain"), probeKey: out.probeKey };
    return out;
  } finally {
    if (cache === undefined) await own.dispose();
  }
}

/**
 * The read, between two frame-identity reads (3.3): `frameId` and `loaderId`
 * before must equal the key's (when it carries them) and the reading after.
 */
async function evaluateOn(ref: NodeRef, req: InPageRequest, ctx: GuardCtx, options: DeriveOptions = {}): Promise<InPageResult> {
  if (!("frame" in ref)) return { ok: false, reason: "unsupported-source" };
  const key = ref.frame;
  const before = await readFrameIdentity(key.frame, options.cache);
  if (before === null) return { ok: false, reason: "stale-frame" };
  if ((key.frameId !== undefined && key.frameId !== before.frameId) || (key.loaderId !== undefined && key.loaderId !== before.loaderId)) {
    return { ok: false, reason: "frame-identity-changed" };
  }
  const r = await evaluateOnce(ref, req, ctx, options.cache, before);
  if (options.probe?.betweenReads !== undefined) await options.probe.betweenReads(key.frame);
  const after = key.frame.isDetached() ? null : await readFrameIdentity(key.frame, options.cache);
  if (after === null || after.frameId !== before.frameId || after.loaderId !== before.loaderId) return { ok: false, reason: "frame-identity-changed", ...(r.probe === undefined ? {} : { probe: r.probe }) };
  return r;
}

/**
 * The piece's in-page read, in its frame's isolated world (3.9). A backend
 * node id is resolved there directly; a Playwright handle is first mapped to
 * a path (`handlePath`, the one allow-listed page-world call) and then to a
 * backend node id through the engine's pierced CDP tree of the document.
 */
async function evaluateOnce(ref: NodeRef, req: InPageRequest, ctx: GuardCtx, cache: GuardCache | undefined, identity: { frameId: string; loaderId: string }): Promise<InPageResult> {
  if (!("frame" in ref)) return { ok: false, reason: "unsupported-source" };
  if (!frameUsable(ref.frame, ctx)) return { ok: false, reason: "stale-frame" };
  const frame = ref.frame.frame;
  const own = cache ?? new GuardCache();
  try {
    return await withFrameChain(frame, own, async () => {
      const read = await own.docGuard(frame);
      if (read === null) return { ok: false, reason: "closed-shadow" };
      let target: Located;
      if ("handle" in ref) {
        const spot = await own.handleSpot(ref.handle, read);
        if (typeof spot === "string") return { ok: false, reason: spot };
        target = spot;
      } else target = { backendNodeId: ref.backendNodeId };
      return readInWorld(frame, own, read, target, req, identity);
    });
  } finally {
    if (cache === undefined) await own.dispose();
  }
}

/** The engine-syntax locator of every hosting frame element, top first, each judged in its own frame with its closed-slot read. */
async function frameLocatorPrefix(frame: Frame, cache: GuardCache | undefined): Promise<string[] | WithheldReason> {
  const out: string[] = [];
  let cur: Frame | null = frame;
  while (cur !== null && cur.parentFrame() !== null) {
    const r = await hostElementRead(cur, "locator", cache);
    if (!r.ok) return r.reason === "protected" ? "protected-frame" : r.reason;
    out.unshift(r.value);
    cur = cur.parentFrame();
  }
  return out;
}

/** The accessible name or value of a CDP-referenced node (`Accessibility.getPartialAXTree`). */
async function axText(ref: NodeRef, which: "accname" | "accvalue", ctx: GuardCtx): Promise<string | null> {
  if (!("backendNodeId" in ref)) return null;
  try {
    const session = await ctx.cdpFor(ref.frame.frame);
    const { nodes } = (await session.send("Accessibility.getPartialAXTree", { backendNodeId: ref.backendNodeId, fetchRelatives: false })) as {
      nodes: { backendDOMNodeId?: number; name?: { value?: unknown }; value?: { value?: unknown } }[];
    };
    const n = nodes.find((x) => x.backendDOMNodeId === ref.backendNodeId);
    if (n === undefined) return null;
    const v = which === "accname" ? n.name?.value : n.value?.value;
    return v === undefined || v === null ? "" : String(v);
  } catch {
    return null;
  }
}

function withTimeout<T>(p: Promise<T>, ms: number, onTimeout: T): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const t = new Promise<T>((resolve) => {
    timer = setTimeout(() => resolve(onTimeout), ms);
  });
  return Promise.race([p, t]).finally(() => clearTimeout(timer));
}

async function deriveRaw(d: Derivation, ctx: GuardCtx, sanitiser: Sanitiser, options: DeriveOptions, timeoutMs: number): Promise<{ piece: Piece; probeKey: string | null }> {
  const probeKey = options.probe === undefined ? {} : { probe: true };
  if (d.kind === "frameUrl") {
    let key: FrameKey | null = null;
    if ("frame" in d.source) key = d.source.frame;
    else if ("handle" in d.source.node) {
      const f = await d.source.node.handle.asElement()?.contentFrame().catch(() => null);
      key = f === null || f === undefined ? null : { frame: f };
    }
    if (key === null) return { piece: withheld("unsupported-source"), probeKey: null };
    if (!frameUsable(key, ctx)) return { piece: withheld("stale-frame"), probeKey: null };
    const frame = key.frame;
    return inChain(frame, options.cache, async () => {
      const v = await frameChainVerdict(frame, options.cache);
      if (v !== "plain") return { piece: withheld(v), probeKey: null };
      const url = frame.url();
      // Test-only: the same hook as an in-page read, between the read and the second chain reading.
      if (options.probe?.betweenReads !== undefined) await options.probe.betweenReads(frame);
      const s = sanitiser.url(url);
      return { piece: { value: s.value, redactions: s.redactions, withheld: false }, probeKey: null };
    });
  }
  const hook = d.kind === "snippet" && d.shape !== "startTag" ? hookFor(options.probe, timeoutMs) : undefined;
  const req = requestFor(d, { ...probeKey, ...(hook === undefined ? {} : { hook }) });
  if (req === null) return { piece: withheld("unsupported-kind"), probeKey: null };
  if (!("node" in d.source)) return { piece: withheld("unsupported-source"), probeKey: null };
  let ref: NodeRef = d.source.node;
  if ("axeTarget" in ref) {
    // Accepted only under the identity condition (3.3), never treated as proven.
    const resolved = await resolveAxeTarget(ref.axeTarget, ctx, options.domLog, options.cache);
    if (typeof resolved === "string") return { piece: withheld(resolved), probeKey: null };
    ref = resolved;
  }
  if (!("frame" in ref)) return { piece: withheld("unsupported-source"), probeKey: null };
  const resolvedRef = ref;
  // accname/accvalue read their text through CDP after the in-page verdict: the own document is compared too.
  const ownAlways = d.kind === "accname" || d.kind === "accvalue";
  return inChain(ref.frame.frame, options.cache, () => deriveInPage(d, resolvedRef, req, ctx, sanitiser, options), ownAlways);
}

/** The in-page part of a piece, inside its chain bracket (`inChain`). */
async function deriveInPage(d: Derivation, ref: NodeRef, req: InPageRequest, ctx: GuardCtx, sanitiser: Sanitiser, options: DeriveOptions): Promise<Derived> {
  if (!("node" in d.source)) return { piece: withheld("unsupported-source"), probeKey: null };
  const r = await evaluateOn(ref, req, ctx, options).catch((): InPageResult => ({ ok: false, reason: "evaluation-failed" }));
  if (r.ok && "axeTarget" in d.source.node && options.domLog !== undefined) {
    // The log is read again after the derivation: an event during it also withholds.
    const f = (ref as { frame: FrameKey }).frame.frame;
    for (let cur: Frame | null = f; cur !== null; cur = cur.parentFrame()) {
      if (options.domLog.changed(cur)) return { piece: withheld("axe-document-changed"), probeKey: r.probe ?? null };
    }
  }
  const key = r.probe ?? null;
  if (!r.ok) return { piece: withheld(r.reason), probeKey: key };
  if (d.kind === "locator" && "frame" in ref) {
    const prefix = await frameLocatorPrefix(ref.frame.frame, options.cache);
    if (typeof prefix === "string") return { piece: withheld(prefix), probeKey: key };
    const s = sanitiser.text([...prefix, r.value].join(" >>> "));
    return { piece: { value: s.value, redactions: s.redactions, withheld: false }, probeKey: key };
  }
  if (d.kind === "accname" || d.kind === "accvalue") {
    const text = await axText(ref, d.kind, ctx);
    if (text === null) return { piece: withheld("unsupported-source"), probeKey: key };
    const s = sanitiser.text(text);
    return { piece: { value: s.value, redactions: s.redactions, withheld: false }, probeKey: key };
  }
  const s = d.kind === "snippet" && d.shape !== "textRange" ? sanitiser.snippet(r.value) : sanitiser.text(r.value);
  return { piece: { value: s.value, redactions: r.count + s.redactions, withheld: false }, probeKey: key, frames: r.frames === true };
}

/**
 * Derive, judge and sanitise one piece (3.4). A withheld piece is exactly
 * `[redacted]` with 1 redaction; a kept composite carries its own count plus
 * the sanitiser's. Snippets go through `sanitiser.snippet` (the cap comes
 * after the guard), `frameUrl` through `sanitiser.url`, the rest through
 * `sanitiser.text`. Past the guard timeout, the piece is withheld.
 */
export async function derivePiece(d: Derivation, ctx: GuardCtx, sanitiser: Sanitiser, given: DeriveOptions = {}): Promise<Piece> {
  if (given.cache !== undefined) return derivePieceIn(d, ctx, sanitiser, given);
  const cache = new GuardCache(given.domLog);
  try {
    return await derivePieceIn(d, ctx, sanitiser, { ...given, cache });
  } finally {
    await cache.dispose();
  }
}

async function derivePieceIn(d: Derivation, ctx: GuardCtx, sanitiser: Sanitiser, options: DeriveOptions): Promise<Piece> {
  let out = await derivePieceOwn(d, ctx, sanitiser, options);
  const shared: unknown = (d as { sharedIdWith?: unknown }).sharedIdWith;
  if (!out.piece.withheld && shared !== undefined) {
    if (!Array.isArray(shared)) out = { piece: withheld("unsupported-source"), probeKey: out.probeKey };
    else {
      // The piece shows a value other elements hold too: each of them is judged on its own source (3.6 F1).
      for (const source of shared as Derivation["source"][]) {
        const other = await derivePieceOwn({ source, kind: "id" }, ctx, sanitiser, options);
        if (other.piece.withheld) {
          out = { piece: withheld("shared-value"), probeKey: out.probeKey };
          break;
        }
      }
    }
  }
  options.probe?.record({
    pieceKind: pieceKind(d),
    verdict: out.piece.withheld ? "withheld" : "plain",
    ...(out.piece.reason === undefined ? {} : { reason: out.piece.reason }),
    count: out.piece.redactions,
    probeKey: out.probeKey,
  });
  return out.piece;
}

async function derivePieceOwn(d: Derivation, ctx: GuardCtx, sanitiser: Sanitiser, options: DeriveOptions): Promise<{ piece: Piece; probeKey: string | null }> {
  const own = options.timeoutMs ?? (options.probe?.forceCompositeWalkTimeout !== undefined ? 250 : GUARD_TIMEOUT_MS);
  const timeoutMs = options.deadline === undefined ? own : Math.min(own, options.deadline - Date.now());
  try {
    return timeoutMs <= 0 ? { piece: withheld("timeout"), probeKey: null } : await withTimeout(deriveRaw(d, ctx, sanitiser, options, timeoutMs), timeoutMs, { piece: withheld("timeout"), probeKey: null });
  } catch {
    return { piece: withheld("evaluation-failed"), probeKey: null };
  }
}

/* Notes, evidence items and lists (3.2, 3.4). */

/** Check-owned text that was not declared, or a slot of the wrong kind: a provider bug. */
export class UndeclaredTextError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "UndeclaredTextError";
  }
}

/** Fixed engine notes (3.4). No page text. */
export const PROTECTED_NOTE = "Element in protected context: fields withheld.";
export const unestablishedNote = (code: WithheldReason): string => `Element whose context could not be established (${code}): fields withheld.`;

const isDerivation = (s: NoteSlot): s is Derivation => typeof s === "object" && s !== null && "kind" in s; // no `source` is still a derivation: withheld and counted

/**
 * A note from a declared template (`{0}`, `{1}`, … placeholders) and its
 * slots: a finite number, a declared enumeration value, or a text derivation
 * (not a snippet). Throws `UndeclaredTextError` for an undeclared template or
 * enumeration value, a slot of another kind, or placeholders that do not
 * match the slots. A withheld derived slot becomes `[redacted]`, counted 1.
 */
export async function deriveNote(note: SourcedNote, declared: DeclaredText | undefined, ctx: GuardCtx, sanitiser: Sanitiser, options: DeriveOptions = {}): Promise<{ value: string; redactions: number }> {
  if (typeof note.template !== "string" || !(declared?.templates ?? []).includes(note.template)) throw new UndeclaredTextError("note template not declared");
  const used = new Set<number>();
  for (const m of note.template.matchAll(/\{(\d+)\}/g)) used.add(Number(m[1]));
  if (used.size !== note.slots.length || [...used].some((i) => i >= note.slots.length)) throw new UndeclaredTextError("note slots do not match the template");
  const values: string[] = [];
  let redactions = 0;
  for (const slot of note.slots) {
    if (typeof slot === "number") {
      if (!Number.isFinite(slot)) throw new UndeclaredTextError("note slot is not a finite number");
      values.push(String(slot));
    } else if (isDerivation(slot)) {
      if (slot.kind === "snippet") throw new UndeclaredTextError("a snippet cannot fill a note slot");
      const p = await derivePiece(slot, ctx, sanitiser, options);
      values.push(p.value);
      redactions += p.redactions;
    } else if (typeof slot === "object" && slot !== null && typeof slot.enumeration === "string" && typeof slot.value === "string") {
      if (!(declared?.enumerations?.[slot.enumeration] ?? []).includes(slot.value)) throw new UndeclaredTextError("enumeration value not declared");
      values.push(slot.value);
    } else throw new UndeclaredTextError("unknown note slot kind");
  }
  return { value: note.template.replace(/\{(\d+)\}/g, (_m, i: string) => values[Number(i)] ?? ""), redactions };
}

/** An evidence item after the guard: schema fields (without `id`) and the guarded list. */
export interface DerivedEvidence {
  readonly evidence: Omit<Evidence, "id">;
  /** `locatorList`, member by member; withheld members keep the list's length. */
  readonly locatorList?: readonly string[];
}

/** A reason that means the source itself failed (as opposed to the field rule withholding one value). */
const sourceFailed = (p: Piece): boolean =>
  p.withheld && p.reason !== "value-match" && p.reason !== "contains-field-or-box" && p.reason !== "shared-value" && p.reason !== "contains-protected-frame";

/**
 * Guard one evidence item (3.2 to 3.5). Each piece is judged on its own
 * source. If the snippet's or locator's source fails, every piece of the item
 * is withheld (each counted 1) and its note becomes a fixed engine note,
 * except a `scope_examined` item, which keeps its template note and its list.
 */
export async function deriveEvidence(item: SourcedEvidence, declared: DeclaredText | undefined, ctx: GuardCtx, sanitiser: Sanitiser, options: DeriveOptions = {}): Promise<DerivedEvidence> {
  const snippet = item.snippet === undefined ? undefined : await derivePiece(item.snippet, ctx, sanitiser, options);
  const locator = item.locator === undefined ? undefined : await derivePiece(item.locator, ctx, sanitiser, options);
  const failed = [snippet, locator].find((p): p is Piece => p !== undefined && sourceFailed(p));
  const out: { kind: Evidence["kind"]; snippet?: string; locator?: string; note?: string; redactions: number } = { kind: item.kind, redactions: 0 };
  if (failed !== undefined && item.kind !== "scope_examined") {
    if (snippet !== undefined) out.snippet = MASK;
    if (locator !== undefined) out.locator = MASK;
    out.redactions = (snippet === undefined ? 0 : 1) + (locator === undefined ? 0 : 1);
    if (item.note !== undefined) {
      if (!(declared?.templates ?? []).includes(item.note.template)) throw new UndeclaredTextError("note template not declared");
      // The note becomes a fixed engine note: 1 per withheld derived slot (3.5); a note with no page-derived slot counts 0.
      out.redactions += item.note.slots.filter(isDerivation).length;
    }
    out.note = failed.reason === "protected" || failed.reason === "protected-frame" ? PROTECTED_NOTE : unestablishedNote(failed.reason ?? "evaluation-failed");
    const list = item.locatorList?.map(() => MASK);
    out.redactions += list?.length ?? 0;
    return list === undefined ? { evidence: out } : { evidence: out, locatorList: list };
  }
  if (snippet !== undefined) {
    out.snippet = snippet.value;
    out.redactions += snippet.redactions;
  }
  if (locator !== undefined) {
    out.locator = locator.value;
    out.redactions += locator.redactions;
  }
  if (item.note !== undefined) {
    const n = await deriveNote(item.note, declared, ctx, sanitiser, options);
    out.note = n.value;
    out.redactions += n.redactions;
  }
  if (item.locatorList === undefined) return { evidence: out };
  const list: string[] = [];
  for (const m of item.locatorList) {
    const p = await derivePiece(m, ctx, sanitiser, options);
    list.push(p.value);
    out.redactions += p.redactions;
  }
  return { evidence: out, locatorList: list };
}

/** A fingerprint built from a declared label and its parts (3.6). */
export interface BuiltFingerprint {
  readonly value: string;
  /** Parts that were not plain: counted once, on `evidence[0]` (3.5). */
  readonly withheldParts: number;
}

/**
 * `<checkId>:<label>:<parts joined by "|">`, each part plain and sanitised or
 * `[withheld]`; hashed (SHA-256, 16 hex digits) when longer than 200
 * characters. The label must be declared by the check.
 */
export async function buildFingerprint(
  checkId: string,
  fp: SourcedFingerprint,
  declaredLabels: readonly string[],
  ctx: GuardCtx,
  sanitiser: Sanitiser,
  options: DeriveOptions = {},
): Promise<BuiltFingerprint> {
  if (!declaredLabels.includes(fp.label)) throw new UndeclaredTextError(`fingerprint label not declared by ${checkId}`);
  const parts: string[] = [];
  let withheldParts = 0;
  for (const d of fp.parts) {
    const p = await derivePiece(d, ctx, sanitiser, options);
    if (p.withheld) {
      withheldParts += 1;
      parts.push(WITHHELD_PART);
    } else parts.push(p.value);
  }
  const text = `${checkId}:${fp.label}:${parts.join("|")}`;
  const value = text.length > 200 ? `${checkId}:${fp.label}:${createHash("sha256").update(text).digest("hex").slice(0, 16)}` : text;
  return { value, withheldParts };
}

/** The fixed sentence appended to `evidence[0]`'s note (3.5). */
export const fingerprintNote = (n: number): string => `Redactions include ${n} withheld fingerprint part(s).`;

/**
 * Attribute withheld fingerprint parts once, to the first evidence item (3.5):
 * its redactions grow by `n` and its note gets the fixed sentence. With no
 * evidence, a `text` item carrying the note and the count is appended.
 * Returns a new array; `n` = 0 changes nothing.
 */
export function attributeFingerprintWithholding(evidence: readonly Evidence[], n: number, newId: string): Evidence[] {
  if (n <= 0) return [...evidence];
  const [first, ...rest] = evidence;
  if (first === undefined) return [{ id: newId, kind: "text", note: fingerprintNote(n), redactions: n } as Evidence];
  const note = first.note === undefined || first.note === "" ? fingerprintNote(n) : `${first.note} ${fingerprintNote(n)}`;
  return [{ ...first, note, redactions: (first.redactions ?? 0) + n }, ...rest];
}
