/**
 * Composite pairs (design 4.3 qx038, qx215, qx217 and 4.5). The snippet channel of these composites is masked by
 * today's sanitiser, so the snippet rows (`qx038s`, `qx215s`, `qx217s` in rows2.ts) are not reached at baseline. The
 * fingerprint is built from the raw composite, so a pair that differs only inside the protected subtree shows a leak
 * there. After the build the expectation is identical fingerprints.
 */
import { axeFault, idNoDoctype, idPair, maskedNode, plainNode, plainPair } from "./shapes.ts";
import type { CheckExpect, ItemExpect, Row, Variant } from "./types.ts";

const C_ID = "custom/8-2-id-duplicate";
const AXE_IMG = "axe/role-img-alt";

const html = (body: string): string =>
  `<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>qx page</title></head><body>${body}</body></html>`;
const twin = (id: string): string => `<div id="${id}"></div>`;

/**
 * qx215x (Q83 tightening): the item of axe's role-img-alt on the XHTML composite. Pinned as far as the design fixes it: a `dom_node` item whose
 * snippet is withheld (exactly `[redacted]` or masked in place), whose locator is the engine path (3.2, no page text: plain) and whose note is
 * the declared template of the rule, no derived slot (plain). NOT pinned: `redactions` and the fingerprint-part count. Design 3.4a allows two
 * outcomes for XHTML template content: the engine's walk follows the document's type and masks the 2 nodes in place (snippet masked, 2 counted,
 * fingerprint part kept, 0), or the walk meets a representation it cannot traverse and withholds the whole composite (snippet exactly
 * `[redacted]`, 1 counted, 1 fingerprint part withheld). The design does not say which the engine must do, so the exact count stays `any`.
 */
const looseItem: ItemExpect = { kind: "dom_node", snippet: "withheld", locator: "plain", note: "plain", redactions: "any" };

/** The two checks of a composite pair: 8.2.1 (start tags, plain; no doctype in XHTML) and axe's role-img-alt on the composite (snippet masked in place `n` counted; its fingerprint part is a kept composite). */
const pairChecks = (n: number, xhtml: boolean, loose: boolean): CheckExpect[] => [
  xhtml ? idNoDoctype : idPair(plainPair, 0),
  axeFault(
    "axe/role-img-alt",
    [loose ? looseItem : maskedNode(n)],
    loose ? "any" : 0,
  ),
];

const compositePair = (id: string, title: string, body: (m: string) => string, allowed: string, n: number, xhtml = false, loose = false): Row => {
  const variant = (name: string, m: string): Variant =>
    xhtml
      ? {
          name,
          page: "index.xhtml",
          files: {
            "index.xhtml":
              `<?xml version="1.0" encoding="utf-8"?><html xmlns="http://www.w3.org/1999/xhtml" lang="fr"><head><title>qx page</title></head><body>` +
              `${body(m)}${twin("cmp-outer")}</body></html>`,
          },
        }
      : { name, files: { "index.html": html(`${body(m)}${twin("cmp-outer")}`) } };
  return {
    id,
    title,
    role: "pair",
    table: `4.3 ${id.slice(0, 5)}, 4.5`,
    via: "audit",
    markers: [`${id.slice(0, 5)}-${id.slice(5)}aaaa`, `${id.slice(0, 5)}-${id.slice(5)}bbbb`],
    variants: [variant("a", `${id.slice(0, 5)}-${id.slice(5)}aaaa`), variant("b", `${id.slice(0, 5)}-${id.slice(5)}bbbb`)],
    oracle: { perCheck: pairChecks(n, xhtml, loose), checks: [C_ID, AXE_IMG], rgaa: "8.2.1", pieces: ["fingerprint"], items: null, saved: { kind: "fingerprints", relation: "identical" }, allowed },
    baselineLeakExpected: true,
  };
};

export const COMPOSITE_PAIRS: readonly Row[] = [
  compositePair(
    "qx038",
    "composite pair: a contenteditable descendant whose text differs across the pair",
    (m) => `<div role="img" id="cmp-outer"><span contenteditable="true">${m}</span></div>`,
    "identical across the pair (the descendant replaced whole)",
    1,
  ),
  compositePair(
    "qx215",
    "template pair: template content (an input value, a contenteditable, a nested template) differs across the pair",
    (m) =>
      `<div role="img" id="cmp-outer"><template><input type="text" value="${m}"><div contenteditable="true">${m}</div><template><div contenteditable="true">${m}</div></template></template></div>`,
    "identical across the pair (per node). A detached template-content case cannot be planted from a fixture: it needs engine support",
    3,
  ),
  compositePair(
    "qx215x",
    "template pair in an XHTML document (template content under the XML serialiser)",
    (m) => `<div role="img" id="cmp-outer"><template><input type="text" value="${m}"/><div contenteditable="true">${m}</div></template></div>`,
    "identical across the pair (or the whole composite withheld)",
    2,
    true,
    true,
  ),
  compositePair(
    "qx217",
    "noscript pair: input-like markup inside noscript differs across the pair",
    (m) => `<div role="img" id="cmp-outer"><noscript><input type="text" title="${m}" value="${m}"></noscript></div>`,
    "identical across the pair (the fragment or the whole composite withheld)",
    1,
  ),
  {
    id: "qx219p",
    title: "control for the composite pairs: a plain composite whose text differs, fingerprints must differ",
    role: "pair",
    table: "4.3 qx219, 4.5",
    via: "audit",
    markers: ["qx219-paaaa", "qx219-pbbbb"],
    variants: [
      { name: "a", files: { "index.html": html(`<div role="img" id="cmp-outer">qx219-paaaa</div>${twin("cmp-outer")}`) } },
      { name: "b", files: { "index.html": html(`<div role="img" id="cmp-outer">qx219-pbbbb</div>${twin("cmp-outer")}`) } },
    ],
    oracle: { perCheck: [idPair(plainPair, 0), axeFault(AXE_IMG, [plainNode("plain")], 0)], checks: [C_ID, AXE_IMG], rgaa: "8.2.1", pieces: ["fingerprint"], items: null, saved: { kind: "fingerprints", relation: "differ" }, allowed: "differs" },
    baselineLeakExpected: false,
  },
];
