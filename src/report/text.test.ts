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

  it("preserves the reviewed limits of the report in both languages", () => {
    expect(WHAT_THIS_IS_NOT_TEXT).toEqual({
      en: "This report is not a compliance declaration and cannot be used as one. A conformance statement requires a complete audit by a competent person, inside the organisation or outside it.",
      fr: "Ce rapport n’est pas une déclaration de conformité et ne peut pas en tenir lieu. Une déclaration de conformité exige un audit complet, réalisé par une personne compétente, interne ou externe à l’organisation.",
    });
    expect(FIXED_TEXT.testsDecidedNote).toEqual({
      en: "A count of the distinct tests that got passed, failed or not applicable on at least one examined target. It is never a share of a total.",
      fr: "Nombre de tests distincts ayant obtenu réussi, échoué ou non applicable sur au moins une cible examinée. Ce n’est jamais une part d’un total.",
    });
    expect(FIXED_TEXT.legendLetters).toEqual({
      en: "C, NC, NA and NT are local automated results, not audit conclusions.",
      fr: "C, NC, NA et NT sont des résultats automatisés locaux, pas des conclusions d’audit.",
    });
    expect(FIXED_TEXT.legendNt).toEqual({
      en: "NT covers both needs review and not tested, which the JSON and HTML reports keep apart.",
      fr: "NT regroupe « à vérifier » et « non testé », que les rapports JSON et HTML distinguent.",
    });
    expect(FIXED_TEXT.legendSharedElements).toEqual({
      en: "“Éléments transverses” is always NT, because the tool does not assess shared elements separately.",
      fr: "« Éléments transverses » vaut toujours NT, car l’outil n’évalue pas les éléments transverses séparément.",
    });
    expect(FIXED_TEXT.legendWhereDetails).toEqual({
      en: "Reasons, completeness and evidence are in the HTML report and the JSON run file.",
      fr: "Les raisons, la complétude et les preuves figurent dans le rapport HTML et le fichier JSON de l’exécution.",
    });
  });

  it("states all four limits of sample verification in order", () => {
    expect(SAMPLE_UNVERIFIABLE_TEXT).toEqual([
      {
        en: "Whether the declared services and processes are all the site has.",
        fr: "Si les services et processus déclarés sont bien tous ceux du site.",
      },
      {
        en: "Whether pages marked distinct_template represent the site's variety.",
        fr: "Si les pages marquées distinct_template représentent la diversité du site.",
      },
      {
        en: "Whether pages marked random were chosen at random.",
        fr: "Si les pages marquées random ont été choisies au hasard.",
      },
      { en: "Anything about the listed documents.", fr: "Tout ce qui concerne les documents listés." },
    ]);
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

  it.each([
    ["judgment_required", "The test needs human judgment.", "Le test demande un jugement humain."],
    [
      "not_enabled",
      "The tool's checks for this test are not enabled to decide it.",
      "Les vérifications de l’outil pour ce test ne sont pas activées pour le trancher.",
    ],
    [
      "assistive_tech_required",
      "Needs testing with a screen reader or other assistive technology.",
      "Demande un test avec un lecteur d’écran ou une autre technologie d’assistance.",
    ],
    [
      "scope_unreadable",
      "Part of the page could not be read, such as a frame.",
      "Une partie de la page n’a pas pu être lue, par exemple un cadre.",
    ],
    ["check_error", "A check ended with an error.", "Une vérification s’est terminée en erreur."],
    ["target_not_established", "The target could not be established.", "La cible n’a pas pu être établie."],
    [
      "expect_already_met",
      "The expected state was already met before the steps ran.",
      "L’état attendu était déjà atteint avant l’exécution des étapes.",
    ],
  ] as const)("keeps the reviewed pair for %s", (code, en, fr) => {
    expect(REASON_LABELS[code]).toEqual({ en, fr });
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
