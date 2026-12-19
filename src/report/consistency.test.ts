/**
 * C1 to C8 (report structure section 0; privacy design 5.4, R22 and R23).
 *
 * Valid fixtures are built by the shared reducer from a stated sample, targets
 * and findings, then one fault is introduced per refusal case. Each case states
 * the first rule in C1 to C8 order that its fault breaks, read from the design
 * and the fixture; where a fault breaks two rules, the earlier one is stated.
 * Every fixture is checked against the run schema first, so the refusal seen
 * is a C rule, not the schema.
 */
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { reportRun, toBytes } from "../../tests/fixtures/report-run.ts";
import { specSample } from "../../tests/fixtures/schema-fixtures.ts";
import { loadRgaa412 } from "../rulesets/rgaa-4.1.2/index.ts";
import { reduce } from "../rulesets/shared/reduce.ts";
import { RunFileSchema, SampleFileSchema, type RunFile } from "../schema/index.ts";
import { readCatalogue } from "./catalogue.ts";
import { checkConsistency } from "./consistency.ts";
import { checkRun, readRun } from "./input.ts";
import { REFUSAL_MESSAGES } from "./refusal.ts";

/** Written into the run's text fields; never in a refusal message. */
const MARKER = "MARKER-c-rules-7f3a";

type Run = Record<string, any>;
type StatusOf = (test: string, targetId: string) => "needs_review" | "failed";

/** The main stated sample: a page with one declared state, and a two-step process of sample pages. */
function mainSample(): Run {
  return {
    project: { name: `Site ${MARKER}`, ruleset: "rgaa-4.1.2" },
    processes: [{ id: "signup", name: "Sign up", steps: ["signup-1", "signup-2"] }],
    pages: [
      {
        id: "home",
        url: "https://example.com/",
        kinds: ["home"],
        states: [{ id: "menu", steps: [{ click: "role=button[name='Menu']" }], expect: { visible: "role=navigation" } }],
      },
      { id: "signup-1", url: "https://example.com/signup", kinds: ["process_step"] },
      { id: "signup-2", url: "https://example.com/signup/2", kinds: ["process_step"] },
    ],
  };
}

/** R23's stated sample: a process whose second step is not a sample page. */
function r23Sample(): Run {
  return {
    project: { name: `Site ${MARKER}`, ruleset: "rgaa-4.1.2" },
    processes: [{ id: "signup", name: "Sign up", steps: ["signup-1", "signup-x"] }],
    pages: [
      { id: "home", url: "https://example.com/", kinds: ["home"] },
      { id: "signup-1", url: "https://example.com/signup", kinds: ["process_step"] },
    ],
  };
}

const CRITERIA = [
  { id: "1.1", tests: ["1.1.1", "1.1.2"] },
  { id: "1.2", tests: ["1.2.1"] },
];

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
    evidence: [{ id: "ev-1", kind: "scope_examined", note: `examined ${MARKER}`, snippet: `<object>${MARKER}</object>` }],
    fingerprint: "fp-1",
  };
}

function finding(test: string, targetId: string, status: "needs_review" | "failed"): Run {
  return {
    ruleset: "rgaa-4.1.2",
    test,
    targetId,
    status,
    ...(status === "needs_review" ? { reason: "not_enabled" } : {}),
    complete: true,
    notRun: [],
    requirementFacts: {},
    observations: [obsId(targetId)],
  };
}

/**
 * A run whose reduced results come from `reduce` (the shared reducer, or a
 * plug-in's) over the stated sample, one established target per declared
 * target and one finding per test and declared target.
 */
