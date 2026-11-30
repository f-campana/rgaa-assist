/**
 * `custom/10-1-presentation-attributes` (RGAA test 10.1.2), as its record in
 * `src/rulesets/rgaa-4.1.2/checks.json` states it. The page is read by the
 * family B provider (`../family-b/`); this module decides from that reading,
 * in the record's order: (1) fault, (2) cannot tell, (3) no fault. Never
 * inapplicable.
 *
 * Q49: a defined pair on an `iframe` element is a fault whoever inserted the
 * element (frameborder on a third-party badge). The document inside the
 * frame is a nested browsing context, where (2) applies.
 *
 * M3 step B: a sourced result. Elements are element handles (closed shadow
 * hits: CDP backend node ids); notes are declared templates whose slots are
 * numbers, fixed enumerations (branch × region × category, attribute and
 * element names of the defined pairs, region labels) or frame addresses
 * derived by the engine.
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

export const ATTRIBUTES_CHECK_ID = "custom/10-1-presentation-attributes";

export interface AttributeLists {
  version: string;
  presentationAttributes: string[];
  exceptedPairs: Record<string, string[]>;
  dimensionPairs: Record<string, string[]>;
  obsoleteAttributes: Record<string, string[] | null>;
  definedPairs: Record<string, string[]>;
}

// RECORD: the record defines a "defined pair" by reference to HTML 4.01 and the
// HTML standard and gives examples. `lists.json` pins the full table: every
// example, completed from those two texts as the builder knew them, with no
// source downloaded to confirm the additions (align on embed,
// background on thead, tbody and tfoot, align, hspace, vspace and width on
// applet, which Chromium treats as unknown anyway). A pair missing from the
// table gives cannot_tell, never a fault. "Case variant": a name that "becomes
// one" when ASCII-lowercased is read as becoming a listed attribute or one of
// the obsolete attributes of (2), as the parallel wording of 10.1.1 says.
export const ATTRIBUTE_LISTS = JSON.parse(readFileSync(join(import.meta.dirname, "lists.json"), "utf8")) as AttributeLists;

const WHAT =
  "the attributes align, alink, background, bgcolor, border, cellpadding, cellspacing, char, charoff, clear, color, compact, frameborder, hspace, link, " +
  "marginheight, marginwidth, text, valign, vlink, vspace, size, width and height, their case variants and namespaced forms, and the obsolete attributes " +
  "bordercolor, face, frame on table, rules, nowrap, noshade, scrolling, leftmargin, rightmargin, topmargin and bottommargin";

const BRANCH: Readonly<Record<HitCategory, string>> = {
  fault: "a defined pair outside the exceptions",
  excepted: "a listed attribute on an excepted element (size on select; width or height on img, object, embed, canvas or svg)",
  "dimension-pair": "width or height on iframe, video, input or source",
  "undefined-pair": "a listed attribute on an HTML element that defines no such attribute (a custom element, an unknown element, or a standard element without it)",
  "other-namespace": "a listed attribute on an element in another namespace (SVG, MathML), other than width and height on the svg element itself",
  namespaced: "an attribute in a namespace whose local name is a listed attribute",
  "case-variant": "a case variant (an attribute in no namespace whose name becomes a listed or obsolete attribute when ASCII-lowercased)",
  obsolete: "an HTML element carrying an obsolete presentational attribute that the HTML standard lists and RGAA does not name",
  // Not 10.1.2 categories.
  listed: "",
  u: "",
  "obsolete-element": "",
};

const A_CATEGORIES: readonly HitCategory[] = ["fault", "excepted", "dimension-pair", "undefined-pair", "other-namespace", "namespaced", "case-variant", "obsolete"];

/**
 * Whether a hit abstains, by region, in the top-level document.
 *
 * - Document tree (with or without a noscript ancestor: (1) excludes only
 *   shadow trees): every category but `fault` (decided by step 1) and
 *   `excepted` (allowed).
 * - Shadow tree: "a listed attribute on an element inside a shadow tree",
 *   with no exception, so `excepted` too.
 * - Template content and noscript text: "an element with a listed attribute
 *   that would be a fault or an abstention by these rules", so not `excepted`.
 */
