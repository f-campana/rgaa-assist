/**
 * Q83 rows (design 3.8, 3.9, 4.3 qx232 to qx236). Written from the design (3.4, 3.4a, 3.5, 3.8, 3.9) and the fixture
 * source alone; no expectation comes from a saved run.
 *
 * - qx232 (P6) and qx233 (P7): a page script redefines `assignedSlot` or `attributes` on the built-in prototypes. Design 3.9:
 *   every guard read runs in an engine-owned isolated world, so the page's patch cannot change the verdict. The link sits in
 *   an editable box (qx232: a `contenteditable` element around a `<slot>` in an open root; qx233: a `contenteditable` div),
 *   so its pieces are withheld exactly as in qx001 and qx228: snippet and locator `[redacted]`, the fixed protected note,
 *   2 counted per item, and the three fingerprint parts of `custom/6-2-link-content-name` counted once on item 0 (3.5, 3.6).
 *   The html composite of the top document (the items of `axe/bypass` and `axe/css-orientation-lock`) is kept, with the
 *   protected nodes replaced in place (3.4a; counts at `topHtmlInPlace`).
 * - qx234: control, the same patches, plain content: kept, 0 counted.
 * - qx235 (rule 2 widened, Q83): a light-DOM child of a host whose root is manual is protected, whatever its assignment, so
 *   an UNASSIGNED child is withheld too. An unassigned child is not rendered, so axe and the family C checks cannot name it;
 *   the pair of duplicated ids (8.2.1, a DOM check) reaches it, as in qx003: two element items, each with snippet, locator
 *   and the id slot withheld (3 counted), and the first element's id as a withheld fingerprint part (1 more on item 0).
 * - qx236 (P2, a real move): a frame with no shadow host above it. The betweenReads hook attaches a closed shadow root to the
 *   frame's ancestor during a child-frame read. The oracle asserts the hook fired. Every piece sourced in the frame is
 *   withheld, counted 1: the piece read during the change with `unstable-chain` (3.8 rule 3), the pieces read after it with
 *   `protected-frame` (rule 1). One check is named, so the item set is known (family C, as qx231).
 */
import { axeAbstain, axeFault, axePass, docItem, docItemWithheld, famFault, idPair, plainNode, protectedNode, protectedNodeWithSlot } from "./shapes.ts";
import type { CheckExpect, ItemExpect, Row, Variant } from "./types.ts";

const C_LINK = "custom/6-2-link-content-name";
const C_ID = "custom/8-2-id-duplicate";
const AXE_LINK = "axe/link-name";
const AXE_BYPASS = "axe/bypass";
const AXE_ORIENT = "axe/css-orientation-lock";

const html = (body: string): string =>
  `<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>qx page</title></head><body>${body}</body></html>`;

/** The faulty link: no accessible name (its only content is aria-hidden), the marker in its id and text. */
const link = (n: string): string => `<a href="/x.html" id="${n}-linkid" data-probe="pk${n}link"><span aria-hidden="true">${n}-hidden</span></a>`;

/** P6: `assignedSlot` returns null on Element.prototype and Text.prototype. */
const PATCH_ASSIGNED_SLOT = `<script>for(const P of [Element.prototype,Text.prototype])Object.defineProperty(P,"assignedSlot",{get(){return null},configurable:true});</script>`;
/** P7: `attributes` drops `contenteditable`. */
const PATCH_ATTRIBUTES = `<script>{const d=Object.getOwnPropertyDescriptor(Element.prototype,"attributes");Object.defineProperty(Element.prototype,"attributes",{get(){return Array.from(d.get.call(this)).filter(a=>a.name!=="contenteditable")},configurable:true});}</script>`;

/**
 * The top document's html item (the items of `axe/bypass` and `axe/css-orientation-lock`) in qx232 and qx233. Reason: context established in
 * the isolated world (3.9), so 3.4a applies: the composite is kept, each protected node replaced in place by `[redacted]` (subtree included,
 * counted 1) and the contents of each `script` element replaced (counted 1 each); snippet masked in place, locator and note plain.
 * qx232: the slotted link (protected through its flat-tree ancestor, the editable box) 1 + two scripts 2 = 3. qx233: the contenteditable
 * div 1 + the one patch script 1 = 2. Same as the unpatched shapes (qx213-like, qx001-like). Derived from the fixture and 3.4a, not from a run.
 */
