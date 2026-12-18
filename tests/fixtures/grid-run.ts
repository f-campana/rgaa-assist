/**
 * Reducer-built run fixtures for `grid.csv` and its writing (report structure
 * section 2; privacy design 3.2 to 3.4). Moved unchanged from
 * `src/report/grid-csv.test.ts` so the writing tests share them. Each one,
 * built with `build`, passes `checkRun` (schema, catalogue match, C1 to C8);
 * `grid-csv.test.ts` checks that.
 */
import { reduce } from "../../src/rulesets/shared/reduce.ts";
import { readCatalogue, type Catalogue } from "../../src/report/catalogue.ts";
import type { Lang } from "../../src/report/text.ts";
import { SampleFileSchema } from "../../src/schema/index.ts";
import { reportRun } from "./report-run.ts";

export type Run = Record<string, any>;
type Status = "passed" | "failed" | "not_applicable" | "needs_review" | "not_tested";

const catalogueResult = readCatalogue();
if (!catalogueResult.ok) throw new Error("catalogue unreadable");
export const CATALOGUE: Catalogue = catalogueResult.catalogue;

/** Page ids at the edges of the local-id pattern: one digit, every allowed punctuation, one letter. */
export const PAGE_IDS = ["0", "Za.b_c-", "p"] as const;
/** Target ids at the edges of the target-id pattern, in declared order. */
export const TARGET_IDS = ["0/initial", "0/9-._", "Za.b_c-/initial", "p/initial"] as const;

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

export const C11 = CATALOGUE.criteria[0]!;
export const C12 = CATALOGUE.criteria[1]!;

/**
 * Per (criterion, page): 1.1 passed on "0", failed on "Za.b_c-", not
 * applicable on "p"; 1.2 needs review on "0", not tested on "Za.b_c-", and
 * passed on "p" before its chain there is removed (no level-3 entry, G4).
 */
const STATUS: Record<string, Record<string, Status>> = {
  "1.1": { "0": "passed", "Za.b_c-": "failed", p: "not_applicable" },
  "1.2": { "0": "needs_review", "Za.b_c-": "not_tested", p: "passed" },
};

export interface Statements {
  pagesExamined: string[];
  testsDecided: number;
  testsForReview: { test: string; targetId: string; reason: string }[];
  testsNotTested: { test: string; targetId: string; reason: string }[];
  targetsNotExamined: { targetId: string; reason: string }[];
}

export function build(st: Statements, reportLanguage?: Lang): Run {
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


export const T = { r1: C12.tests[0]!, r2: C11.tests[0]!, r3: C12.tests[1]!, n1: C11.tests[1]!, n2: C12.tests[2]! };

/** Several entries in each list, in an order that is not sorted, and pages examined at the formula edges. */
export const SEVERAL: Statements = {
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

export const ONE: Statements = {
  pagesExamined: ["0"],
  testsDecided: 1,
  testsForReview: [{ test: T.r1, targetId: "0/initial", reason: "cannot_tell" }],
  testsNotTested: [{ test: T.n1, targetId: "Za.b_c-/initial", reason: "missing_observation" }],
  targetsNotExamined: [{ targetId: "p/initial", reason: "target_not_established" }],
};

export const NONE: Statements = {
  pagesExamined: ["0", "Za.b_c-", "p"],
  testsDecided: 0,
  testsForReview: [],
  testsNotTested: [],
  targetsNotExamined: [],
};
