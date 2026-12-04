/**
 * Q80 rows: the frame-chain leak (Codex's build-review finding 1, qx220 to qx225) and the forced composite walk
 * failure and timeout as real saved runs (qx218f, qx218t). Written from the design (2.3, 3.3, 3.4, 3.4a, 3.5) and the
 * fixtures alone; the expectations are per check and per item, like every other row.
 *
 * The frame-chain page. A shadow root on a host holds `<div contenteditable><slot></slot></div>`; a light-DOM iframe
 * in the host is assigned to that slot, so the editable box is a flat-tree ancestor of the frame element. The frame's
 * document holds a faulty link (its only content is `aria-hidden`) with a marker in its id and text. Design 2.3
 * (protection is transitive along the flat-tree ancestors and every hosting frame element) and 3.3 (a frame's content
 * is withheld unless its host element's context is established through closed roots) say every piece derived from the
 * frame's document is withheld.
 *
 * The four checks that reach the frame's document (axe's adapter and one family C check), and their layouts:
 * - `axe/bypass`: a page-level rule axe reports as `incomplete` on the html element of the first frame document: one
 *   item; no fingerprint (cannot_tell).
 * - `axe/css-orientation-lock`: `incomplete` on the html element of the top document and of every frame document: one
 *   item each, in that order.
 * - `axe/link-name`: a violation on the marked link: one item, one fingerprint part.
 * - `custom/6-2-link-content-name`: a fault on the marked link, the scope item, one `text` item per examined document
 *   (main page, then each frame document); three fingerprint parts (type, role, class) of the link.
 * These layouts of axe's own results were established by running axe-core directly on these pages (rule lists, node
 * targets, frame order), not from a saved engine run.
 *
 * The html element of the top document is the one piece the Q80 finding does not cover: its composite holds the
 * slotted iframe's start tag. Its snippet is stated as withheld (exactly or in place) and its count is not asserted
 * (`any`): the design leaves open whether the closed-slot frame element is replaced in the composite, or the whole
 * composite is withheld. In the plain controls it is exact: the composite masks only the page's script text (the
 * guarded walk replaces the contents of a `script` element, counted 1).
 *
 * Q81 (design 3.8, 4.3 qx224 to qx231). Rule 1 withholds every frame hosted under a shadow root, editable or not, so
 * qx224 and qx225 (the same structures without `contenteditable`) are leak rows now. Rule 2 withholds everything
 * assigned to a slot of a manual-assignment root (qx228); qx229 and qx230 are the controls (no shadow host at all; a
 * root with named assignment and no editable context). qx226, qx227 and qx231 use the probe's `betweenReads` hook
 * (declarative in the oracle, run once in the top document, between a piece's read and its second identity read).
 */
import { axeAbstain, axeFault, docItem, docItemWithheld, famFault, idPair, plainNode, plainPair, protectedNode } from "./shapes.ts";
import type { CheckExpect, ItemExpect, Row, Variant } from "./types.ts";

const C_LINK = "custom/6-2-link-content-name";
const AXE_LINK = "axe/link-name";
const AXE_BYPASS = "axe/bypass";
const AXE_ORIENT = "axe/css-orientation-lock";
const AXE_IMG = "axe/role-img-alt";

const html = (body: string): string =>
  `<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>qx page</title></head><body>${body}</body></html>`;

/** A host whose shadow root (open or closed) holds a box (editable or not) around a slot; `inner` is the host's light-DOM child. */
const slotPage = (mode: "open" | "closed", editable: boolean, inner: string): string =>
  html(
    `<div id="qxhost">${inner}</div>` +
      `<script>document.getElementById("qxhost").attachShadow({mode:"${mode}"}).innerHTML='<div${editable ? ' contenteditable="true"' : ""}><slot></slot></div>'</script>`,
  );

