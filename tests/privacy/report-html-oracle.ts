/**
 * H2 (privacy design 5.1 and 5.3). Compare two independent sequences:
 * Chromium's decoded document, and the fixture projected through the slot
 * map and fixed labels. Keep the boundaries of records and links, even empty
 * ones. A correct value at a correct path in the wrong record still fails.
 *
 * The browser belongs to the caller. Reuse a single isolated page per suite.
 * No diagnostic quotes a document, fixture value or marker suffix.
 */
import type { Browser, Page } from "playwright";
import { SLOT_PATTERNS } from "../../src/report/slots.ts";
import { REPORT_CSS } from "../../src/report/html-style.ts";
import type { Lang } from "../../src/report/text.ts";
import type { RunFile } from "../../src/schema/run.ts";
import { expectedBody, type Event } from "./report-html-expected.ts";
import { prefixOf } from "./search.ts";

const CSP = "default-src 'none'; style-src 'unsafe-inline'; img-src 'none'; font-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'";
const TITLE = {
  en: "By task · Automated checks · rgaa-assist",
  fr: "Par tâche · Vérifications automatiques · rgaa-assist",
};
const ELEMENTS = [
  "html head meta title style body header nav main section footer h1 h2 h3 h4 p ul ol li dl dt dd",
  "details summary pre code a span strong em",
].join(" ").split(" ");

export async function makeReportPage(browser: Browser): Promise<Page> {
  const page = await browser.newPage({ javaScriptEnabled: false, serviceWorkers: "block" });
  await page.context().route("**/*", (request) => request.abort());
  return page;
}

interface Snapshot {
  body: Event[];
  separate: string[];
  css: string;
  invalid: string;
}

// The project compiles with ES libraries only. These are the DOM members
// the isolated Playwright evaluation reads. No page script is enabled.
interface DomNode {
  nodeType: number;
  localName: string;
  name: string;
  publicId: string;
  systemId: string;
  textContent: string;
  childNodes: ArrayLike<DomNode>;
  parentNode: DomNode | null;
  attributes: ArrayLike<{ name: string; value: string }>;
  getAttribute(name: string): string | null;
}

