/**
 * `custom/10-1-presentation-elements` (RGAA test 10.1.1), as its record in
 * `src/rulesets/rgaa-4.1.2/checks.json` states it. The page is read by the
 * family B provider (`../family-b/`); this module decides from that reading,
 * in the record's order: (1) fault, (2) cannot tell, (3) no fault. Never
 * inapplicable.
 *
 * M3 step B: a sourced result. Elements are element handles (closed shadow
 * hits: CDP backend node ids); notes are declared templates whose slots are
 * numbers, fixed enumerations (branch × region × category, element names,
 * doctype public identifiers) or frame addresses derived by the engine.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { CheckDefinition, CheckResult, SourcedEvidence } from "../../types.ts";
import {
  REGIONS,
  REGION_LABEL,
  TOP,
  cannotTellResult,
  closedAbstentions,
  combinationLabels,
  faultResult,
  familyBDeclared,
  framePlace,
  hitSources,
  nestedUnreadAbstention,
  noFaultResult,
  unparsedAbstentions,
} from "../family-b/evidence.ts";
import type { Abstention } from "../family-b/evidence.ts";
import type { PageReading } from "../family-b/read.ts";
import { totalsKey } from "../family-b/scan.ts";
import type { HitCategory, Region, ScanOutput } from "../family-b/scan.ts";
import { enumValue, locator, nodeOf, note, startTag } from "../sourced.ts";

export const ELEMENTS_CHECK_ID = "custom/10-1-presentation-elements";

export interface ElementLists {
  version: string;
  presentationElements: string[];
  otherObsoleteElements: string[];
  html5Doctype: { name: string; publicId: string; systemIds: string[] };
  earlierDoctypePublicIds: Record<string, string[]>;
}

// RECORD: "a doctype whose public identifier is that of HTML 3.2, HTML 4.0 or
// 4.01 ..., XHTML 1.0 ... or XHTML 1.1": `lists.json` pins the W3C formal public
// identifiers and compares them exactly. A public identifier in another case
// or form (for example "-//W3C//DTD HTML 3.2//EN") is not recognised, so a u
// element under it gives cannot_tell, never a fault.
export const ELEMENT_LISTS = JSON.parse(readFileSync(join(import.meta.dirname, "lists.json"), "utf8")) as ElementLists;

export type DoctypeKind = "html5" | "earlier" | "none" | "other";

/** The record's "HTML 5 doctype" and "earlier doctype", compared exactly. */
export function doctypeKind(doctype: ScanOutput["doctype"], lists: ElementLists = ELEMENT_LISTS): DoctypeKind {
  if (doctype === null) return "none";
  const h = lists.html5Doctype;
  if (doctype.name === h.name && doctype.publicId === h.publicId && h.systemIds.includes(doctype.systemId)) return "html5";
  if (Object.values(lists.earlierDoctypePublicIds).some((ids) => ids.includes(doctype.publicId))) return "earlier";
  return "other";
}

const WHAT =
  "HTML elements named basefont, big, blink, center, font, marquee, s, strike, tt or u, case variants of these names and of multicol, nobr and spacer, " +
  "these names in other namespaces, and HTML multicol, nobr and spacer elements";

const BRANCH: Readonly<Record<HitCategory, string>> = {
  listed: "a listed element",
  u: "a u element",
  "case-variant": "a case variant (an HTML element whose name becomes a listed name, multicol, nobr or spacer when ASCII-lowercased)",
  "other-namespace": "an element with a listed local name in another namespace",
  "obsolete-element": "an HTML multicol, nobr or spacer element (obsolete presentational elements RGAA does not name)",
  // Not 10.1.1 categories.
  fault: "",
  excepted: "",
  "dimension-pair": "",
  "undefined-pair": "",
  namespaced: "",
  obsolete: "",
};

const E_CATEGORIES: readonly HitCategory[] = ["listed", "u", "case-variant", "other-namespace", "obsolete-element"];

/** Why a hit in a region other than the plain document tree abstains. */
function regionBranch(region: Region, category: HitCategory): string {
  switch (region) {
    case "tree-noscript":
      return `${BRANCH[category]} that has a noscript element among its ancestors`;
    case "shadow":
      return `${BRANCH[category]} inside a shadow tree`;
    case "template":
    case "noscript-text":
      return `${REGION_LABEL[region]} holding ${BRANCH[category]}`;
    default:
      return BRANCH[category];
  }
}

const nestedBranch = (region: Region, category: HitCategory): string => `${BRANCH[category]} in the document of a nested browsing context (${REGION_LABEL[region]})`;
const U_NO_DOCTYPE = "a u element while the document has no doctype";
const U_OTHER_DOCTYPE = "a u element while the document has a doctype that is neither the HTML 5 doctype nor an earlier one";
const CLOSED_BRANCH = "a listed element, a case variant, or multicol, nobr or spacer, inside a closed shadow tree";

/** Every branch this check can write: the values of its `branch` enumeration (region × category, fixed lists). */
function branches(): string[] {
  const out = [U_NO_DOCTYPE, U_OTHER_DOCTYPE, CLOSED_BRANCH];
  for (const r of REGIONS) for (const c of E_CATEGORIES) out.push(regionBranch(r, c), nestedBranch(r, c));
  return out;
}

/** This check's templates (declared with the family's shared ones). */
export const TE = {
  fault: "(1) Fault: {0} element in the top-level document.",
  faultU: '(1) Fault: u element in the top-level document, whose doctype is an earlier one (public identifier "{0}").',
  noFaultU:
    "Nothing that gives a fault or a case of (2). {0} u element(s) under the HTML 5 doctype, allowed; their locators are listed in the scope item (cap {1}), as a JSON array.",
} as const;

const EN = { element: "element", publicId: "doctypePublicId" } as const;