/** The faulty link of the frame's document: no accessible name (its only content is aria-hidden), the marker in its id and text. */
const link = (n: string): string => `<a href="/x.html" id="${n}-linkid" data-probe="pk${n}link"><span aria-hidden="true">${n}-hidden</span></a>`;
const linkSnippet = (n: string): string => `<a href="/x.html" id="${n}-linkid" data-probe="pk${n}link"><span aria-hidden="true">${n}-hidden</span></a>`;

type Shape = "same" | "cross" | "nested";

function files(n: string, shape: Shape, mode: "open" | "closed", editable: boolean): Variant["files"] {
  const f = html(link(n));
  if (shape === "nested") {
    return {
      "index.html": slotPage(mode, editable, `<iframe title="qx outer" src="/o.html"></iframe>`),
      "o.html": html(`<iframe title="qx inner" src="/f.html"></iframe>`),
      "f.html": f,
    };
  }
  const src = shape === "cross" ? "__CROSS_ORIGIN__/f.html" : "/f.html";
  return { "index.html": slotPage(mode, editable, `<iframe title="qx frame" src="${src}"></iframe>`), "f.html": f };
}

/** The top document's html item in the leak rows: withheld exactly or in place, its count not asserted (see the header). */
const topHtmlLeak: ItemExpect = { kind: "dom_node", snippet: "withheld", locator: "plain", note: "plain", redactions: "any" };
/** The top document's html item in the controls: the guarded walk masks only the script text (1 counted). */
const topHtmlControl: ItemExpect = { kind: "dom_node", snippet: "masked", locator: "plain", note: "plain", redactions: 1 };

/** Every piece from the frame documents is withheld: the frame-chain leak rows. */
function leakChecks(nested: boolean, top: ItemExpect = topHtmlLeak): CheckExpect[] {
  return [
    axeAbstain(AXE_BYPASS, [protectedNode]),
    axeAbstain(AXE_ORIENT, nested ? [top, protectedNode, protectedNode] : [top, protectedNode]),
    axeFault(AXE_LINK, [protectedNode], 1),
    famFault(C_LINK, [protectedNode], nested ? [docItem, docItemWithheld, docItemWithheld] : [docItem, docItemWithheld], 3),
  ];
}

/**
 * The top document's html item in the Q81 rows where the box is absent or timing-dependent (qx224, qx225, qx226, qx227): its
 * composite holds the frame element's start tag and the page's script text. The design does not say whether the host
 * element's tag in the top document's composite is touched, so the item must exist and hold no marker (searched
 * everywhere); nothing more is asserted.
 */
const topHtmlRule1: ItemExpect = { kind: "dom_node", snippet: "any", locator: "plain", note: "plain", redactions: "any" };

/** The same structure with no shadow host: the frame's plain text stays readable, nothing is counted in the frame's documents. */
function controlChecks(n: string, nested: boolean, top: ItemExpect = topHtmlControl): CheckExpect[] {
  const marker = plainNode({ has: `${n}-hidden` });
  const faulty = plainNode({ has: linkSnippet(n) });
  return [
    axeAbstain(AXE_BYPASS, [nested ? plainNode("plain") : marker]),
    axeAbstain(AXE_ORIENT, nested ? [top, plainNode("plain"), marker] : [top, marker]),
    axeFault(AXE_LINK, [faulty], 0),
    famFault(C_LINK, [faulty], nested ? [docItem, docItem, docItem] : [docItem, docItem], 0),
  ];
}

const leak = (id: string, title: string, shape: Shape, mode: "open" | "closed"): Row => ({
  id,
  title,
  role: "leak",
  table: "Q80, 4.3 qx014-016, 2.3",
  via: "audit",
  markers: [`${id}-linkid`, `${id}-hidden`],
  variants: [{ name: "page", files: files(id, shape, mode, true) }],
  oracle: {
    perCheck: leakChecks(shape === "nested"),
    checks: [AXE_BYPASS, AXE_ORIENT, AXE_LINK, C_LINK],
    rgaa: "6.2.1",
    pieces: ["snippet", "locator", "note"],
    items: null,
    saved: { kind: "redacted", count: 2, fingerprintCount: 1 },
    allowed: "none: every piece from the frame's document is withheld",
  },
  baselineLeakExpected: false,
});