async function readDocument(page: Page, html: string, lang: Lang): Promise<Snapshot> {
  await page.setContent(html);
  // Send compact JSON once, including large grids, to avoid a remote handle
  // (or a Playwright serialization wrapper) per node.
  const snapshot = await page.evaluate(({ allowed, language, title, policy }) => {
    const { document } = globalThis as unknown as { document: DomNode };
    const separate: string[] = [];
    const body: Event[] = [];
    const elements = new Set(allowed);
    const ids = new Set<string>();
    const slots = new Set<string>();
    const links: string[] = [];
    let invalid = "";
    let css = "";
    const children = (n: DomNode) => Array.from(n.childNodes);
    const exact = (node: DomNode, tag: string, attrs: Record<string, string> = {}) => {
      if (node.localName !== tag || node.attributes.length !== Object.keys(attrs).length ||
          Object.entries(attrs).some(([k, v]) => node.getAttribute(k) !== v)) invalid ||= "head or root";
    };
    function linkPart(node: DomNode): boolean {
      if (node.nodeType === 3) return true;
      return node.nodeType === 1 && (node.localName === "span" || node.localName === "strong") &&
        (node.attributes.length > 0 || node.childNodes.length > 0) && children(node).every(linkPart);
    }
    // The question's French lines and part values are checked by the
    // independent event sequence. Preserve the lead, each bullet and the
    // original inline code boundaries even though bare spans of prose
    // elsewhere in the report do not contribute open/end events.
    function question(node: DomNode): void {
      const [lead, list, extra] = children(node);
      if (node.localName !== "section" || node.getAttribute("lang") !== "fr" || extra ||
          lead?.localName !== "p" || (list && (list.localName !== "ul" || !list.childNodes.length))) {
        invalid ||= "question";
        return;
      }
      const lines = [lead, ...(list ? children(list) : [])];
      for (const [i, line] of lines.entries()) {
        if ((i && line.localName !== "li") || !line.childNodes.length) invalid ||= "question line";
        for (const part of children(line)) {
          const code = part.localName === "code";
          const span = code && part.childNodes.length === 1 ? part.childNodes[0] : part;
          const slot = span?.localName === "span" ? span.getAttribute("data-slot") : null;
          const match = slot?.match(/-line\[(\d+)\]-part\[(\d+)\]$/);
          if (!match || Number(match[1]) !== i || (Number(match[2]) % 2 === 1) !== code) {
            invalid ||= "question part";
          }
        }
      }
    }
    function visit(node: DomNode, inBody: boolean): void {
      if (node.nodeType === 8) {
        separate.push(node.textContent);
        invalid ||= "comment";
        return;
      }
      if (node.nodeType === 3) {
        if (inBody) {
          const last = body.at(-1);
          if (last?.[0] === "text") last[1] += node.textContent;
          else body.push(["text", node.textContent]);
        } else if (node.textContent !== "") invalid ||= "outside body";
        return;
      }
      const tag = node.localName;
      if (node.nodeType !== 1 || !elements.has(tag)) {
        invalid ||= "element";
        return;
      }
      for (const attr of Array.from(node.attributes)) separate.push(attr.value);
      if (!inBody) {
        if (tag === "html") {
          exact(node, tag, { lang: language });
          if (children(node).map((child) => child.localName).join() !== "head,body") invalid ||= "root";
        } else if (tag === "head") {
          exact(node, tag);
          const parts = children(node);
          if (parts.map((n) => n.localName).join() !== "meta,meta,meta,title,style") {
            invalid ||= "head children";
            return;
          }
          exact(parts[0]!, "meta", { "http-equiv": "Content-Security-Policy", content: policy });
          exact(parts[1]!, "meta", { charset: "utf-8" });
          exact(parts[2]!, "meta", { name: "viewport", content: "width=device-width" });
          exact(parts[3]!, "title");
          exact(parts[4]!, "style");
          if (parts[3]!.textContent !== title) invalid ||= "title";
          css = parts[4]!.textContent;
          separate.push(parts[3]!.textContent, css);
          for (const part of parts) for (const attr of Array.from(part.attributes)) separate.push(attr.value);
          return;
        } else if (tag === "body") exact(node, tag);
        else invalid ||= "outside body";
        for (const child of children(node)) visit(child, tag === "body");
        return;
      }
      if (["html", "head", "meta", "title", "style", "body"].includes(tag)) invalid ||= "head element in body";
      const id = node.getAttribute("id");
      const slot = node.getAttribute("data-slot");
      const href = node.getAttribute("href");
      // A deliberately narrower subset of §3.1, the attributes in this
      // template only. All values and locations are compared below.
      for (const attr of Array.from(node.attributes)) {
        if (!["id", "href", "data-slot", "class", "lang", "aria-label"].includes(attr.name)) invalid ||= "attribute";
      }
      if (id !== null) {
        if (ids.has(id)) invalid ||= "duplicate id";
        ids.add(id);
      }
      if ((href !== null) !== (tag === "a")) invalid ||= "anchor";
      if (href !== null) {
        links.push(href);
        // Q107 links combine a visible label, named references and, in
        // some cases, a visually hidden target. Check the precise sequence
        // including every href below and disallow non-phrasing children.
        if (!node.textContent.trim() || !children(node).every(linkPart)) invalid ||= "anchor contents";
      }
      if (node.getAttribute("class") === "question") question(node);
      if (tag === "details" && (node.childNodes[0]?.localName !== "summary" ||
          children(node).filter(c => c.localName === "summary").length !== 1)) invalid ||= "disclosure";
      if (tag === "summary" && (node.parentNode?.localName !== "details" || !node.textContent.trim())) {
        invalid ||= "summary";
      }
      if (slot !== null) {
        if (slots.has(slot)) invalid ||= "duplicate slot";
        slots.add(slot);
        if (tag !== "span" || node.attributes.length !== 1 || children(node).some((n) => n.nodeType !== 3)) {
          invalid ||= "slot contents";
        }
        body.push(["slot", slot, node.textContent]);
      } else {
        const attrs = Array.from(node.attributes, ({ name, value }) => [name, value]).sort();
        const track = attrs.length > 0 || ["details", "summary", "h1", "h2", "h3", "h4"].includes(tag);
        if (track) body.push(["open", tag, JSON.stringify(attrs)]);
        for (const child of children(node)) visit(child, true);
        if (track) body.push(["end"]);
      }
    }
    const nodes = children(document);
    const doctype = nodes[0];
    if (nodes.length !== 2 || doctype?.nodeType !== 10 || doctype.name !== "html" || doctype.publicId || doctype.systemId) {
      invalid ||= "doctype or extra node";
    }
    for (const node of nodes) if (node.nodeType !== 10) visit(node, false);
    if (links.some((href) => !href.startsWith("#") || !ids.has(href.slice(1)))) invalid ||= "fragment";
    return JSON.stringify({ body, separate, css, invalid });
  }, { allowed: ELEMENTS, language: lang, title: TITLE[lang], policy: CSP });
  return JSON.parse(snapshot) as Snapshot;
}