function build(
  sampleIn: Run,
  criteria: readonly { id: string; tests: readonly string[] }[],
  statusOf: StatusOf,
  options: { warnings?: Run[]; reducer?: (input: any) => any } = {},
): Run {
  const sample = SampleFileSchema.parse(sampleIn);
  const declared = sample.pages.flatMap((p) => [`${p.id}/initial`, ...p.states.map((s) => `${p.id}/${s.id}`)]);
  const targets = declared.map(target);
  const findings = criteria.flatMap((c) => c.tests.flatMap((t) => declared.map((d) => finding(t, d, statusOf(t, d)))));
  const reducer = options.reducer ?? ((input: any) => reduce({ ruleset: "rgaa-4.1.2", criteria, ...input }));
  const reduced = reducer({ sample, targets, findings });
  if (!reduced.ok) throw new Error(`fixture reduction failed: ${JSON.stringify(reduced.errors)}`);
  const base = reportRun();
  base.statements.covered.pagesExamined = sample.pages.map((p) => p.id);
  base.statements.covered.targetsExamined = declared;
  base.statements.notCovered.testsForReview = findings
    .filter((f) => f.status === "needs_review")
    .map((f) => ({ test: f.test, targetId: f.targetId, reason: f.reason }));
  return {
    ...base,
    sample,
    sampleWarnings: options.warnings ?? [],
    targets,
    observations: declared.map(observation),
    findings,
    reduced: [reduced.reduced],
  };
}

const allReview: StatusOf = () => "needs_review";
const mainRun = (): Run => build(mainSample(), CRITERIA, allReview);

function schemaValid(run: Run): RunFile {
  const parsed = RunFileSchema.safeParse(run);
  expect(parsed.success, parsed.success ? "" : JSON.stringify(parsed.error.issues.slice(0, 3))).toBe(true);
  return parsed.data as RunFile;
}

const l1 = (run: Run, criterion: string, targetId: string) =>
  run.reduced[0].criterionOnTarget.find((e: Run) => e.criterion === criterion && e.targetId === targetId);
const l2 = (run: Run, criterion: string, pageId: string) =>
  run.reduced[0].criterionOnPage.find((e: Run) => e.criterion === criterion && e.pageId === pageId);
const l3 = (run: Run, criterion: string, pageId: string) =>
  run.reduced[0].criterionOnPageInProcess.find((e: Run) => e.criterion === criterion && e.pageId === pageId);
const without = <T>(list: T[], pred: (x: T) => boolean): T[] => list.filter((x) => !pred(x));

/** Removes a declared target and every reference to it. */
function dropTarget(run: Run, id: string): void {
  const r = run.reduced[0];
  run.targets = without(run.targets, (t: Run) => t.targetId === id);
  run.observations = without(run.observations, (o: Run) => o.targetId === id);
  run.findings = without(run.findings, (f: Run) => f.targetId === id);
  r.criterionOnTarget = without(r.criterionOnTarget, (e: Run) => e.targetId === id);
  for (const e of r.criterionOnPage) e.targets = without(e.targets, (t: string) => t === id);
  const s = run.statements;
  s.covered.targetsExamined = without(s.covered.targetsExamined, (t: string) => t === id);
  s.notCovered.testsForReview = without(s.notCovered.testsForReview, (t: Run) => t.targetId === id);
}

interface Case {
  readonly name: string;
  /** The first rule in C1 to C8 order the fault breaks. */
  readonly rule: 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;
  readonly build?: () => Run;
  readonly mutate: (run: Run) => void;
}