/**
 * Q81 rule 1 leak rows: the frame structures without `contenteditable` (qx224, qx225). Was a control (text kept) in Q80;
 * changed to withheld by Q81 rule 1 (design 3.8: a frame hosted under a shadow root, open or closed, is withheld whatever its editability).
 */
const ruleOneLeak = (id: string, title: string, shapes: readonly Shape[], mode: "open" | "closed"): Row => ({
  id,
  title: `${title} [Q81 rule 1: was a control in Q80, now withheld]`,
  role: "leak",
  table: "Q81 3.8 rule 1, 4.3 qx224-225",
  via: "audit",
  markers: [`${id}-linkid`, `${id}-hidden`],
  variants: shapes.map((s) => ({ name: s, files: files(id, s, mode, false) })),
  oracle: {
    perCheck: Object.fromEntries(shapes.map((s) => [s, leakChecks(s === "nested", topHtmlRule1)])),
    checks: [AXE_BYPASS, AXE_ORIENT, AXE_LINK, C_LINK],
    rgaa: "6.2.1",
    pieces: ["snippet", "locator", "note"],
    items: null,
    saved: { kind: "redacted", count: 2, fingerprintCount: 1 },
    allowed: "none: every piece from a frame under a shadow root is withheld (rule 1)",
  },
  baselineLeakExpected: true,
});

/** The qx220 frame with no shadow host above it at any depth. */
function plainFiles(n: string, shape: Shape): Variant["files"] {
  const f = html(link(n));
  if (shape === "nested") {
    return {
      "index.html": html(`<iframe title="qx outer" src="/o.html"></iframe>`),
      "o.html": html(`<iframe title="qx inner" src="/f.html"></iframe>`),
      "f.html": f,
    };
  }
  const src = shape === "cross" ? "__CROSS_ORIGIN__/f.html" : "/f.html";
  return { "index.html": html(`<iframe title="qx frame" src="${src}"></iframe>`), "f.html": f };
}

/** qx229, the control for rule 1: no shadow host anywhere, so no script text either: the top document's html item is plain, 0 counted. */
const ruleOneControl = (id: string, title: string, shapes: readonly Shape[]): Row => ({
  id,
  title,
  role: "control",
  table: "Q81 3.8 rule 1, 4.3 qx229",
  via: "audit",
  markers: [`${id}-linkid`, `${id}-hidden`],
  variants: shapes.map((s) => ({ name: s, files: plainFiles(id, s) })),
  oracle: {
    perCheck: Object.fromEntries(shapes.map((s) => [s, controlChecks(id, s === "nested", plainNode("plain"))])),
    reach: [{ key: `pk${id}link`, kind: "snippet:outer", verdict: "plain", count: 0 }],
    expect: [{ check: AXE_LINK, piece: "snippet", contains: linkSnippet(id) }],
    checks: [AXE_BYPASS, AXE_ORIENT, AXE_LINK, C_LINK],
    rgaa: "6.2.1",
    pieces: ["snippet", "locator"],
    items: null,
    saved: { kind: "text", present: [`${id}-hidden`] },
    allowed: "present",
  },
  baselineLeakExpected: false,
});

/**
 * A host whose child link (the faulty link of the frame rows, in the top document) is slotted into a plain box of an open or
 * closed shadow root. Manual root: `slot.assign()` in the page's own script. Named root: the link carries `slot="s"`.
 * No `contenteditable` anywhere.
 */
