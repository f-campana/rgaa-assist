/**
 * `grid.csv` content (report structure section 2; privacy design 3.2 and 5.4,
 * rows R8, R19 (CSV part) and R20).
 *
 * Fixtures are built by the shared reducer from a stated sample, targets and
 * findings, as in `consistency.test.ts`, and each one is checked to pass
 * `checkRun` (schema, catalogue match, C1 to C8) before it is rendered. The
 * output is parsed by a small RFC 4180 parser written here, which also
 * refuses any unquoted cell, and compared with cells stated from the fixture
 * and the design.
 */
import { describe, expect, it } from "vitest";
import { reportRun, toBytes } from "../../tests/fixtures/report-run.ts";
import { reduce } from "../rulesets/shared/reduce.ts";
import { SampleFileSchema, type RunFile } from "../schema/index.ts";
import { readCatalogue, type Catalogue } from "./catalogue.ts";
import { defaultReportLanguage, renderGridCsv } from "./grid-csv.ts";
import { checkRun } from "./input.ts";
import {
  FIXED_TEXT,
  LANGS,
  REASON_LABELS,
  SAMPLE_UNVERIFIABLE_TEXT,
  WHAT_THIS_IS_NOT_TEXT,
  catalogueTitleText,
  type Lang,
} from "./text.ts";

type Run = Record<string, any>;
type Status = "passed" | "failed" | "not_applicable" | "needs_review" | "not_tested";

// ---------------------------------------------------------------------------
// An independent RFC 4180 parser: every field must be quoted, every row ends in CRLF.
// ---------------------------------------------------------------------------

function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let i = 0;
  while (i < text.length) {
    const row: string[] = [];
    for (;;) {
      if (text[i] !== '"') throw new Error(`unquoted field at ${i}`);
      i++;
      let v = "";
      for (;;) {
        if (i >= text.length) throw new Error("unterminated quoted field");
        const ch = text[i];
        if (ch === '"') {
          if (text[i + 1] === '"') {
            v += '"';
            i += 2;
            continue;
          }
          i++;
          break;
        }
        v += ch;
        i++;
      }
      row.push(v);
      if (text[i] === ",") {
        i++;
        continue;
      }
      if (text[i] === "\r" && text[i + 1] === "\n") {
        i += 2;
        break;
      }
      throw new Error(`expected a comma or CRLF at ${i}`);
    }
    rows.push(row);
  }
  return rows;
}

function parseGrid(csv: string): string[][] {
  expect(csv.startsWith("﻿")).toBe(true);
  return parseCsv(csv.slice(1));
}

// ---------------------------------------------------------------------------
// Fixtures
// ---------------------------------------------------------------------------

const catalogueResult = readCatalogue();
if (!catalogueResult.ok) throw new Error("catalogue unreadable");
const CATALOGUE: Catalogue = catalogueResult.catalogue;

/** Page ids at the edges of the local-id pattern: one digit, every allowed punctuation, one letter. */
const PAGE_IDS = ["0", "Za.b_c-", "p"] as const;
/** Target ids at the edges of the target-id pattern, in declared order. */
const TARGET_IDS = ["0/initial", "0/9-._", "Za.b_c-/initial", "p/initial"] as const;

function sample(reportLanguage?: Lang): Run {
  return {
    project: { name: "Site", ruleset: "rgaa-4.1.2", ...(reportLanguage ? { reportLanguage } : {}) },
    pages: [
      {
        id: "0",
        url: "https://example.com/",
        kinds: ["home"],
        states: [{ id: "9-._", steps: [{ click: "role=button[name='Menu']" }], expect: { visible: "role=navigation" } }],
      },
      { id: "Za.b_c-", url: "https://example.com/a", kinds: ["contact"] },
      { id: "p", url: "https://example.com/p", kinds: ["random"] },
    ],
  };
}

const obsId = (targetId: string) => `obs-${targetId.replace("/", "-")}`;