const CASES: readonly Case[] = [
  // C1. Catalogue.
  { name: "a level-2 criterion not in the catalogue", rule: 1, mutate: (r) => (l2(r, "1.1", "home").criterion = "1.99") },
  {
    name: "an unknown criterion only at level 4",
    rule: 1,
    mutate: (r) => (r.reduced[0].criterionOnSample[0].criterion = "1.99"),
  },
  { name: "a finding's test not in the catalogue", rule: 1, mutate: (r) => (r.findings[0].test = "1.1.99") },
  {
    name: "a statements test not in the catalogue",
    rule: 1,
    mutate: (r) => (r.statements.notCovered.testsForReview[0].test = "1.1.99"),
  },
  // C2. One record per identity.
  { name: "two targets records with one targetId", rule: 2, mutate: (r) => r.targets.push(structuredClone(r.targets[0])) },
  {
    name: "two level-1 entries with one (criterion, targetId)",
    rule: 2,
    mutate: (r) => r.reduced[0].criterionOnTarget.push(structuredClone(r.reduced[0].criterionOnTarget[0])),
  },
  {
    name: "two level-2 entries with one (criterion, pageId)",
    rule: 2,
    mutate: (r) => r.reduced[0].criterionOnPage.push(structuredClone(r.reduced[0].criterionOnPage[0])),
  },
  {
    name: "two level-3 entries with one (criterion, pageId)",
    rule: 2,
    mutate: (r) => r.reduced[0].criterionOnPageInProcess.push(structuredClone(r.reduced[0].criterionOnPageInProcess[0])),
  },
  {
    name: "two findings with one (ruleset, test, targetId)",
    rule: 2,
    mutate: (r) => r.findings.push(structuredClone(r.findings[0])),
  },
  {
    name: "two observations with one id",
    rule: 2,
    mutate: (r) => r.observations.push(structuredClone(r.observations[0])),
  },
  { name: "an empty reduced array", rule: 2, mutate: (r) => (r.reduced = []) },
  {
    name: "two reduced entries for the catalogue ruleset with disjoint records",
    rule: 2,
    mutate: (r) => {
      const whole = r.reduced[0];
      const part = (criterion: string) => ({
        ruleset: whole.ruleset,
        criterionOnTarget: whole.criterionOnTarget.filter((e: Run) => e.criterion === criterion),
        criterionOnPage: whole.criterionOnPage.filter((e: Run) => e.criterion === criterion),
        criterionOnPageInProcess: whole.criterionOnPageInProcess.filter((e: Run) => e.criterion === criterion),
        criterionOnSample: whole.criterionOnSample.filter((e: Run) => e.criterion === criterion),
      });
      r.reduced = [part("1.1"), part("1.2")];
    },
  },
  // C3. A target in its page.
  {
    name: "a level-1 target missing from an existing level-2 list (also breaks C7 and C8)",
    rule: 3,
    mutate: (r) => (l2(r, "1.1", "home").targets = ["home/initial"]),
  },
  {
    name: "a level-2 targets entry of another page (also breaks C8)",
    rule: 3,
    mutate: (r) => l2(r, "1.1", "home").targets.push("signup-1/initial"),
  },
  {
    name: "a target id with no targets record (also breaks C8)",
    rule: 3,
    mutate: (r) => (r.targets = without(r.targets, (t: Run) => t.targetId === "home/menu")),
  },
  // C4. A test in its criterion.
  { name: "a level-1 test of another criterion", rule: 4, mutate: (r) => l1(r, "1.1", "home/initial").tests.push("1.2.1") },
  // C5. An observation on its finding's target.
  {
    name: "a finding linking an observation on another target",
    rule: 5,
    mutate: (r) => (r.findings[0].observations = [obsId("signup-2/initial")]),
  },
  { name: "a finding linking a missing observation id", rule: 5, mutate: (r) => (r.findings[0].observations = ["obs-missing"]) },
  // C6. Pages and process steps.
  {
    name: "a level-3 pages id that is neither a sample page nor a declared step (also breaks C8)",
    rule: 6,
    mutate: (r) => l3(r, "1.1", "signup-1").pages.push("nowhere"),
  },
  {
    name: "an undeclared process step in a level-3 entry's pages and missingSteps (also breaks C8)",
    rule: 6,
    mutate: (r) => {
      const e = l3(r, "1.1", "signup-1");
      e.pages.push("signup-9");
      e.missingSteps.push("signup-9");
      e.complete = false;
    },
  },
  { name: "a level-3 processes id that is not a declared process", rule: 6, mutate: (r) => (l3(r, "1.1", "home").processes = ["ghost"]) },
  {
    name: "a level-3 missingSteps id outside its pages",
    rule: 6,
    mutate: (r) => {
      const e = l3(r, "1.1", "home");
      e.missingSteps = ["signup-1"];
      e.complete = false;
    },
  },
  // C7. The chain in both directions.
  {
    name: "a finding with no level-1 entry",
    rule: 7,
    mutate: (r) => r.findings.push(finding("1.3.1", "home/initial", "needs_review")),
  },
  {
    name: "a level-1 test with no finding",
    rule: 7,
    mutate: (r) => (r.findings = without(r.findings, (f: Run) => f.test === "1.1.2" && f.targetId === "signup-2/initial")),
  },
  {
    name: "a level-2 target with no level-1 entry",
    rule: 7,
    mutate: (r) => {
      const red = r.reduced[0];
      red.criterionOnTarget = without(red.criterionOnTarget, (e: Run) => e.criterion === "1.2" && e.targetId === "signup-1/initial");
      r.findings = without(r.findings, (f: Run) => f.test === "1.2.1" && f.targetId === "signup-1/initial");
    },
  },
  {
    name: "a level-1 entry outside its level-2 entry (no level-2 entry for its criterion and page)",
    rule: 7,
    mutate: (r) => {
      const red = r.reduced[0];
      const at = (e: Run) => e.criterion === "1.2" && e.pageId === "signup-2";
      red.criterionOnPage = without(red.criterionOnPage, at);
      red.criterionOnPageInProcess = without(red.criterionOnPageInProcess, at);
    },
  },
  {
    name: "a level-3 entry without its level-2 entry or any lower records",
    rule: 7,
    mutate: (r) => {
      const red = r.reduced[0];
      red.criterionOnPage = without(red.criterionOnPage, (e: Run) => e.criterion === "1.2" && e.pageId === "signup-1");
      // Leave only level 3 so no finding or level-1 check can catch this fault first.
      red.criterionOnTarget = without(red.criterionOnTarget, (e: Run) => e.criterion === "1.2" && e.targetId === "signup-1/initial");
      r.findings = without(r.findings, (f: Run) => f.test === "1.2.1" && f.targetId === "signup-1/initial");
    },
  },
  {
    name: "a level-2 entry without its level-3 entry",
    rule: 7,
    mutate: (r) => {
      const red = r.reduced[0];
      red.criterionOnPageInProcess = without(red.criterionOnPageInProcess, (e: Run) => e.criterion === "1.1" && e.pageId === "signup-2");
    },
  },
  // C8. States and process membership against the owning page.
  {
    name: "all declared targets in a level-2 list but in the wrong order",
    rule: 8,
    mutate: (r) => (l2(r, "1.1", "home").targets = ["home/menu", "home/initial"]),
  },
  {
    name: "a target home/ghost for a state home doesn't declare",
    rule: 8,
    mutate: (r) => r.targets.push({ ...target("home/initial"), targetId: "home/ghost" }),
  },
  { name: "a declared target with no record (and no reference)", rule: 8, mutate: (r) => dropTarget(r, "home/menu") },
  {
    name: "a level-2 targets list missing a declared target",
    rule: 8,
    mutate: (r) => {
      const red = r.reduced[0];
      l2(r, "1.1", "home").targets = ["home/initial"];
      red.criterionOnTarget = without(red.criterionOnTarget, (e: Run) => e.criterion === "1.1" && e.targetId === "home/menu");
      r.findings = without(r.findings, (f: Run) => f.test.startsWith("1.1.") && f.targetId === "home/menu");
    },
  },
  {
    name: "a level-3 entry citing a declared process that doesn't contain its page",
    rule: 8,
    mutate: (r) => (l3(r, "1.1", "home").processes = ["signup"]),
  },
  {
    name: "level-3 pages that differ from the sample (order)",
    rule: 8,
    mutate: (r) => (l3(r, "1.1", "signup-1").pages = ["signup-2", "signup-1"]),
  },
  {
    name: "level-3 missingSteps naming an established sample page",
    rule: 8,
    mutate: (r) => {
      const e = l3(r, "1.1", "signup-1");
      e.missingSteps = ["signup-2"];
      e.complete = false;
    },
  },
  {
    name: "level-3 missingSteps without the step that isn't a sample page",
    rule: 8,
    build: () => r23Run(),
    mutate: (r) => (l3(r, "1.1", "signup-1").missingSteps = []),
  },
];