function abstainsInTop(region: Region, category: HitCategory): boolean {
  switch (region) {
    case "tree":
    case "tree-noscript":
      return category !== "fault" && category !== "excepted";
    case "shadow":
      // RECORD: "a listed attribute on an element inside a shadow tree" names no
      // exception, unlike the template clause ("that would be a fault or an
      // abstention"), so an excepted pair (width on img) inside a shadow tree
      // abstains. Implemented as written.
      return true;
    case "template":
    case "noscript-text":
      return category !== "excepted";
  }
}

function regionBranch(region: Region, category: HitCategory): string {
  switch (region) {
    case "tree":
      return BRANCH[category];
    case "tree-noscript":
      return `${BRANCH[category]}, under a noscript element`;
    case "shadow":
      return `${BRANCH[category]}, inside a shadow tree`;
    case "template":
    case "noscript-text":
      return `${REGION_LABEL[region]} holding ${BRANCH[category]}`;
  }
}

const nestedBranch = (region: Region, category: HitCategory): string => `${BRANCH[category]}, in the document of a nested browsing context (${REGION_LABEL[region]})`;
const CLOSED_BRANCH = "a listed attribute (or a case variant, namespaced form or obsolete attribute) on an element inside a closed shadow tree";

/** Every branch this check can write: the values of its `branch` enumeration (region × category, fixed lists). */
function branches(): string[] {
  const out = [CLOSED_BRANCH];
  for (const r of REGIONS) for (const c of A_CATEGORIES) out.push(regionBranch(r, c), nestedBranch(r, c));
  return out;
}

/** This check's templates (declared with the family's shared ones). */
export const TA = {
  fault: "(1) Fault: {0} on {1}, in {2} of the top-level document.",
  noFaultExcepted:
    "Nothing that gives a fault or a case of (2). {0} listed attribute(s) on excepted elements, allowed; the elements' locators are listed in the scope item (cap {1}), as a JSON array.",
} as const;

const EN = { attribute: "attribute", element: "element", region: "region" } as const;

/** Fingerprint label when more than `FINGERPRINT_MAX` distinct attributes fault. */
export const FINGERPRINT_MANY = "4 or more attributes";
const FINGERPRINT_MAX = 3;

/**
 * Fault fingerprint (3.6): the element × attribute combinations explode (139
 * defined pairs), so the label is coarser: the distinct faulty attribute
 * names, sorted and joined by ",", for up to three of them (2324 labels from
 * the fixed list of 24), and `FINGERPRINT_MANY` beyond. No part:
 * `<checkId>:bgcolor,width:`.
 */
export const FINGERPRINT_LABELS: readonly string[] = [...combinationLabels(ATTRIBUTE_LISTS.presentationAttributes, FINGERPRINT_MAX), FINGERPRINT_MANY];

export const attributesDefinition: CheckDefinition = {
  id: ATTRIBUTES_CHECK_ID,
  version: "1.1.0",
  defaultOptions: Object.freeze({
    listsVersion: ATTRIBUTE_LISTS.version,
    /** Instances listed per abstention (and locators in a no_fault scope). */
    sampleCap: 20,
    // RECORD: the record says to name each faulty element and attribute; past this cap the
    // evidence gives the total instead, to keep the run file bounded on old
    // table layouts. The outcome is unaffected. M3: back to 1000 after the
    // guard's shared reads (2000 named items on a 42k-element page took 9.1 s
    // of the provider's 30 s guard budget, none withheld for time).
    /** Faulty attributes named; beyond it the evidence gives the total. */
    faultCap: 1000,
    /** Time allowed to read one document. */
    frameTimeoutMs: 15000,
  }),
  declared: familyBDeclared(
    WHAT,
    branches(),
    TA,
    {
      [EN.attribute]: Object.keys(ATTRIBUTE_LISTS.definedPairs),
      [EN.element]: [...new Set(Object.values(ATTRIBUTE_LISTS.definedPairs).flat())],
      [EN.region]: Object.values(REGION_LABEL),
    },
    FINGERPRINT_LABELS,
  ),
};