interface Markers {
  allowed?: readonly string[];
  withheld?: readonly string[];
}

function* offsets(text: string, marker: string): Generator<number> {
  for (let i = text.indexOf(marker); i !== -1; i = text.indexOf(marker, i + 1)) yield i;
}

/**
 * H2 locates a hit by its first UTF-16 code unit. The body stream has one
 * interval per slot and per uninterrupted stretch of the remainder. Other
 * streams never join the body or each other. Match overlapping hits too.
 */
function checkMarkers(actual: Snapshot, expected: Event[], { allowed = [], withheld = [] }: Markers): void {
  if (!allowed.length && !withheld.length) return;
  const intervals: { end: number; slot?: string }[] = [];
  let stream = "";
  for (const event of actual.body) {
    if (event[0] === "slot") {
      stream += event[2];
      intervals.push({ end: stream.length, slot: event[1] });
    } else if (event[0] === "text") {
      stream += event[1];
      intervals.push({ end: stream.length });
    }
  }

  // Derive permissions from complete markers in fixture slots only. A
  // shared prefix counts once per offset, even when one marker starts
  // with another. An orphan prefix is never included in the permission.
  const counts = new Map<string, Map<string, number>>();
  const byPrefix = new Map<string, Set<string>>();
  for (const marker of allowed) {
    const prefix = prefixOf(marker);
    const group = byPrefix.get(prefix) ?? new Set<string>();
    group.add(marker);
    byPrefix.set(prefix, group);
    counts.set(marker, new Map());
    counts.set(prefix, new Map());
  }
  for (const event of expected) {
    if (event[0] !== "slot") continue;
    const [, name, value] = event;
    for (const [prefix, group] of byPrefix) {
      for (const at of offsets(value, prefix)) {
        const matches = new Set<string>();
        for (const marker of group) {
          if (value.startsWith(marker, at)) {
            matches.add(marker);
            matches.add(prefix);
          }
        }
        for (const needle of matches) {
          const slots = counts.get(needle)!;
          slots.set(name, (slots.get(name) ?? 0) + 1);
        }
      }
    }
  }
  for (const marker of withheld) {
    counts.set(marker, new Map());
    counts.set(prefixOf(marker), new Map());
  }
  for (const [needle, remaining] of counts) {
    const prefix = prefixOf(needle);
    if (actual.separate.some((text) => text.includes(needle))) throw new Error(`H2 ${prefix} outside body`);
    let i = 0;
    for (const at of offsets(stream, needle)) {
      while (intervals[i]!.end <= at) i++;
      const { slot, end } = intervals[i]!;
      if (slot === undefined) throw new Error(`H2 ${prefix} in remainder`);
      if (end < at + needle.length) throw new Error(`H2 ${prefix} crosses locations`);
      const n = remaining.get(slot);
      if (!n) throw new Error(`H2 ${prefix} unexpected occurrence`);
      remaining.set(slot, n - 1);
    }
    if (Array.from(remaining.values()).some((n) => n !== 0)) throw new Error(`H2 ${prefix} missing occurrence`);
  }
}