function r23Run(): Run {
  return build(r23Sample(), CRITERIA, (test, t) => (test === "1.1.1" && t === "signup-1/initial" ? "failed" : "needs_review"), {
    warnings: [{ code: "process_step_not_in_pages", process: "signup", step: "signup-x" }],
  });
}

describe("consistency refusals C1 to C8 (R22)", () => {
  it("the unchanged main fixture is schema-valid and passes all eight rules", () => {
    const run = mainRun();
    schemaValid(run);
    const r = checkRun(toBytes(run));
    expect(r.ok).toBe(true);
  });

  for (const c of CASES) {
    it(`C${c.rule}: ${c.name}`, () => {
      const run = (c.build ?? mainRun)();
      c.mutate(run);
      schemaValid(run);
      expect(JSON.stringify(run)).toContain(MARKER);
      const r = checkRun(toBytes(run));
      expect(r.ok).toBe(false);
      if (r.ok) return;
      expect(r.code).toBe(`consistency_c${c.rule}`);
      expect(r.message).toBe(REFUSAL_MESSAGES[r.code]);
      expect(r.message).toContain(`(rule C${c.rule}:`);
      expect(r.message).not.toContain(MARKER);
      expect(r.exitCode).toBe(2);
    });
  }

  it("covers every rule", () => {
    expect(new Set(CASES.map((c) => c.rule))).toEqual(new Set([1, 2, 3, 4, 5, 6, 7, 8]));
  });
});