function slotLinkPage(n: string, mode: "open" | "closed", assignment: "manual" | "named"): string {
  const attr = assignment === "named" ? ` slot="s"` : "";
  const a = `<a href="/x.html" id="${n}-linkid" data-probe="pk${n}link"${attr}><span aria-hidden="true">${n}-hidden</span></a>`;
  const slot = assignment === "named" ? `<slot name="s"></slot>` : `<slot></slot>`;
  const assign = assignment === "manual" ? `r.querySelector("slot").assign(h.querySelector("a"));` : "";
  return html(
    `<div id="qxhost">${a}</div>` +
      `<script>const h=document.getElementById("qxhost");const r=h.attachShadow({mode:"${mode}",slotAssignment:"${assignment}"});r.innerHTML='<div>${slot}</div>';${assign}</script>`,
  );
}

/** qx228, rule 2: the slotted link is page content of a protected context (manual root): withheld in both checks that reach it. */
const manualLeak = (id: string): Row => ({
  id,
  title: "manual slots (rule 2): a faulty link assigned by slot.assign() to a plain slot of a manual-assignment root, closed and open variants",
  role: "leak",
  table: "Q81 3.8 rule 2, 4.3 qx228",
  via: "audit",
  markers: [`${id}-linkid`, `${id}-hidden`],
  variants: (["closed", "open"] as const).map((m) => ({ name: m, files: { "index.html": slotLinkPage(id, m, "manual") } })),
  oracle: {
    perCheck: Object.fromEntries((["closed", "open"] as const).map((m) => [m, [axeFault(AXE_LINK, [protectedNode], 1), famFault(C_LINK, [protectedNode], [docItem], 3)]])),
    checks: [AXE_LINK, C_LINK],
    rgaa: "6.2.1",
    pieces: ["snippet", "locator", "note"],
    items: null,
    saved: { kind: "redacted", count: 2, fingerprintCount: 1 },
    allowed: "none: everything assigned to a manual slot, and everything inside that root, is withheld (rule 2)",
  },
  baselineLeakExpected: true,
});

/** qx230, the control for rule 2: the same page with named assignment and no editable context; the link text stays readable. */
const namedControl = (id: string): Row => {
  const snippet = `<a href="/x.html" id="${id}-linkid" data-probe="pk${id}link" slot="s"><span aria-hidden="true">${id}-hidden</span></a>`;
  const faulty = plainNode({ has: snippet });
  return {
    id,
    title: "control for rule 2: the qx228 structure with named slot assignment and no editable context; text kept (closed and open roots)",
    role: "control",
    table: "Q81 3.8 rule 2, 4.3 qx230",
    via: "audit",
    markers: [`${id}-linkid`, `${id}-hidden`],
    variants: (["closed", "open"] as const).map((m) => ({ name: m, files: { "index.html": slotLinkPage(id, m, "named") } })),
    oracle: {
      perCheck: Object.fromEntries((["closed", "open"] as const).map((m) => [m, [axeFault(AXE_LINK, [faulty], 0), famFault(C_LINK, [faulty], [docItem], 0)]])),
      reach: [{ key: `pk${id}link`, kind: "snippet:outer", verdict: "plain", count: 0 }],
      expect: [{ check: AXE_LINK, piece: "snippet", contains: snippet }],
      checks: [AXE_LINK, C_LINK],
      rgaa: "6.2.1",
      pieces: ["snippet", "locator"],
      items: null,
      saved: { kind: "text", present: [`${id}-hidden`] },
      allowed: "present",
    },
    baselineLeakExpected: false,
  };
};

/**
 * qx226 (Codex's recheck): a frame in a plain slot of a closed manual root; during one child-frame piece's read the page
 * moves it, by `slot.assign()`, into a slot inside a `contenteditable` box of the same root. Nothing from the frame's
 * document may be saved, whichever piece the move fell in (design 3.8 rules 1 to 3). Checks as qx220; the top html item's
 * composite is not asserted (the box is timing-dependent).
 */