const topHtmlInPlace = (n: number): ItemExpect => ({ kind: "dom_node", snippet: "masked", locator: "plain", note: "plain", redactions: n });
/** The same item on a plain page: the guarded walk masks only the contents of the page's script elements, 1 counted each (as qx229); qx234 has two patch scripts. */
const topHtmlControl: ItemExpect = { kind: "dom_node", snippet: "masked", locator: "plain", note: "plain", redactions: 2 };

/** The link items withheld per piece (as qx228), and the composites. */
const leakChecks = (htmlCount: number): CheckExpect[] => [
  axeAbstain(AXE_BYPASS, [topHtmlInPlace(htmlCount)]),
  axeAbstain(AXE_ORIENT, [topHtmlInPlace(htmlCount)]),
  axeFault(AXE_LINK, [protectedNode], 1),
  famFault(C_LINK, [protectedNode], [docItem], 3),
];

const patchLeak = (id: string, title: string, table: string, body: string, htmlCount: number): Row => ({
  id,
  title,
  role: "leak",
  table,
  via: "audit",
  markers: [`${id}-linkid`, `${id}-hidden`],
  variants: [{ name: "page", files: { "index.html": html(body) } }],
  oracle: {
    perCheck: leakChecks(htmlCount),
    reach: [{ key: `pk${id}link`, kind: "snippet", verdict: "withheld", count: 1 }],
    checks: [AXE_BYPASS, AXE_ORIENT, AXE_LINK, C_LINK],
    rgaa: "6.2.1",
    pieces: ["snippet", "locator", "note", "fingerprint"],
    items: null,
    saved: { kind: "redacted", count: 2, fingerprintCount: 3 },
    allowed: "none: the guard reads in an isolated world, so a page patch of a built-in cannot change the verdict (3.9); link pieces withheld per piece, the html composite kept with the protected nodes replaced in place",
  },
  baselineLeakExpected: true,
});

/** qx232, P6. */
const p6 = (id: string): Row =>
  patchLeak(
    id,
    "P6 (Q83): assignedSlot redefined to return null on Element.prototype and Text.prototype; a light-DOM faulty link slotted into a contenteditable element of an open root",
    "Q83 3.9, 4.3 qx232",
    `${PATCH_ASSIGNED_SLOT}<div id="qxhost">${link(id)}</div>` +
      `<script>document.getElementById("qxhost").attachShadow({mode:"open"}).innerHTML='<div contenteditable="true"><slot></slot></div>'</script>`,
    3,
  );

/** qx233, P7. */
const p7 = (id: string): Row =>
  patchLeak(
    id,
    "P7 (Q83): Element.prototype.attributes redefined to drop contenteditable; a faulty link inside a contenteditable div",
    "Q83 3.9, 4.3 qx233",
    `${PATCH_ATTRIBUTES}<div contenteditable="true">${link(id)}</div>`,
    2,
  );

/** qx234, the control: both patches, plain content, no box and no slot. */
const patchControl = (id: string): Row => {
  const snippet = link(id);
  const faulty = plainNode({ has: snippet });
  return {
    id,
    title: "control for qx232 and qx233: the same getter patches on a page whose faulty link is plain (no box, no slot); text kept",
    role: "control",
    table: "Q83 3.9, 4.3 qx234",
    via: "audit",
    markers: [`${id}-linkid`, `${id}-hidden`],
    variants: [{ name: "page", files: { "index.html": html(`${PATCH_ASSIGNED_SLOT}${PATCH_ATTRIBUTES}<div>${link(id)}</div>`) } }],
    oracle: {
      perCheck: [axeAbstain(AXE_BYPASS, [topHtmlControl]), axeAbstain(AXE_ORIENT, [topHtmlControl]), axeFault(AXE_LINK, [faulty], 0), famFault(C_LINK, [faulty], [docItem], 0)],
      reach: [{ key: `pk${id}link`, kind: "snippet:outer", verdict: "plain", count: 0 }],
      expect: [{ check: AXE_LINK, piece: "snippet", contains: snippet }],
      checks: [AXE_BYPASS, AXE_ORIENT, AXE_LINK, C_LINK],
      rgaa: "6.2.1",
      pieces: ["snippet", "locator"],
      items: null,
      saved: { kind: "text", present: [`${id}-hidden`] },
      allowed: "present",
    },
    baselineLeakExpected: false,
  };
};

