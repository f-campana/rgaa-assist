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
function leakChecks(nested: boolean): CheckExpect[] {
  return [
    axeAbstain(AXE_BYPASS, [protectedNode]),
    axeAbstain(AXE_ORIENT, nested ? [topHtmlLeak, protectedNode, protectedNode] : [topHtmlLeak, protectedNode]),
    axeFault(AXE_LINK, [protectedNode], 1),
    famFault(C_LINK, [protectedNode], nested ? [docItem, docItemWithheld, docItemWithheld] : [docItem, docItemWithheld], 3),
  ];
}

/** The same structure without a box: the frame's plain text stays readable, nothing is counted in the frame's documents. */
function controlChecks(n: string, nested: boolean): CheckExpect[] {
  const marker = plainNode({ has: `${n}-hidden` });
  const faulty = plainNode({ has: linkSnippet(n) });
  return [
    axeAbstain(AXE_BYPASS, [nested ? plainNode("plain") : marker]),
    axeAbstain(AXE_ORIENT, nested ? [topHtmlControl, plainNode("plain"), marker] : [topHtmlControl, marker]),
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

const control = (id: string, title: string, shapes: readonly Shape[], mode: "open" | "closed"): Row => ({
  id,
  title,
  role: "control",
  table: "Q80, 4.3 qx014-016, 2.3",
  via: "audit",
  markers: [`${id}-linkid`, `${id}-hidden`],
  variants: shapes.map((s) => ({ name: s, files: files(id, s, mode, false) })),
  oracle: {
    perCheck: Object.fromEntries(shapes.map((s) => [s, controlChecks(id, s === "nested")])),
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
  control("qx224", "control for qx220 to qx222: the same structures without contenteditable (closed root; same-origin, cross-origin and nested frames); the frame's text stays readable", ["same", "cross", "nested"], "closed"),
  control("qx225", "control for qx223: the open-root structure without contenteditable; the frame's text stays readable", ["same"], "open"),
  forced("qx218f", "failure"),
  forced("qx218t", "timeout"),
];