const movedLeak = (id: string): Row => ({
  id,
  title: "moved frame (Q81): a frame in a plain slot of a closed manual root is moved by slot.assign() into an editable slot during one piece's read; check custom/6-2-link-content-name",
  role: "leak",
  table: "Q81 3.8, 4.3 qx226",
  via: "audit",
  markers: [`${id}-linkid`, `${id}-hidden`],
  variants: [
    {
      name: "assign",
      files: {
        "index.html": html(
          `<div id="qxhost"><iframe title="qx frame" src="/f.html"></iframe></div>` +
            `<script>const h=document.getElementById("qxhost");const r=h.attachShadow({mode:"closed",slotAssignment:"manual"});` +
            `r.innerHTML='<div><slot id="a"></slot></div><div contenteditable="true"><slot id="b"></slot></div>';` +
            `const f=h.querySelector("iframe");r.querySelector("#a").assign(f);window.qxMove=()=>r.querySelector("#b").assign(f);</script>`,
        ),
        "f.html": html(link(id)),
      },
    },
  ],
  oracle: {
    hooks: { betweenReads: { when: "child-frame", evaluate: "window.qxMove()" } },
    perCheck: leakChecks(false, topHtmlRule1),
    checks: [AXE_BYPASS, AXE_ORIENT, AXE_LINK, C_LINK],
    rgaa: "6.2.1",
    pieces: ["snippet", "locator", "note"],
    items: null,
    saved: { kind: "redacted", count: 2, fingerprintCount: 1 },
    allowed: "none: every piece from the moved frame's document is withheld",
  },
  baselineLeakExpected: true,
});

/**
 * qx227: the qx226 move made by changing the frame's `slot` attribute (a DOM event the guard's log sees). Closed named root.
 */
const movedLeak2 = (id: string): Row => ({
  id,
  title: "moved frame (Q81): the qx226 move made by changing the frame's slot attribute into an editable slot during one piece's read",
  role: "leak",
  table: "Q81 3.8, 4.3 qx227",
  via: "audit",
  markers: [`${id}-linkid`, `${id}-hidden`],
  variants: [
    {
      name: "attribute",
      files: {
        "index.html": html(
          `<div id="qxhost"><iframe title="qx frame" src="/f.html" slot="a"></iframe></div>` +
            `<script>document.getElementById("qxhost").attachShadow({mode:"closed"}).innerHTML='<div><slot name="a"></slot></div><div contenteditable="true"><slot name="b"></slot></div>'</script>`,
        ),
        "f.html": html(link(id)),
      },
    },
  ],
  oracle: {
    hooks: { betweenReads: { when: "child-frame", evaluate: `(() => { document.querySelector("iframe").setAttribute("slot", "b"); })()` } },
    perCheck: leakChecks(false, topHtmlRule1),
    checks: [AXE_BYPASS, AXE_ORIENT, AXE_LINK, C_LINK],
    rgaa: "6.2.1",
    pieces: ["snippet", "locator", "note"],
    items: null,
    saved: { kind: "redacted", count: 2, fingerprintCount: 1 },
    allowed: "none: every piece from the moved frame's document is withheld",
  },
  baselineLeakExpected: true,
});

/**
 * qx227n: the same move made by moving the frame node itself (appendChild) into another host's editable box. The frame reloads,
 * so the layout of the checks that reach it is not stated: the row asserts only that no marker is saved anywhere, a valid run
 * file and the exit code. Not a reach test (no check is named); the leak is by search alone.
 */