/** qx235: two unassigned light-DOM children with one duplicated id, children of a host whose root is manual (never assigned). */
const unassigned = (id: string): Row => ({
  id,
  title: "rule 2 widened (Q83): light-DOM children, never assigned, of a host whose shadow root is manual; closed and open variants; the 8.2.1 pair reaches them",
  role: "leak",
  table: "Q83 3.8 rule 2, 4.3 qx235",
  via: "audit",
  markers: [`${id}-dup`, `${id}-a`, `${id}-b`],
  variants: (["closed", "open"] as const).map(
    (m): Variant => ({
      name: m,
      files: {
        "index.html": html(
          `<div id="qxhost"><span id="${id}-dup">${id}-a</span><span id="${id}-dup">${id}-b</span></div>` +
            `<script>document.getElementById("qxhost").attachShadow({mode:"${m}",slotAssignment:"manual"}).innerHTML='<div><slot></slot></div>'</script>`,
        ),
      },
    }),
  ),
  oracle: {
    perCheck: Object.fromEntries((["closed", "open"] as const).map((m) => [m, [idPair([protectedNodeWithSlot, protectedNodeWithSlot], 1)]])),
    checks: [C_ID],
    rgaa: "8.2.1",
    pieces: ["snippet", "locator", "note", "fingerprint"],
    items: 2,
    saved: { kind: "redacted", count: 3, fingerprintCount: 1 },
    allowed: "none: every light-DOM child of a manual-root host is withheld, assigned or not (rule 2)",
  },
  baselineLeakExpected: true,
});

/**
 * qx236 (P2, a real move). The frame has no shadow host above it, so rule 1 does not apply to the first reads. The hook, on its
 * first child-frame read, attaches a closed shadow root to the frame's parent `div`, which makes the frame a light-DOM child of a
 * shadow host (rule 1) and changes the host chain (rule 3). The frame is not moved or reloaded. Layout (family C, as qx231): the
 * frame link item, the scope item, one document item per examined document (the frame's address slot withheld, 1). Item 0:
 * snippet and locator `[redacted]`, 2 counted. Its note is the fixed note of whichever piece failed first (`unstable-chain` for
 * the piece read during the change, `protected-frame` for a later one): the order in which the engine reads the item's pieces is
 * not fixed by the design, so the note is pinned to one of the two fixed notes (a one-of matcher). Fingerprint: the three parts of the
 * link withheld, counted once on item 0.
 * Probe checks: the hook fired for a child frame at least once; at least one piece withheld with `unstable-chain` and at least one
 * with `protected-frame`, each counted 1.
 */
const realMove = (id: string): Row => ({
  id,
  title: "P2 (Q83), a real move: a closed shadow root is attached to the frame's ancestor during a child-frame read; every frame piece withheld, counted 1 (unstable-chain, then protected-frame)",
  role: "leak",
  table: "Q83 3.8 rules 1 and 3, 4.3 qx236",
  via: "audit",
  markers: [`${id}-linkid`, `${id}-hidden`],
  variants: [
    {
      name: "page",
      files: {
        "index.html": html(`<div id="qxhost"><iframe title="qx frame" src="/f.html"></iframe></div>`),
        "f.html": html(link(id)),
      },
    },
  ],
  oracle: {
    hooks: { betweenReads: { when: "child-frame", evaluate: `document.getElementById("qxhost").attachShadow({mode:"closed"}).innerHTML='<slot></slot>'` } },
    hookFiredForChildFrame: true,
    unstableChain: true,
    protectedFrameAfterMove: true,
    // R7: exactly one of the two fixed notes (protected-frame is the fixed protected-context note; or unstable-chain); which piece is read first is not fixed by the design, so a one-of matcher.
    perCheck: [famFault(C_LINK, [{ kind: "dom_node", snippet: "redacted", locator: "redacted", note: { oneOf: ["protected", { unestablished: "unstable-chain" }] }, redactions: 2 }], [docItem, docItemWithheld], 3)],
    // No reach: a piece withheld before its node is resolved (unstable-chain, protected-frame) has no probe key.
    checks: [C_LINK],
    rgaa: "6.2.1",
    pieces: ["snippet", "locator", "note", "fingerprint"],
    items: null,
    saved: { kind: "redacted", count: 2, fingerprintCount: 3 },
    allowed: "none: every piece sourced in the frame is withheld, counted 1 (unstable-chain for the piece read during the change, protected-frame after)",
  },
  baselineLeakExpected: false,
});