/**
 * Fault fingerprint (3.6): a declared label per combination of the faulty
 * elements' names (a fixed list of ten, so 1023 labels), sorted and joined by
 * ",", with no part: `<checkId>:center,font:`.
 */
export const FINGERPRINT_LABELS: readonly string[] = combinationLabels(ELEMENT_LISTS.presentationElements, ELEMENT_LISTS.presentationElements.length);

export const elementsDefinition: CheckDefinition = {
  id: ELEMENTS_CHECK_ID,
  version: "1.1.0",
  defaultOptions: Object.freeze({
    listsVersion: ELEMENT_LISTS.version,
    /** Instances listed per abstention (and locators in a no_fault scope). */
    sampleCap: 20,
    // RECORD: the record says to name each faulty element; past this cap the
    // evidence gives the total instead, to keep the run file bounded on old
    // table layouts. The outcome is unaffected. M3: back to 1000 after the
    // guard's shared reads (2000 named items on a 42k-element page took 9.1 s
    // of the provider's 30 s guard budget, none withheld for time).
    /** Faulty elements named; beyond it the evidence gives the total. */
    faultCap: 1000,
    /** Time allowed to read one document. */
    frameTimeoutMs: 15000,
  }),
  declared: familyBDeclared(
    WHAT,
    branches(),
    TE,
    { [EN.element]: ELEMENT_LISTS.presentationElements, [EN.publicId]: Object.values(ELEMENT_LISTS.earlierDoctypePublicIds).flat() },
    FINGERPRINT_LABELS,
  ),
};

function total(scan: ScanOutput, region: Region, category: HitCategory): number {
  return scan.totals[totalsKey("E", region, category)] ?? 0;
}

export function decideElements(reading: PageReading, options: Readonly<Record<string, unknown>>): CheckResult {
  const sampleCap = positive(options["sampleCap"], 20);
  const top = reading.top;
  const doctype = doctypeKind(top.scan.doctype);

  // (1) Fault: in the top-level document tree, outside shadow trees, with no
  // noscript ancestor: a listed element other than u, or u under an earlier doctype.
  const faultHits = top.scan.hits.filter(
    (h) => h.check === "E" && h.region === "tree" && (h.category === "listed" || (h.category === "u" && doctype === "earlier")),
  );
  const faultTotal = total(top.scan, "tree", "listed") + (doctype === "earlier" ? total(top.scan, "tree", "u") : 0);

  // (2) Cannot tell.
  // RECORD: two clauses of (2) name no place: "an element with a listed local
  // name in another namespace" and "an HTML-namespace multicol, nobr or spacer
  // element". They are applied wherever the check reads (document tree, under
  // noscript, shadow trees, template content, noscript text, nested documents),
  // not only in the top-level document tree.
  const abstentions: Abstention[] = [];
  for (const region of REGIONS) {
    for (const category of E_CATEGORIES) {
      const count = total(top.scan, region, category);
      if (count === 0) continue;
      if (region === "tree") {
        if (category === "listed") continue; // a fault
        if (category === "u") {
          if (doctype === "html5" || doctype === "earlier") continue; // allowed, or a fault
          abstentions.push({ branch: doctype === "none" ? U_NO_DOCTYPE : U_OTHER_DOCTYPE, place: TOP, count, samples: hitSources(top, "E", region, category, sampleCap) });
          continue;
        }
      }
      abstentions.push({ branch: regionBranch(region, category), place: TOP, count, samples: hitSources(top, "E", region, category, sampleCap) });
    }
  }
  // RECORD: the record abstains on noscript text holding a listed element; when
  // the text cannot be parsed (Trusted Types forbid it in some pages), what it
  // holds is unknown, so the check abstains as on a document it cannot read.
  abstentions.push(...unparsedAbstentions(top, TOP));
  for (const n of reading.nested) {
    if (n.read === undefined) {
      abstentions.push(nestedUnreadAbstention(n));
      continue;
    }
    const place = framePlace(n);
    for (const region of REGIONS) {
      for (const category of E_CATEGORIES) {
        const count = total(n.read.scan, region, category);
        if (count === 0) continue;
        abstentions.push({ branch: nestedBranch(region, category), place, count, samples: hitSources(n.read, "E", region, category, sampleCap) });
      }
    }
    abstentions.push(...unparsedAbstentions(n.read, place));
  }
  abstentions.push(...closedAbstentions(reading, "E", CLOSED_BRANCH, sampleCap));

  if (faultHits.length > 0) {
    const faults: SourcedEvidence[] = [];
    for (const h of faultHits) {
      const handle = top.nodes[h.ref];
      if (handle === null || handle === undefined) continue;
      const src = nodeOf(top.frame, handle);
      const n = h.category === "u" ? note(TE.faultU, enumValue(EN.publicId, top.scan.doctype?.publicId ?? "")) : note(TE.fault, enumValue(EN.element, h.detail));
      faults.push({ kind: "dom_node", snippet: startTag(src), locator: locator(src), note: n });
    }
    const label = [...new Set(faultHits.map((h) => h.detail))].sort().join(",");
    return faultResult(faults, faultTotal, abstentions, { label, parts: [] });
  }
  if (abstentions.length > 0) return cannotTellResult(reading, WHAT, abstentions);

  // (3) No fault, the document having been examined.
  const uAllowed = hitSources(top, "E", "tree", "u", sampleCap);
  return noFaultResult(reading, WHAT, uAllowed, uAllowed.length > 0 ? note(TE.noFaultU, total(top.scan, "tree", "u"), sampleCap) : undefined);
}

function positive(v: unknown, fallback: number): number {
  return typeof v === "number" && Number.isFinite(v) && v > 0 ? Math.floor(v) : fallback;
}