function target(targetId: string): Run {
  const isState = !targetId.endsWith("/initial");
  return {
    targetId,
    requestedUrl: "https://example.com/",
    effectiveUrl: "https://example.com/",
    viewport: { requested: { width: 1280, height: 800 }, applied: { width: 1280, height: 800 } },
    sessionLoaded: false,
    prerequisitesMet: isState ? ["state"] : [],
    steps: isState ? [{ action: "click", ok: true }] : [],
    expect: isState ? { declared: true, metBeforeSteps: false, met: true } : { declared: false, metBeforeSteps: null, met: null },
    established: true,
  };
}

function observation(targetId: string): Run {
  return {
    id: obsId(targetId),
    checkId: "axe/object-alt",
    checkVersion: "4.14.0",
    options: {},
    targetId,
    outcome: "no_fault",
    evidence: [{ id: "ev-1", kind: "scope_examined", note: "examined" }],
    fingerprint: "fp-1",
  };
}

const REASON_OF: Partial<Record<Status, string>> = { needs_review: "not_enabled", not_tested: "check_error" };

function finding(test: string, targetId: string, status: Status): Run {
  return {
    ruleset: "rgaa-4.1.2",
    test,
    targetId,
    status,
    ...(REASON_OF[status] ? { reason: REASON_OF[status] } : {}),
    complete: true,
    notRun: [],
    requirementFacts: {},
    observations: [obsId(targetId)],
  };
}

const C11 = CATALOGUE.criteria[0]!;
const C12 = CATALOGUE.criteria[1]!;

/**
 * Per (criterion, page): 1.1 passed on "0", failed on "Za.b_c-", not
 * applicable on "p"; 1.2 needs review on "0", not tested on "Za.b_c-", and
 * passed on "p" before its chain there is removed (no level-3 entry, G4).
 */
const STATUS: Record<string, Record<string, Status>> = {
  "1.1": { "0": "passed", "Za.b_c-": "failed", p: "not_applicable" },
  "1.2": { "0": "needs_review", "Za.b_c-": "not_tested", p: "passed" },
};

interface Statements {
  pagesExamined: string[];
  testsDecided: number;
  testsForReview: { test: string; targetId: string; reason: string }[];
  testsNotTested: { test: string; targetId: string; reason: string }[];
  targetsNotExamined: { targetId: string; reason: string }[];
}

function build(st: Statements, reportLanguage?: Lang): Run {
  const s = SampleFileSchema.parse(sample(reportLanguage));
  const criteria = [C11, C12].map((c) => ({ id: c.id, tests: [...c.tests] }));
  const targets = TARGET_IDS.map(target);
  const findings = criteria.flatMap((c) =>
    c.tests.flatMap((t) => TARGET_IDS.map((d) => finding(t, d, STATUS[c.id]![d.split("/")[0]!]!))),
  );
  const reduced = reduce({ ruleset: "rgaa-4.1.2", criteria, sample: s, targets, findings } as any);
  if (!reduced.ok) throw new Error(`fixture reduction failed: ${JSON.stringify(reduced.errors)}`);
  const r: Run = reduced.reduced;

  // G4: remove criterion 1.2's whole chain on page "p".
  const onP = (id: string) => id === "p/initial";
  const keptFindings = findings.filter((f) => !(C12.tests.includes(f.test) && onP(f.targetId)));
  r.criterionOnTarget = r.criterionOnTarget.filter((e: Run) => !(e.criterion === "1.2" && onP(e.targetId)));
  r.criterionOnPage = r.criterionOnPage.filter((e: Run) => !(e.criterion === "1.2" && e.pageId === "p"));
  r.criterionOnPageInProcess = r.criterionOnPageInProcess.filter((e: Run) => !(e.criterion === "1.2" && e.pageId === "p"));

  const base = reportRun();
  base.statements.covered.pagesExamined = st.pagesExamined;
  base.statements.covered.targetsExamined = [...TARGET_IDS];
  base.statements.covered.testsDecided = st.testsDecided;
  base.statements.notCovered.testsForReview = st.testsForReview;
  base.statements.notCovered.testsNotTested = st.testsNotTested;
  base.statements.notCovered.targetsNotExamined = st.targetsNotExamined;
  return {
    ...base,
    sample: s,
    sampleWarnings: [],
    targets,
    observations: TARGET_IDS.map(observation),
    findings: keptFindings,
    reduced: [r],
  };
}