function total(scan: ScanOutput, region: Region, category: HitCategory): number {
  return scan.totals[totalsKey("A", region, category)] ?? 0;
}

export function decideAttributes(reading: PageReading, options: Readonly<Record<string, unknown>>): CheckResult {
  const sampleCap = positive(options["sampleCap"], 20);
  const top = reading.top;

  // (1) Fault: in the top-level document tree, outside any shadow tree, on any
  // element, hidden or not, a defined pair outside the exceptions and the abstained pairs.
  const faultHits = top.scan.hits.filter((h) => h.check === "A" && h.category === "fault" && (h.region === "tree" || h.region === "tree-noscript"));
  const faultTotal = total(top.scan, "tree", "fault") + total(top.scan, "tree-noscript", "fault");

  // (2) Cannot tell.
  // RECORD: the clauses of (2) that name no place (case variant, undefined pair,
  // dimension pair, other namespace, namespaced, obsolete attribute) are applied
  // wherever the check reads: the document tree, shadow trees, template content,
  // noscript text and nested documents. Each of those places already abstains on
  // a listed attribute by its own clause, so this widens the abstention only to
  // case variants and obsolete attributes found there.
  const abstentions: Abstention[] = [];
  for (const region of REGIONS) {
    for (const category of A_CATEGORIES) {
      const count = total(top.scan, region, category);
      if (count === 0 || !abstainsInTop(region, category)) continue;
      abstentions.push({ branch: regionBranch(region, category), place: TOP, count, samples: hitSources(top, "A", region, category, sampleCap) });
    }
  }
  // RECORD: see the same point in custom/10-1-presentation-elements.
  abstentions.push(...unparsedAbstentions(top, TOP));
  for (const n of reading.nested) {
    if (n.read === undefined) {
      abstentions.push(nestedUnreadAbstention(n));
      continue;
    }
    // RECORD: "a listed attribute in the document of a nested browsing context"
    // names no exception, so an excepted pair (width on img) in a framed
    // document abstains too. Implemented as written.
    const place = framePlace(n);
    for (const region of REGIONS) {
      for (const category of A_CATEGORIES) {
        const count = total(n.read.scan, region, category);
        if (count === 0) continue;
        abstentions.push({ branch: nestedBranch(region, category), place, count, samples: hitSources(n.read, "A", region, category, sampleCap) });
      }
    }
    abstentions.push(...unparsedAbstentions(n.read, place));
  }
  abstentions.push(...closedAbstentions(reading, "A", CLOSED_BRANCH, sampleCap));

  if (faultHits.length > 0) {
    const faults: SourcedEvidence[] = [];
    for (const h of faultHits) {
      const handle = top.nodes[h.ref];
      if (handle === null || handle === undefined) continue;
      const src = nodeOf(top.frame, handle);
      const [element = "", attribute = ""] = h.detail.split("@");
      faults.push({
        kind: "dom_node",
        snippet: startTag(src),
        locator: locator(src),
        note: note(TA.fault, enumValue(EN.attribute, attribute), enumValue(EN.element, element), enumValue(EN.region, REGION_LABEL[h.region])),
      });
    }
    const attributes = [...new Set(faultHits.map((h) => h.detail.split("@")[1] ?? ""))].sort();
    const label = attributes.length > FINGERPRINT_MAX ? FINGERPRINT_MANY : attributes.join(",");
    return faultResult(faults, faultTotal, abstentions, { label, parts: [] });
  }
  if (abstentions.length > 0) return cannotTellResult(reading, WHAT, abstentions);

  // (3) No fault, the document having been examined.
  const excepted = [...hitSources(top, "A", "tree", "excepted", sampleCap), ...hitSources(top, "A", "tree-noscript", "excepted", sampleCap)].slice(0, sampleCap);
  const exceptedTotal = total(top.scan, "tree", "excepted") + total(top.scan, "tree-noscript", "excepted");
  return noFaultResult(reading, WHAT, excepted, excepted.length > 0 ? note(TA.noFaultExcepted, exceptedTotal, sampleCap) : undefined);
}

function positive(v: unknown, fallback: number): number {
  return typeof v === "number" && Number.isFinite(v) && v > 0 ? Math.floor(v) : fallback;
}