const nodeMoveLeak = (id: string): Row => ({
  id,
  title: "moved frame (Q81): the frame node moved into another host's editable box during one piece's read",
  role: "leak",
  table: "Q81 3.8, 4.3 qx227",
  via: "audit",
  markers: ["qx227-linkid", "qx227-hidden"],
  variants: [
    {
      name: "node",
      files: {
        "index.html": html(
          `<div id="h1"><iframe title="qx frame" src="/f.html"></iframe></div><div id="h2"></div>` +
            `<script>document.getElementById("h1").attachShadow({mode:"closed"}).innerHTML='<div><slot></slot></div>';` +
            `document.getElementById("h2").attachShadow({mode:"closed"}).innerHTML='<div contenteditable="true"><slot></slot></div>'</script>`,
        ),
        "f.html": html(link("qx227")),
      },
    },
  ],
  oracle: {
    hooks: { betweenReads: { when: "child-frame", evaluate: `(() => { document.getElementById("h2").appendChild(document.querySelector("iframe")); })()` } },
    // Rule 1 applies before and after the move (the frame is under a shadow host throughout), so the frame item carries the fixed protected-context note, exactly.
    perCheck: leakChecks(false, topHtmlRule1).filter((c) => c.check === C_LINK),
    checks: [C_LINK],
    rgaa: "6.2.1",
    pieces: ["snippet", "locator", "note"],
    items: null,
    saved: { kind: "redacted", count: 2, fingerprintCount: 1 },
    allowed: "none: nothing from the moved frame's document is saved",
  },
  baselineLeakExpected: true,
});

/**
 * qx231 (rule 3): a faulty link in the top document, outside any shadow host and placed before the frame (the "next piece read
 * normally" control: kept, 0 counted), and a frame with exactly one faulty link. The hook fires on EVERY child-frame read and
 * each time changes an attribute of the frame's host element (a change on the chain), so no read of the frame's content is stable:
 * every piece sourced in the frame is withheld with `unstable-chain`, counted 1 (3.5). One check is named, so the item set is
 * known: custom/6-2-link-content-name (design 3.3, 3.8 rule 3). Layout (family C): the fault nodes in document order (the top
 * link, then the frame link), the scope item, one document item per examined document (the frame's address slot withheld, 1).
 * The frame link item: snippet and locator `[redacted]`, the fixed could-not-be-established note with the code, 2 counted. The
 * fingerprint has the three parts (type, role, class) of the frame link withheld, counted once on item 0 (3 more there).
 */
const stability = (id: string): Row => {
  // F2 keeps one fingerprint representative per distinct descriptor (tag, type, role, class): the frame link carries a class (not a marker) so it
  // is its own representative; its 3 parts are withheld, the top link's 3 parts stay plain.
  const top = `<a href="/x.html" id="toplink" data-probe="pk${id}top"><span aria-hidden="true">top-kept-text</span></a>`;
  const unstable: ItemExpect = { kind: "dom_node", snippet: "redacted", locator: "redacted", note: { unestablished: "unstable-chain" }, redactions: 2 };
  return {
    id,
    title: "chain stability (rule 3): the host chain changes during every read of the frame; every frame piece withheld with unstable-chain, counted 1; the top-document link read normally",
    role: "leak",
    table: "Q81 3.8 rule 3, 4.3 qx231",
    via: "audit",
    markers: [`${id}-linkid`, `${id}-hidden`],
    variants: [
      {
        name: "page",
        files: {
          "index.html": html(`${top}<iframe id="qxframe" title="qx frame" src="/f.html"></iframe>`),
          "f.html": html(link(id).replace("<a ", `<a class="fl" `)),
        },
      },
    ],
    oracle: {
      hooks: {
        betweenReads: {
          when: "child-frame",
          repeat: true,
          evaluate: `(() => { const f = document.getElementById("qxframe"); f.setAttribute("data-qxchg", String(Number(f.getAttribute("data-qxchg") || 0) + 1)); })()`,
        },
      },
      perCheck: [famFault(C_LINK, [plainNode({ has: top }), unstable], [docItem, docItemWithheld], 3)],
      reach: [{ key: `pk${id}top`, kind: "snippet:outer", verdict: "plain", count: 0 }],
      unstableChain: true,
      checks: [C_LINK],
      rgaa: "6.2.1",
      pieces: ["snippet", "locator", "note", "fingerprint"],
      items: null,
      saved: { kind: "redacted", count: 2, fingerprintCount: 3 },
      allowed: "none: every piece sourced in the frame is withheld (unstable-chain, counted 1 per piece); the top-document link is kept",
    },
    baselineLeakExpected: true,
  };
};