/** The run as the reporter gets it: passes checkRun (schema, catalogue, C1 to C8). */
function accepted(run: Run): { run: RunFile; catalogue: Catalogue } {
  const result = checkRun(toBytes(run));
  expect(result.ok, result.ok ? "" : JSON.stringify(result)).toBe(true);
  if (!result.ok) throw new Error("fixture refused");
  return { run: result.run, catalogue: result.catalogue };
}

const T = { r1: C12.tests[0]!, r2: C11.tests[0]!, r3: C12.tests[1]!, n1: C11.tests[1]!, n2: C12.tests[2]! };

/** Several entries in each list, in an order that is not sorted, and pages examined at the formula edges. */
const SEVERAL: Statements = {
  pagesExamined: ["=SUM(1+1)", "+33 1", "-x", "@home", "\tTab", "\rCR", "0", "Za.b_c-", 'Say "hi"\nnext line'],
  testsDecided: 7,
  testsForReview: [
    { test: T.r1, targetId: "Za.b_c-/initial", reason: "judgment_required" },
    { test: T.r2, targetId: "0/9-._", reason: "not_enabled" },
    { test: T.r3, targetId: "0/initial", reason: "assistive_tech_required" },
  ],
  testsNotTested: [
    { test: T.n1, targetId: "p/initial", reason: "scope_unreadable" },
    { test: T.n2, targetId: "0/initial", reason: "check_error" },
  ],
  targetsNotExamined: [
    { targetId: "p/initial", reason: "target_not_established" },
    { targetId: "0/9-._", reason: "expect_already_met" },
  ],
};

const ONE: Statements = {
  pagesExamined: ["0"],
  testsDecided: 1,
  testsForReview: [{ test: T.r1, targetId: "0/initial", reason: "cannot_tell" }],
  testsNotTested: [{ test: T.n1, targetId: "Za.b_c-/initial", reason: "missing_observation" }],
  targetsNotExamined: [{ targetId: "p/initial", reason: "target_not_established" }],
};

const NONE: Statements = {
  pagesExamined: ["0", "Za.b_c-", "p"],
  testsDecided: 0,
  testsForReview: [],
  testsNotTested: [],
  targetsNotExamined: [],
};

// ---------------------------------------------------------------------------
// Expected cells, stated from the fixture and the design
// ---------------------------------------------------------------------------

/** The page-examined cells of SEVERAL after the formula rule: exactly one leading `'` on formula starts. */
const SEVERAL_PAGES_EXPECTED = [
  "'=SUM(1+1)",
  "'+33 1",
  "'-x",
  "'@home",
  "'\tTab",
  "'\rCR",
  "0",
  "Za.b_c-",
  'Say "hi"\nnext line',
];