describe("target lists larger than the function argument limit", () => {
  it("accepts 150,000 covered references to an existing target", () => {
    const run = mainRun();
    run.statements.covered.targetsExamined = Array(150_000).fill("home/initial");
    const result = checkRun(toBytes(run));
    expect(result.ok && result.run.statements.covered.targetsExamined.length).toBe(150_000);
  });

  it("returns C3 for a missing target at the end of a large covered list", () => {
    const run = mainRun();
    run.statements.covered.targetsExamined = Array(150_000).fill("home/initial");
    run.statements.covered.targetsExamined.push("home/missing");
    const result = checkRun(toBytes(run));
    expect(!result.ok && result.code).toBe("consistency_c3");
  });

  it("checks large level-2 lists through to C8, which refuses repeated targets", () => {
    const run = mainRun();
    l2(run, "1.1", "signup-1").targets = Array(150_000).fill("signup-1/initial");
    const result = checkRun(toBytes(run));
    expect(!result.ok && result.code).toBe("consistency_c8");
  });
});

describe("accepted runs", () => {
  it("R23: a declared process step that isn't a sample page, listed in pages and missingSteps, another step failed", () => {
    const run = r23Run();
    schemaValid(run);
    // The fixture as the design states it (spec 7.5, reducer level 3).
    const e = l3(run, "1.1", "signup-1");
    expect(e.pages).toEqual(["signup-1", "signup-x"]);
    expect(e.missingSteps).toEqual(["signup-x"]);
    expect(e.status).toBe("failed");
    expect(checkRun(toBytes(run)).ok).toBe(true);
  });

  it("the spec sample (tests/fixtures/schema-fixtures.ts), reduced by the RGAA 4.1.2 plug-in over the whole catalogue, passes", () => {
    const cat = readCatalogue();
    if (!cat.ok) throw new Error("catalogue");
    const plugin = loadRgaa412();
    const run = build(specSample(), cat.catalogue.criteria, allReview, { reducer: (input) => plugin.reduce(input) });
    schemaValid(run);
    expect(checkConsistency(schemaValid(run), cat.catalogue)).toBeUndefined();
    expect(checkRun(toBytes(run)).ok).toBe(true);
  });

  it("the main and R23 fixtures reduced by the plug-in (whole catalogue) pass", () => {
    const cat = readCatalogue();
    if (!cat.ok) throw new Error("catalogue");
    const plugin = loadRgaa412();
    for (const s of [mainSample(), r23Sample()]) {
      const run = build(s, cat.catalogue.criteria, allReview, { reducer: (input) => plugin.reduce(input) });
      schemaValid(run);
      expect(checkRun(toBytes(run)).ok).toBe(true);
    }
  });
});

describe("reporter entry points", () => {
  it("refuses an orphan finding from bytes and disk even with a legacy consistency override", () => {
    // The P1 fixture passes the initial checks but has no level-1 entry for its finding (C7).
    const bytes = toBytes(reportRun());
    const legacyOptions = { catalogue: {}, consistency: () => undefined };
    const refusal = { ok: false, code: "consistency_c7", message: REFUSAL_MESSAGES.consistency_c7, exitCode: 2 };
    expect(checkRun(bytes)).toEqual(refusal);
    expect(checkRun(bytes, legacyOptions)).toEqual(refusal);

    const dir = mkdtempSync(join(tmpdir(), "rgaa-report-input-"));
    try {
      const path = join(dir, "run.json");
      writeFileSync(path, bytes);
      expect(readRun(path)).toEqual(refusal);
      expect(readRun(path, legacyOptions)).toEqual(refusal);

      writeFileSync(path, toBytes(r23Run()));
      expect(readRun(path).ok).toBe(true);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
