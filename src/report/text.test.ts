import { describe, expect, it } from "vitest";
import { NeedsReviewReasonSchema, NotTestedReasonSchema, StatusSchema } from "../schema/common.ts";
import { SAMPLE_UNVERIFIABLE, StatementsSchema, WHAT_THIS_IS_NOT } from "../schema/statements.ts";
import { loadOfficialData } from "../rulesets/rgaa-4.1.2/official-data.ts";
import {
  FIXED_TEXT,
  GRID_HEADER,
  LANGS,
  REASON_LABELS,
  SAMPLE_UNVERIFIABLE_TEXT,
  SHARED_ELEMENTS_CELL,
  STATUS_LABELS,
  STATUS_LETTERS,
  WHAT_THIS_IS_NOT_TEXT,
  catalogueTitleText,
  type Pair,
} from "./text.ts";

/** Privacy design 3.2 rule 2. */
const FORMULA_FIRST = ["=", "+", "-", "@", "\t", "\r"];
const startsWithFormula = (s: string) => FORMULA_FIRST.some((c) => s.startsWith(c));

const TARGET_NOT_EXAMINED_REASONS =
  StatementsSchema.shape.notCovered.shape.targetsNotExamined.element.shape.reason.options;

const allPairs: [string, Pair][] = [
  ["whatThisIsNot", WHAT_THIS_IS_NOT_TEXT],
  ...SAMPLE_UNVERIFIABLE_TEXT.map((p, i) => [`sampleUnverifiable[${i}]`, p] as [string, Pair]),
  ...Object.entries(FIXED_TEXT),
  ...Object.entries(STATUS_LABELS).map(([k, p]) => [`status:${k}`, p] as [string, Pair]),
  ...Object.entries(REASON_LABELS).map(([k, p]) => [`reason:${k}`, p] as [string, Pair]),
];

describe("fixed text pairs", () => {
  it.each(allPairs)("%s has a non-empty en and fr string, and they differ", (_key, pair) => {
    expect(Object.keys(pair).sort()).toEqual([...LANGS].sort());
    for (const lang of LANGS) expect(pair[lang].trim().length).toBeGreaterThan(0);
    expect(pair.fr).not.toBe(pair.en);
  });

  it("keeps the English statement sentences from statements.ts", () => {
    expect(WHAT_THIS_IS_NOT_TEXT.en).toBe(WHAT_THIS_IS_NOT);
    expect(SAMPLE_UNVERIFIABLE_TEXT.map((p) => p.en)).toEqual([...SAMPLE_UNVERIFIABLE]);
  });

  it("has a status word and a grid letter for every status in the schema", () => {
    expect(Object.keys(STATUS_LABELS).sort()).toEqual([...StatusSchema.options].sort());
    expect(STATUS_LETTERS).toEqual({
      passed: "C",
      failed: "NC",
      not_applicable: "NA",
      needs_review: "NT",
      not_tested: "NT",
    });
  });

  it("uses the spec 12 header cells in both languages", () => {
    expect(GRID_HEADER).toEqual({ criteria: "Critères", sharedElements: "Éléments transverses" });
    expect(SHARED_ELEMENTS_CELL).toBe("NT");
  });
});

describe("reason labels", () => {
  const codes = [
    ...NeedsReviewReasonSchema.options,
    ...NotTestedReasonSchema.options,
    ...TARGET_NOT_EXAMINED_REASONS,
  ];

  it.each(codes)("%s has a label in both languages", (code) => {
    const pair: Pair | undefined = (REASON_LABELS as Record<string, Pair>)[code];
    expect(pair).toBeDefined();
    for (const lang of LANGS) expect(pair![lang].trim().length).toBeGreaterThan(0);
  });

  it("has no label for a code outside the schema enums", () => {
    expect(Object.keys(REASON_LABELS).sort()).toEqual([...new Set(codes)].sort());
  });
});

describe("formula rule on fixed strings (privacy design 3.2)", () => {
  const strings: [string, string][] = [
    ...allPairs.flatMap(([k, p]) => LANGS.map((l) => [`${k}.${l}`, p[l]] as [string, string])),
    ...Object.entries(GRID_HEADER),
    ...Object.entries(STATUS_LETTERS),
    ["sharedElementsCell", SHARED_ELEMENTS_CELL],
  ];
  it.each(strings)("%s does not start with a formula character", (_key, s) => {
    expect(startsWithFormula(s)).toBe(false);
  });
});

describe("G5 (a) catalogue title transform", () => {
  const data = loadOfficialData();
  const titles = [...data.criteria.values()].map((c) => [c.id, c.title] as const);

  it("covers all 106 catalogue titles", () => {
    expect(titles).toHaveLength(106);
  });

  it.each(titles)("%s: no link syntax remains and no formula first character", (_id, title) => {
    const out = catalogueTitleText(title);
    expect(out).not.toContain("](");
    expect(out).not.toMatch(/\[[^\]]*\]/);
    expect(startsWithFormula(out)).toBe(false);
  });

  it.each(titles)("%s: equals the title with each link replaced by its text", (_id, title) => {
    // Independent of the implementation: split on the link syntax by hand.
    let expected = "";
    let rest = title;
    for (;;) {
      const open = rest.indexOf("[");
      if (open < 0) break;
      const close = rest.indexOf("](#", open);
      const end = rest.indexOf(")", close);
      expect(close).toBeGreaterThan(open);
      expect(end).toBeGreaterThan(close);
      expected += rest.slice(0, open) + rest.slice(open + 1, close);
      rest = rest.slice(end + 1);
    }
    expected += rest;
    expect(catalogueTitleText(title)).toBe(expected);
  });

  it("matches titles written by hand from criteres.json", () => {
    const byId = new Map(titles);
    // Each title ends with a no-break space (U+00A0) before "?", as published.
    const handWritten: Record<string, string> = {
      "1.1": "Chaque image porteuse d’information a-t-elle une alternative textuelle\u00a0?",
      "1.8": "Chaque image texte porteuse d’information, en l’absence d’un mécanisme de remplacement, doit si possible être remplacée par du texte stylé. Cette règle est-elle respectée (hors cas particuliers)\u00a0?",
      "8.3": "Dans chaque page web, la langue par défaut est-elle présente\u00a0?",
      "11.13":
        "La finalité d’un champ de saisie peut-elle être déduite pour faciliter le remplissage automatique des champs avec les données de l’utilisateur\u00a0?",
    };
    for (const [id, expected] of Object.entries(handWritten)) {
      expect(catalogueTitleText(byId.get(id)!)).toBe(expected);
    }
    // A title without links is unchanged.
    expect(catalogueTitleText(byId.get("11.13")!)).toBe(byId.get("11.13"));
  });

  it("changes nothing but anchor links", () => {
    expect(catalogueTitleText("a [b](#c) (d) [e] f")).toBe("a b (d) [e] f");
    expect(catalogueTitleText("[x](https://example.org)")).toBe("[x](https://example.org)");
  });
});