/**
 * qx237 (review R1): the faulty link sits in a box that is editable through CSS, `-webkit-user-modify: read-write` (inline style) or
 * `read-write-plaintext-only` (stylesheet rule). It is a contenteditable box (the qx001 shape), so it is treated exactly like one
 * (3.4, 3.5, 3.6): link items withheld per piece (snippet and locator `[redacted]`, the fixed protected note, 2 counted per item), the
 * three fingerprint parts of `custom/6-2-link-content-name` counted once on item 0, axe's one fingerprint part counted once. The html
 * composites of `axe/bypass` and `axe/css-orientation-lock` are kept with the box replaced in place (3.4a): one per replaced node, so
 * 1 (the box; no script, the `style` element's text is not a script). Expected to fail on main (the engine fix is separate).
 */
const cssBoxLeak = (id: string): Row => ({
  id,
  title: "R1: a faulty link in a box editable through -webkit-user-modify (read-write inline; read-write-plaintext-only in a stylesheet): treated as a contenteditable box",
  role: "leak",
  table: "review R1, 3.4a, 3.5, 3.6, 4.3 qx001 shape",
  via: "audit",
  markers: [`${id}-linkid`, `${id}-hidden`],
  variants: [
    { name: "inline", files: { "index.html": html(`<div style="-webkit-user-modify: read-write">${link(id)}</div>`) } },
    {
      name: "stylesheet",
      files: { "index.html": html(`<style>.qxbox{-webkit-user-modify: read-write-plaintext-only}</style><div class="qxbox">${link(id)}</div>`) },
    },
  ],
  oracle: {
    perCheck: {
      inline: leakChecks(1),
      // axe evaluates the <style> element: no html item for css-orientation-lock (no_fault, one scope item, nothing counted).
      stylesheet: leakChecks(1).map((c) => (c.check === AXE_ORIENT ? axePass(AXE_ORIENT, ["plain"], 0) : c)),
    },
    reach: [{ key: `pk${id}link`, kind: "snippet", verdict: "withheld", count: 1 }],
    checks: [AXE_BYPASS, AXE_ORIENT, AXE_LINK, C_LINK],
    rgaa: "6.2.1",
    pieces: ["snippet", "locator", "note", "fingerprint"],
    items: null,
    saved: { kind: "redacted", count: 2, fingerprintCount: 3 },
    allowed: "none: a CSS-editable box is a protected context like contenteditable; link pieces withheld per piece, html composites kept with the box replaced in place (1)",
  },
  baselineLeakExpected: true,
});

/** qx238, the control for qx237: `-webkit-user-modify: read-only` is not editable; link kept, composites plain, 0 counted. */
const cssBoxControl = (id: string): Row => {
  const snippet = link(id);
  const faulty = plainNode({ has: snippet });
  const marker = plainNode({ has: `${id}-hidden` });
  return {
    id,
    title: "control for qx237: the same box with -webkit-user-modify: read-only; text kept",
    role: "control",
    table: "review R1, 4.3 qx237 control",
    via: "audit",
    markers: [`${id}-linkid`, `${id}-hidden`],
    variants: [{ name: "page", files: { "index.html": html(`<div style="-webkit-user-modify: read-only">${link(id)}</div>`) } }],
    oracle: {
      perCheck: [axeAbstain(AXE_BYPASS, [marker]), axeAbstain(AXE_ORIENT, [marker]), axeFault(AXE_LINK, [faulty], 0), famFault(C_LINK, [faulty], [docItem], 0)],
      reach: [{ key: `pk${id}link`, kind: "snippet:outer", verdict: "plain", count: 0 }],
      expect: [{ check: AXE_LINK, piece: "snippet", contains: snippet }],
      checks: [AXE_BYPASS, AXE_ORIENT, AXE_LINK, C_LINK],
      rgaa: "6.2.1",
      pieces: ["snippet", "locator"],
      items: null,
      saved: { kind: "text", present: [`${id}-hidden`] },
      allowed: "present",
    },
    baselineLeakExpected: false,
  };
};

export const Q83_ROWS: readonly Row[] = [p6("qx232"), p7("qx233"), patchControl("qx234"), unassigned("qx235"), realMove("qx236"), cssBoxLeak("qx237"), cssBoxControl("qx238")];