function statementRows(lang: Lang, st: Statements, pageCells: readonly string[]): string[][] {
  const t = (k: keyof typeof FIXED_TEXT) => FIXED_TEXT[k][lang];
  const label = (r: string) => (REASON_LABELS as Record<string, Record<Lang, string>>)[r]![lang];
  const none = t("none");
  return [
    [t("coveredHeading")],
    [t("rulesetId"), "rgaa-4.1.2"],
    [t("rulesetVersion"), "4.1.2"],
    ...pageCells.map((p) => [t("pageExamined"), p]),
    ...TARGET_IDS.map((id) => [t("targetExamined"), id]),
    [t("testsDecided"), String(st.testsDecided), t("testsDecidedNote")],
    [t("notCoveredHeading")],
    ...(st.testsForReview.length === 0
      ? [[t("testForReview"), none]]
      : st.testsForReview.map((e) => [t("testForReview"), e.test, e.targetId, e.reason, label(e.reason)])),
    ...(st.testsNotTested.length === 0
      ? [[t("testNotTested"), none]]
      : st.testsNotTested.map((e) => [t("testNotTested"), e.test, e.targetId, e.reason, label(e.reason)])),
    ...(st.targetsNotExamined.length === 0
      ? [[t("targetNotExamined"), none]]
      : st.targetsNotExamined.map((e) => [t("targetNotExamined"), e.targetId, e.reason, label(e.reason)])),
    ...SAMPLE_UNVERIFIABLE_TEXT.map((s) => [t("sampleUnverifiableHeading"), s[lang]]),
    [t("whatThisIsNotHeading"), WHAT_THIS_IS_NOT_TEXT[lang]],
    [t("legendHeading"), t("legendLetters")],
    [t("legendHeading"), t("legendNt")],
    [t("legendHeading"), t("legendSharedElements")],
    [t("legendHeading"), t("legendWhereDetails")],
  ];
}

const HEADER = ["Critères", "Éléments transverses", ...PAGE_IDS];

/** Grid rows: 1.1 C / NC / NA; 1.2 NT (needs review) / NT (not tested) / NT (no entry); the rest NT. */
function gridRows(): string[][] {
  return CATALOGUE.criteria.map((c) => {
    const first = `${c.id} ${catalogueTitleText(c.title)}`;
    if (c.id === "1.1") return [first, "NT", "C", "NC", "NA"];
    return [first, "NT", "NT", "NT", "NT"];
  });
}

function render(st: Statements, lang: Lang): string[][] {
  const { run, catalogue } = accepted(build(st));
  return parseGrid(renderGridCsv(run, catalogue, lang));
}

const FORMULA_START = /^[=+\-@\t\r]/;

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe("grid.csv fixtures", () => {
  it("are accepted by checkRun and hold the level-3 statuses the grid tests rely on", () => {
    for (const st of [SEVERAL, ONE, NONE]) {
      const { run } = accepted(build(st));
      const l3 = run.reduced[0]!.criterionOnPageInProcess;
      const at = (c: string, p: string) => l3.find((e) => e.criterion === c && e.pageId === p)?.status;
      expect([at("1.1", "0"), at("1.1", "Za.b_c-"), at("1.1", "p")]).toEqual(["passed", "failed", "not_applicable"]);
      expect([at("1.2", "0"), at("1.2", "Za.b_c-"), at("1.2", "p")]).toEqual(["needs_review", "not_tested", undefined]);
      expect(l3.every((e) => e.criterion === "1.1" || e.criterion === "1.2")).toBe(true);
    }
  });
});