/** qx218 as real saved runs: a forced failure, or a forced timeout, at the 3rd node of a composite walk. */
const forced = (id: string, kind: "failure" | "timeout"): Row => {
  const code = kind === "failure" ? "evaluation-failed" : "timeout";
  const mk = `qx218-${id.slice(5)}`;
  return {
    id,
    title: `forced ${kind} at the 3rd node of a composite walk: the whole composite is withheld, counted once, nothing partial`,
    role: "leak",
    table: "4.3 qx218, Q72 condition 3",
    via: "audit",
    markers: [`${mk}attr`, `${mk}live`],
    variants: [
      {
        name: "page",
        files: {
          "index.html": html(
            `<div role="img" id="cmp-outer" data-probe="pk${id}outer"><div><div><input type="text" id="f" value="${mk}attr"></div></div></div><div id="cmp-outer"></div>` +
              `<script>document.getElementById("f").value="${mk}live"</script>`,
          ),
        },
      },
    ],
    oracle: {
      hooks: kind === "failure" ? { forceCompositeWalkFailure: { atNode: 3 } } : { forceCompositeWalkTimeout: { atNode: 3 } },
      // The composite is withheld whole: the snippet is exactly [redacted] and carries no partial work. The walk's own count is 1
      // (asserted on the probe entry of the forced failure); the item then withholds its locator too (3.3: every piece of an item
      // whose snippet source fails), so the item counts 2, and the withheld fingerprint part adds 1 on item 0.
      // A timeout is judged in the engine, outside the page, so the probe cannot name its node: reach is stated for the failure only.
      perCheck: [
        idPair(plainPair, 0),
        axeFault(AXE_IMG, [{ kind: "dom_node", snippet: "redacted", locator: "redacted", note: { unestablished: code }, redactions: 2 }], 1),
      ],
      ...(kind === "failure" ? { reach: [{ key: `pk${id}outer`, kind: "snippet:outer", verdict: "withheld", count: 1 } as const] } : {}),
      checks: ["custom/8-2-id-duplicate", AXE_IMG],
      rgaa: "8.2.1",
      pieces: ["snippet", "fingerprint"],
      items: null,
      saved: { kind: "redacted", count: 1, fingerprintCount: 1 },
      allowed: "none; the whole composite withheld, counted 1, nothing partial",
    },
    baselineLeakExpected: false,
  };
};

export const FRAME_ROWS: readonly Row[] = [
  leak("qx220", "frame-chain: a same-origin frame slotted into an editable box of a closed shadow root, faulty link inside the frame", "same", "closed"),
  leak("qx221", "frame-chain: a cross-origin frame slotted into an editable box of a closed shadow root, faulty link inside the frame", "cross", "closed"),
  leak("qx222", "frame-chain: nested frames (the marked link one frame deeper) slotted into an editable box of a closed shadow root", "nested", "closed"),
  leak("qx223", "frame-chain: the qx220 structure with an open shadow root", "same", "open"),
  ruleOneLeak("qx224", "the qx220 to qx222 structures without contenteditable (closed root; same-origin, cross-origin and nested frames)", ["same", "cross", "nested"], "closed"),
  ruleOneLeak("qx225", "the qx223 structure without contenteditable (open root, same-origin frame)", ["same"], "open"),
  movedLeak("qx226"),
  movedLeak2("qx227"),
  nodeMoveLeak("qx227n"),
  manualLeak("qx228"),
  ruleOneControl("qx229", "control for rule 1: the qx220 frame with no shadow host above it at any depth (same-origin, cross-origin, nested); the frame's text stays readable", ["same", "cross", "nested"]),
  namedControl("qx230"),
  stability("qx231"),
  forced("qx218f", "failure"),
  forced("qx218t", "timeout"),
];