// §5.1 transcribed independently. Compare the *entire* registry, including
// optional fields absent from this particular fixture.
function patterns(prefix: string, suffixes: string) {
  return suffixes.split(" ").map(s => prefix + "-" + s);
}
const page = "s4-page[p]";
const state = page + "-state[q]";
const block = "s7-r[r]-p[p]";
const target = block + "-t[t]";
const finding = target + "-f[f]";
const observation = finding + "-o[o]";
const table = [
  ...patterns("s0", "name date version f[f]-target"),
  ...patterns("ux", "pages targets fail-groups reviewed not-run unreached missing paper"),
  ...["page", "target", "state", "process", "processid", "outside", "document", "check", "criterion", "title", "theme", "test"]
    .map(role => `ref-${role}[i]-use[u]`),
  ...["page", "decided", "failures", "entries", "tests", "targets", "order", "checks", "results", "sessions", "document"]
    .map(role => `count-${role}[i]`),
  ...patterns("s1", "ruleset-id ruleset-version page[i] target[i] tests-decided"),
  ...patterns("s1-review[i]", "test target reason line[l]-part[k]"),
  ...patterns("s1-nottested[i]", "test target reason line[l]-part[k]"),
  ...patterns("s1-notexamined[i]", "target reason"),
  ...patterns("s3", "tool axe playwright browser os locale start end"),
  ...patterns("s3-ruleset[m]", "id version commit"),
  ...patterns("s4-project", "name ruleset regime language"),
  ...patterns("s4-model", "enabled allow-auth provider model"),
  ...patterns("s4", "viewport-w viewport-h absent[i] safeparam[i]"),
  ...patterns("s4-service[i]", "id name"),
  ...patterns("s4-process[i]", "id name step[k]"),
  ...patterns("s4-document[i]", "url service"),
  ...patterns(page, "id url kind[k] service auth expect-visible expect-url capture-screenshots capture-mask[k]"),
  ...patterns(state, "id expect-visible expect-url"),
  ...patterns(state + "-step[s]", "action url locator key w h"),
  ...patterns("s4-warning[w]", "code kind service process step page random other required"),
  ...patterns("s5-target[t]", "id requested-url effective-url vp-requested-w vp-requested-h vp-applied-w vp-applied-h"),
  ...patterns("s5-target[t]", "session prereq[k] expect-declared expect-before expect-met established"),
  ...patterns("s5-target[t]-step[s]", "action ok error"),
  ...patterns("s6-crit[i]", "id title"),
  ...patterns("s6-r[r]-c[c]", "page status reason[k] complete notrun[k] missing[k] pages[k]"),
  ...patterns("s6-r[r]-p[p]", "status reason[k] complete"),
  ...patterns(target, "target status reason[k] complete notrun[k]"),
  ...patterns(finding, "test status reason complete notrun[k]"),
  ...patterns(observation, "check outcome fingerprint"),
  ...patterns(observation + "-e[e]", "kind locator snippet note redactions"),
].sort();
const normalized = new Set(table.map(path => path.replace(/\[[a-z]\]/g, "[]")));

export async function checkReportHtml(
  page: Page, html: string, run: RunFile, lang: Lang, markers: Markers = {},
): Promise<void> {
  const actual = await readDocument(page, html, lang);
  const expected = expectedBody(run, lang);
  checkMarkers(actual, expected, markers);
  if (actual.invalid) throw new Error("H2 invalid " + actual.invalid);
  if (actual.css !== REPORT_CSS) throw new Error("H2 invalid stylesheet");
  checkCssPolicy(actual.css);
  const registry = [...SLOT_PATTERNS].sort();
  if (registry.length !== table.length || table.some((path, i) => path !== registry[i])) {
    throw new Error("H2 slot registry differs from section 5.1");
  }
  for (const [i, event] of expected.entries()) {
    if (event[0] === "slot" && !normalized.has(event[1].replace(/\[\d+\]/g, "[]"))) {
      throw new Error("H2 unexpected fixture path " + event[1]);
    }
    const seen = actual.body[i];
    if (!seen || event.length !== seen.length || event.some((value, j) => value !== seen[j])) {
      const expectedLocation = event[0] === "slot" ? event[1] : event[0] === "open" ? event[2] : event[0];
      throw new Error(`H2 differs at event ${i} (expected ${expectedLocation})`);
    }
  }
  if (actual.body.length !== expected.length) throw new Error("H2 extra body content");
}

export function checkCssPolicy(css: string): void {
  // Enforce §3.1 independently of the pin to the source stylesheet. Permit
  // print and width conditions only. "justify-content" is a layout property.
  const plain = css.replace(/@media\s+(?:print|\((?:(?:min|max)-)?width:\s*\d+(?:px|rem|em)\))\s*\{/g, "{");
  if (!css.trim() || /[@()\\]|\/\*|(?:^|[^\w-])content\s*:/i.test(plain)) {
    throw new Error("H2 invalid stylesheet");
  }
}