describe.each(LANGS)("grid.csv (%s)", (lang) => {
  it("starts with one UTF-8 BOM and quotes every cell (RFC 4180)", () => {
    const { run, catalogue } = accepted(build(SEVERAL));
    const csv = renderGridCsv(run, catalogue, lang);
    const bytes = new TextEncoder().encode(csv);
    expect([...bytes.slice(0, 3)]).toEqual([0xef, 0xbb, 0xbf]);
    expect(csv.slice(1).startsWith("﻿")).toBe(false);
    // The parser refuses unquoted cells; a value with a quote and a line feed stays in its cell.
    expect(() => parseGrid(csv)).not.toThrow();
    expect(csv).toContain('"Say ""hi""\nnext line"');
  });

  it("R8: dynamic cells starting with a formula character carry exactly one leading '", () => {
    const rows = render(SEVERAL, lang);
    const header = rows.findIndex((r) => r[0] === "Critères");
    expect(rows.slice(0, header)).toEqual(statementRows(lang, SEVERAL, SEVERAL_PAGES_EXPECTED));
    expect(rows[header]).toEqual(HEADER);
    expect(rows.slice(header + 1)).toEqual(gridRows());
    // Ordinary values unchanged: ids at the edges of their patterns, as written.
    const flat = rows.flat();
    for (const id of [...PAGE_IDS, ...TARGET_IDS]) expect(flat).toContain(id);
    // No fixed cell starts with a formula character.
    const pageCells = new Set(SEVERAL_PAGES_EXPECTED);
    for (const cell of flat) if (!pageCells.has(cell)) expect(FORMULA_START.test(cell), cell).toBe(false);
  });

  it("R19: each of the 106 catalogue criteria once, in official order, with its G5 title", () => {
    const rows = render(NONE, lang);
    const header = rows.findIndex((r) => r[0] === "Critères");
    const grid = rows.slice(header + 1);
    expect(CATALOGUE.criteria).toHaveLength(106);
    expect(grid).toHaveLength(106);
    const ids = grid.map((r) => r[0]!.slice(0, r[0]!.indexOf(" ")));
    expect(ids).toEqual(CATALOGUE.criteria.map((c) => c.id));
    expect(new Set(ids).size).toBe(106);
    const num = (id: string) => id.split(".").map(Number) as [number, number];
    for (let i = 1; i < ids.length; i++) {
      const [a1, a2] = num(ids[i - 1]!);
      const [b1, b2] = num(ids[i]!);
      expect(a1 < b1 || (a1 === b1 && a2 < b2)).toBe(true);
    }
    for (const [i, c] of CATALOGUE.criteria.entries()) {
      const title = catalogueTitleText(c.title);
      expect(grid[i]![0]).toBe(`${c.id} ${title}`);
      expect(title).not.toMatch(/\]\(#/);
      expect(FORMULA_START.test(title)).toBe(false);
      expect(FORMULA_START.test(grid[i]![0]!)).toBe(false);
    }
  });

  it.each([
    ["several", SEVERAL, SEVERAL_PAGES_EXPECTED],
    ["one", ONE, ["0"]],
    ["no", NONE, ["0", "Za.b_c-", "p"]],
  ] as const)("R20: statements with %s entries in each not-covered list", (_name, st, pages) => {
    const rows = render(st, lang);
    const header = rows.findIndex((r) => r[0] === "Critères");
    expect(rows.slice(0, header)).toEqual(statementRows(lang, st, pages));
    if (st === NONE) {
      const none = FIXED_TEXT.none[lang];
      expect(rows).toContainEqual([FIXED_TEXT.testForReview[lang], none]);
      expect(rows).toContainEqual([FIXED_TEXT.testNotTested[lang], none]);
      expect(rows).toContainEqual([FIXED_TEXT.targetNotExamined[lang], none]);
    }
  });

  it("writes the grid letters for each status and NT where there is no level-3 entry (G4)", () => {
    const rows = render(ONE, lang);
    const byId = (id: string) => rows.find((r) => r[0]!.startsWith(`${id} `))!;
    // passed C, failed NC, not_applicable NA.
    expect(byId("1.1").slice(1)).toEqual(["NT", "C", "NC", "NA"]);
    // needs_review NT, not_tested NT, and no entry (the reducer's "passed" removed) NT.
    expect(byId("1.2").slice(1)).toEqual(["NT", "NT", "NT", "NT"]);
    // A criterion the run never reduced: NT on every page.
    expect(byId("13.12").slice(1)).toEqual(["NT", "NT", "NT", "NT"]);
  });
});

describe("defaultReportLanguage (G2 a)", () => {
  it("uses sample.project.reportLanguage, defaulting to en", () => {
    expect(defaultReportLanguage(accepted(build(ONE)).run)).toBe("en");
    expect(defaultReportLanguage(accepted(build(ONE, "fr")).run)).toBe("fr");
    expect(defaultReportLanguage(accepted(build(ONE, "en")).run)).toBe("en");
  });
});
