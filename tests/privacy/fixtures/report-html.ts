/**
 * Synthetic P8 inputs from privacy design §5.4. No audit, session, model or
 * site is used. Grid letters are stated here, independently of reduce().
 */
import { reduce } from "../../../src/rulesets/shared/reduce.ts";
import {
  FIXED_PAGE_KINDS, NEEDS_REVIEW_REASONS, NOT_TESTED_REASONS, PAGE_KINDS, PREREQUISITES,
  RunFileSchema, SampleFileSchema, STEP_ACTIONS,
  type Finding, type Observation, type RunFile, type SampleFile, type TargetExecution,
} from "../../../src/schema/index.ts";
import { reportRun } from "../../fixtures/report-run.ts";
import { readHarnessCatalogue } from "../report-consistency.ts";
import type { Letters } from "../report-csv-oracle.ts";

export interface ReportFixture {
  run: RunFile;
  letters: Letters;
  /** In these rows every allowed marker is HTML-only. No CSV field contains one. */
  allowed?: string[];
  withheld?: string[];
  pathMarker?: string;
  occurrenceCounts?: Record<string, number>;
  unicode?: boolean;
  journey?: "tasks" | "processes" | "sources" | "workload" | "missing" | "unassigned" | "multiple";
}

const catalogue = readHarnessCatalogue();
const ruleset = "rgaa-4.1.2";
const minimalPage = (id: string) => ({ id, url: "https://example.invalid/", kinds: ["home"] });
const simpleSample = () => SampleFileSchema.parse({
  project: { name: "Synthetic", ruleset },
  pages: [minimalPage("home")],
});
const target = (targetId: string): TargetExecution => ({
  targetId, requestedUrl: "https://example.invalid/", effectiveUrl: "https://example.invalid/end",
  viewport: { requested: { width: 1280, height: 800 }, applied: { width: 1024, height: 768 } },
  sessionLoaded: false, established: true, prerequisitesMet: [], steps: [],
  expect: { declared: false, metBeforeSteps: null, met: null },
});

type Verdict = Pick<Finding, "status"> & Partial<Pick<Finding, "reason" | "observations" | "complete" | "notRun">>;

/** A finding for every test of the stated criteria on every declared target. */
function build(
  sample: SampleFile,
  ids: string[] = [],
  verdict: (criterion: string, test: number, targetId: string) => Verdict = () => ({ status: "passed" }),
  prepare?: (targets: TargetExecution[]) => void,
): RunFile {
  const criteria = ids.map((id) => catalogue.find((c) => c.id === id)!);
  const targets = sample.pages.flatMap((p) => [target(p.id + "/initial"), ...p.states.map((s) => target(p.id + "/" + s.id))]);
  prepare?.(targets);
  const findings = criteria.flatMap((c) => c.tests.flatMap((test, i) => targets.map(({ targetId }) => ({
    ruleset, test, targetId, complete: true, notRun: [], requirementFacts: {}, observations: [],
    ...verdict(c.id, i, targetId),
  }))));
  const reduced = reduce({ sample, criteria, ruleset, targets, findings });
  if (!reduced.ok) throw new Error("Synthetic report reduction failed " + JSON.stringify(reduced.errors));
  const base = reportRun();
  Object.assign(base.statements.covered, { pagesExamined: [], targetsExamined: [] });
  base.statements.notCovered.testsForReview = [];
  return RunFileSchema.parse({ ...base, sample, targets, findings, observations: [], reduced: [reduced.reduced] });
}

function observation(id: string, targetId: string): Observation {
  return {
    id, targetId, checkId: "custom/" + id, checkVersion: "1", options: {}, outcome: "fault",
    fingerprint: "fingerprint " + id, evidence: [{ id: "ev", kind: "dom_node", snippet: "snippet " + id }],
  };
}

function attack(marker: string): string {
  return `<img src=x onerror="${marker}"></code><script>${marker}</script><a href="javascript:${marker}">&amp; &#65; "'</a>\n`;
}

/** R1, R2, R7. A single visible observation. A different target's last step fails. */
function hostileEvidence(): ReportFixture {
  const sample = simpleSample();
  sample.pages[0]!.states.push({ id: "after", steps: [{ click: "role=button" }], expect: { visible: "role=heading" } });
  const run = build(sample, ["1.1"], (_, i, id) => {
    if (id === "home/after") return { status: "not_tested", reason: "target_not_established", complete: false };
    return i === 0 ? { status: "failed", observations: ["linked"] } : { status: "passed" };
  }, ([, failed]) => Object.assign(failed!, {
    established: false, steps: [{ action: "click", ok: false, error: attack("qx259-step") }],
    expect: { declared: true, metBeforeSteps: false, met: null },
  }));
  const obs = observation("linked", "home/initial");
  obs.fingerprint = attack("qx259-fingerprint");
  obs.evidence = [
    { id: "a", kind: "dom_node", snippet: attack("qx259-snippet"), locator: attack("qx259-locator"), note: attack("qx259-note") },
    { id: "b", kind: "text", snippet: '<base href="https://qx260-base.invalid/"><meta http-equiv=refresh content="0;url=qx260-meta"><link rel=stylesheet href="qx260-link"><style>@import "qx260-style"</style>' },
    { id: "c", kind: "accessibility_node", snippet: "qx265-two [redacted] / [redacted]", redactions: 2 },
    { id: "d", kind: "computed_value", note: "qx265-one [redacted]", redactions: 1 },
    { id: "e", kind: "tool_output", snippet: "", note: "", redactions: 0 },
    // Schema metadata only. Q70 still forbids images and file references.
    { id: "f", kind: "screenshot" },
  ];
  run.observations.push(obs);
  return {
    run, letters: { "1.1": ["NC"] },
    allowed: ["qx259-snippet", "qx259-locator", "qx259-note", "qx259-fingerprint", "qx259-step",
      "qx260-base", "qx260-meta", "qx260-link", "qx260-style", "qx265-two", "qx265-one"],
  };
}

/** R3 and R4. Only the two target URLs are unconstrained strings. */
function hostileSample(): ReportFixture {
  const allowed = ["qx261-requested", "qx261-effective"];
  function url(name: string): string {
    const m = "qx261-" + name;
    allowed.push(m);
    return `https://${m}.invalid/${m}?q=${m}&amp=%3C`;
  }
  function text(name: string): string {
    const m = "qx262-" + name;
    allowed.push(m);
    return attack(m);
  }
  const sample = SampleFileSchema.parse({
    project: { name: text("project"), ruleset: text("ruleset"), regime: "rgaa_article_47", reportLanguage: "fr" },
    model: { enabled: true, allowAuthenticated: true, provider: text("provider"), model: text("model") },
    session: { storageState: attack("qx263-private") },
    viewport: { width: 1, height: Number.MAX_SAFE_INTEGER }, absentKinds: [...FIXED_PAGE_KINDS],
    services: [{ id: "S._-1", name: text("service") }],
    processes: [{ id: "P._-1", name: text("process"), steps: ["a._-1"] }],
    documents: [{ url: url("document"), service: "S._-1" }],
    pages: [{
      id: "a._-1", url: url("page"), kinds: [...PAGE_KINDS], authenticated: true, service: "S._-1",
      expect: { visible: text("visible"), url: url("expect") },
      capture: { screenshots: true, mask: [text("mask-a"), text("mask-b")] },
      states: [{
        id: "9._-" + "x".repeat(256), expect: { visible: text("state"), url: url("after") },
        steps: [
          { navigate: url("navigate") }, { click: text("click") },
          { fill: { locator: text("field-a"), value: attack("qx264-first") } },
          { fill: { locator: text("field-b"), value: attack("qx264-second") } },
          { press: { key: text("key"), locator: text("press") } }, { press: { key: text("focus") } },
          { setViewport: { width: Number.MAX_SAFE_INTEGER, height: 1 } },
        ],
      }],
    }],
    safeQueryParams: [text("safe-a"), text("safe-b")],
  });
  const run = build(sample);
  run.targets[0]!.requestedUrl = "javascript:qx261-requested";
  run.targets[0]!.effectiveUrl = "http://qx261-effective.invalid/";
  Object.assign(run.targets[1]!, {
    prerequisitesMet: PREREQUISITES.filter((p) => p !== "assistive_tech"),
    sessionLoaded: true, steps: STEP_ACTIONS.map((action) => ({ action, ok: true })),
    expect: { declared: true, metBeforeSteps: false, met: true },
  });
  return { run, letters: {}, allowed, withheld: ["qx263-private", "qx264-first", "qx264-second"] };
}

/** R12. All finding statuses and reasons, including incomplete checks in a visible block. */
function warningsAndManifest(): ReportFixture {
  const run = build(simpleSample(), ["1.1", "1.2", "1.3", "1.4"], (criterion, i) => {
    if (criterion === "1.1") {
      const reason = NOT_TESTED_REASONS[i];
      if (reason) return { status: "not_tested", reason, complete: false, notRun: ["axe/missing", "custom/other"] };
      if (i === 5) return { status: "failed", observations: ["abstain", "error", "inapplicable", "no-fault"] };
      return { status: i === 6 ? "passed" : "not_applicable" };
    }
    if (criterion === "1.3") return { status: "needs_review", reason: NEEDS_REVIEW_REASONS[i]! };
    return { status: criterion === "1.2" ? "passed" : "not_applicable" };
  });
  run.observations.push(
    { ...observation("abstain", "home/initial"), outcome: "cannot_tell" },
    {
      ...observation("error", "home/initial"), outcome: "error", error: { kind: "check_error", message: "Synthetic" },
    },
    { ...observation("inapplicable", "home/initial"), outcome: "inapplicable", evidence: [{ id: "none", kind: "scope_examined" }] },
    { ...observation("no-fault", "home/initial"), outcome: "no_fault", evidence: [{ id: "all", kind: "scope_examined" }] },
  );
  run.sampleWarnings = [
    { code: "fixed_kind_missing", kind: "sitemap" },
    { code: "service_without_page", service: "Service._-0" },
    { code: "process_step_not_in_pages", process: "Process._-1", step: "Step._-2" },
    { code: "process_step_without_process", page: "Page._-3" },
    { code: "too_few_random_pages", randomPages: 0, otherPages: 12345, required: 1235 },
    { code: "capture_setting_ignored", page: "home" },
  ];
  Object.assign(run.manifest, {
    toolVersion: attack("qx266-tool"), os: attack("qx266-os"), locale: attack("qx266-locale"),
    versions: { axeCore: attack("qx266-axe"), playwright: attack("qx266-playwright"), browser: attack("qx266-browser") },
    startedAt: "2026-03-08T01:58:00.001-05:00", endedAt: "2026-03-08T03:02:34.567-04:00",
  });
  run.statements.covered.testsDecided = 987654;
  run.statements.covered.pagesExamined = [attack("statement")];
  run.statements.covered.targetsExamined = ["home/initial"];
  return {
    run, letters: { "1.1": ["NC"], "1.2": ["C"], "1.3": ["NT"], "1.4": ["NA"] },
    allowed: ["qx266-tool", "qx266-axe", "qx266-playwright", "qx266-browser", "qx266-os", "qx266-locale"],
  };
}

/**
 * R16a-f. A and B have distinct chains, B is in two processes, D's initial
 * target was not established. Only C's 1.1 level 3 is stated directly. It
 * deliberately contradicts the reducer's precedence while preserving C1-C8.
 */
export function chains(): ReportFixture {
  const sample = SampleFileSchema.parse({
    project: { name: "Chains", ruleset, regime: "eaa" },
    pages: ["A", "B", "C", "D"].map(minimalPage),
    processes: [{ id: "abc", name: "ABC", steps: ["A", "B", "C"] }, { id: "bd", name: "BD", steps: ["B", "D"] }],
  });
  const run = build(sample, ["1.1", "1.2"], (criterion, i, id) => {
    const page = id[0]!;
    if (page === "D") return {
      status: "not_tested", reason: "target_not_established", complete: false,
      observations: i === 0 ? [criterion === "1.1" ? "d" : "hidden"] : [],
    };
    if (criterion === "1.2") return {
      status: "needs_review", reason: i % 2 ? "not_enabled" : "cannot_tell",
      observations: page === "A" && i === 0 ? ["shared"] : [],
    };
    return {
      status: page === "A" ? "passed" : "failed",
      observations: i === 0 ? (page === "A" ? ["shared"] : [page.toLowerCase()]) : [],
    };
  }, (targets) => { targets[3]!.established = false; });
  const level3 = run.reduced[0]!.criterionOnPageInProcess;
  const c = level3.find((e) => e.pageId === "C" && e.criterion === "1.1")!;
  Object.assign(c, { status: "not_tested", reasons: ["check_error"], complete: false });
  for (const [id, page, marker] of [
    ["shared", "A", "qx269-shared"], ["b", "B", "qx269-single"], ["c", "C", "qx269-synthetic"],
    ["d", "D", "qx269-included"], ["hidden", "D", "qx268-no-block"], ["orphan", "A", "qx268-orphan"],
  ] as const) {
    const obs = observation(id, page + "/initial");
    obs.fingerprint = "fingerprint " + marker;
    obs.evidence[0]!.snippet = "snippet " + marker;
    run.observations.push(obs);
  }
  return {
    run, letters: { "1.1": ["NC", "NC", "NT", "NC"], "1.2": ["NT", "NT", "NT", "NT"] },
    allowed: ["qx269-shared", "qx269-single", "qx269-synthetic", "qx269-included"],
    withheld: ["qx268-no-block", "qx268-orphan"],
    // One fingerprint and one snippet per path. Only A is shared.
    occurrenceCounts: { "qx269-shared": 4, "qx269-single": 2, "qx269-synthetic": 2, "qx269-included": 2 },
  };
}

/** R20. The order in the statements deliberately differs from sample order. */
function statements(count: number): ReportFixture {
  const sample = SampleFileSchema.parse({
    project: { name: "qx270-lists", ruleset, regime: "none" },
    pages: ["first", "second", "third"].map(minimalPage),
  });
  const run = build(sample);
  const { covered, notCovered } = run.statements;
  covered.pagesExamined = ["third", "first", "second"];
  covered.targetsExamined = ["second/initial", "third/initial", "first/initial"];
  covered.testsDecided = count;
  notCovered.testsForReview = [
    { test: "1.2.3", targetId: "third/initial", reason: "judgment_required" },
    { test: "1.1.2", targetId: "first/initial", reason: "not_enabled" },
  ];
  notCovered.testsNotTested = [
    { test: "1.2.2", targetId: "second/initial", reason: "scope_unreadable" },
    { test: "1.1.4", targetId: "third/initial", reason: "missing_observation" },
  ];
  notCovered.targetsNotExamined = [
    { targetId: "third/initial", reason: "expect_already_met" },
    { targetId: "second/initial", reason: "target_not_established" },
  ];
  for (const entries of [notCovered.testsForReview, notCovered.testsNotTested, notCovered.targetsNotExamined]) entries.splice(count);
  return { run, letters: {}, allowed: ["qx270-lists"] };
}

/** R23. Failure takes precedence over a missing step. Both pages must therefore have a block. */
function missingStep(): ReportFixture {
  const sample = SampleFileSchema.parse({
    project: { name: "qx273-process", ruleset },
    pages: ["start", "finish"].map(minimalPage),
    processes: [{ id: "order", name: "Order", steps: ["finish", "absent", "start"] }],
  });
  const run = build(sample, ["1.1"], (_, i, id) => ({ status: id === "start/initial" && i === 0 ? "failed" : "passed" }));
  run.sampleWarnings = [{ code: "process_step_not_in_pages", process: "order", step: "absent" }];
  return { run, letters: { "1.1": ["NC", "NC"] }, allowed: ["qx273-process"], journey: "missing" };
}

export const UNICODE_INPUT = "CRLF\r\nCR\rLF\nNUL\0 replacement\uFFFD symbol\u24000 emoji😀";

function unicode(): ReportFixture {
  const run = build(simpleSample());
  run.sample.project.name = "qx274-unicode " + UNICODE_INPUT;
  run.statements.covered.pagesExamined = [UNICODE_INPUT, "=x", "+x", "-x", "@x", "\tvalue", "\rvalue", "None", "Néant"];
  return { run, letters: {}, allowed: ["qx274-unicode"], unicode: true };
}

function withState(id: string, state: string) {
  return { ...minimalPage(id), states: [{ id: state, steps: [{ click: "button" }], expect: { visible: "main" } }] };
}

/**
 * Q107. Three different reasons for reaching a criterion instead of a
 * finding are exercised separately: a missing test on just one state, an
 * absent page result, and (in processJourneys) an ineligible failed test.
 * The statement lists retain their own positions even for identical entries.
 */
export function taskJourneys(): ReportFixture {
  const sample = SampleFileSchema.parse({
    project: { name: "Review list", ruleset },
    pages: [withState("horaires", "detail"), minimalPage("accueil")],
    processes: [
      { id: "visit", name: "Visit", steps: ["horaires", "accueil", "retiree", "horaires"] },
      { id: "shared", name: "Shared", steps: ["retiree", "horaires"] },
    ],
  });
  const run = build(sample, ["1.3", "1.4", "1.6", "8.5"], (_, __, id) => id === "accueil/initial"
    ? { status: "not_tested", reason: "target_not_established", complete: false }
    : { status: "needs_review", reason: "assistive_tech_required" },
  targets => { targets[2]!.established = false; });
  const reduced = run.reduced[0]!;
  const detail = "horaires/detail";
  const initial = "horaires/initial";
  const sparse = (criterion: string, pageId: string) => criterion === "8.5" && pageId === "horaires";
  run.findings = run.findings.filter(f => !(f.targetId === detail && f.test === "1.3.8") &&
    !(f.test.startsWith("8.5.") && f.targetId.startsWith("horaires/")));
  const row = reduced.criterionOnTarget.find(t => t.targetId === detail && t.criterion === "1.3")!;
  row.tests = row.tests.filter(t => t !== "1.3.8");
  reduced.criterionOnTarget = reduced.criterionOnTarget.filter(t => !sparse(t.criterion, t.targetId.split("/")[0]!));
  reduced.criterionOnPage = reduced.criterionOnPage.filter(p => !sparse(p.criterion, p.pageId));
  // The format guarantees keys, never that parallel arrays share offsets.
  reduced.criterionOnPageInProcess = reduced.criterionOnPageInProcess.filter(p => !sparse(p.criterion, p.pageId)).reverse();
  const assistive = "assistive_tech_required";
  run.statements.notCovered.testsForReview = [
    { test: "1.6.6", targetId: detail, reason: assistive },
    { test: "1.3.8", targetId: initial, reason: assistive },
    { test: "1.3.8", targetId: detail, reason: assistive },
    { test: "1.3.8", targetId: detail, reason: assistive },
    { test: "1.6.6", targetId: detail, reason: "no_check" },
    { test: "8.5.1", targetId: detail, reason: assistive },
    { test: "1.4.1", targetId: detail, reason: assistive },
  ];
  run.statements.notCovered.testsNotTested = [
    { test: "1.6.6", targetId: detail, reason: "missing_observation" },
    { test: "1.3.8", targetId: detail, reason: "missing_observation" },
    { test: "1.4.1", targetId: "accueil/initial", reason: "target_not_established" },
  ];
  // No gap entry for accueil: the map must still lead to its execution.
  return { run, letters: {}, journey: "tasks" };
}

/** Multiple local faults, two states of one test, two processes sharing
 * one page, and separate observations on one finding. Only the saved
 * rows authorise detail, even for a linked failure in the work list. */
export function processJourneys(): ReportFixture {
  const sample = SampleFileSchema.parse({
    project: { name: "Journeys", ruleset },
    pages: [
      minimalPage("notice"), minimalPage("reservation"), minimalPage("rappel"),
      withState("recherche", "menu-ouvert"), minimalPage("inscription"), minimalPage("compte"), minimalPage("secret"),
    ],
    processes: [
      { id: "book", name: "Booking", steps: ["notice", "reservation"] },
      { id: "alert", name: "Alerts", steps: ["notice", "rappel"] },
      { id: "signup", name: "Sign up", steps: ["recherche", "inscription"] },
    ],
  });
  const faults: [string, string, string][] = [
    ["1.1", "recherche/initial", "image"], ["1.1", "recherche/menu-ouvert", "menu"],
    ["8.3", "compte/initial", "language"], ["8.3", "secret/initial", "excluded"],
    ["8.5", "reservation/initial", "title"], ["9.1", "rappel/initial", "heading"],
    ["11.1", "inscription/initial", "field"],
  ];
  const run = build(sample, ["1.1", "8.3", "8.5", "9.1", "11.1"], (criterion, i, id) => {
    const fault = faults.find(([c, target]) => c === criterion && target === id);
    if (!fault || i !== 0) return { status: "passed" };
    const observations = fault[2] === "language" ? ["secondary", "language", "uncertain", "language"] : [fault[2]];
    return { status: "failed", observations };
  }, targets => { targets[6]!.sessionLoaded = true; });
  for (const [, targetId, id] of faults) {
    const obs = observation(id, targetId);
    if (id === "excluded") obs.fingerprint = "qx275-excluded";
    if (id === "title") obs.evidence[0]!.snippet = "<title></title>";
    if (id === "menu" || id === "image") obs.evidence[0]!.locator = "main > ul > li:nth-of-type(2) > img";
    run.observations.push(obs);
  }
  run.observations.push(
    { ...observation("uncertain", "compte/initial"), outcome: "cannot_tell", evidence: [] },
    {
      ...observation("secondary", "compte/initial"), outcome: "error", fingerprint: "qx276-secondary",
      error: { kind: "check_error", message: "qx275-error" },
    },
  );
  const results = run.reduced[0]!;
  for (const rows of [results.criterionOnPage, results.criterionOnPageInProcess]) {
    rows.find(r => r.pageId === "secret" && r.criterion === "8.3")!.status = "passed";
  }
  run.statements.notCovered.testsForReview = [
    { test: "1.1.1", targetId: "recherche/menu-ouvert", reason: "no_check" },
    { test: "8.3.1", targetId: "compte/initial", reason: "no_check" },
    { test: "8.3.1", targetId: "secret/initial", reason: "no_check" },
  ];
  return {
    run, journey: "processes", allowed: ["qx276-secondary"], withheld: ["qx275-excluded", "qx275-error"],
    occurrenceCounts: { "qx276-secondary": 1 },
    letters: {
      "1.1": ["C", "C", "C", "NC", "NC", "C", "C"],
      "8.3": ["C", "C", "C", "C", "C", "NC", "C"],
      "8.5": ["NC", "NC", "C", "C", "C", "C", "C"],
      "9.1": ["NC", "C", "NC", "C", "C", "C", "C"],
      "11.1": ["C", "C", "C", "NC", "NC", "C", "C"],
    },
  };
}

/** All four failed findings are eligible. Only two show a fault on a
 * locally failing page. The first is a source in two separate processes.
 * The stored gap list contradicts and repeats an established target. */
function sourceBoundaries(): ReportFixture {
  const shared = "a-page-shared-by-all-processes";
  const sample = SampleFileSchema.parse({
    project: { name: "Attribution", ruleset },
    pages: [shared, "one", "two", "review", "error"].map(minimalPage),
    processes: [
      { id: "first", name: "First", steps: [shared, "one", "review"] },
      { id: "second", name: "Second", steps: [shared, "two", "error"] },
      { id: "third", name: "Third", steps: [shared, "one"] },
    ],
  });
  const run = build(sample, ["1.1"], (_, i, id) => i !== 0 || id.startsWith(shared)
    ? { status: "passed" } : { status: "failed", observations: [id.split("/")[0]!] });
  const page = run.reduced[0]!.criterionOnPage.find(p => p.pageId === "review")!;
  page.status = "needs_review";
  page.reasons = ["cannot_tell"];
  for (const id of ["one", "two", "review"]) run.observations.push(observation(id, id + "/initial"));
  run.observations.push({
    ...observation("error", "error/initial"), outcome: "error", error: { kind: "check_error", message: "Synthetic" },
  });
  run.statements.notCovered.targetsNotExamined = [
    { targetId: "two/initial", reason: "target_not_established" },
    { targetId: "two/initial", reason: "expect_already_met" },
  ];
  return { run, letters: { "1.1": ["NC", "NC", "NC", "NC", "NC"] }, journey: "sources" };
}

/** Contradictory saved statements are accepted by C1–C8. Keep the
 * source rows, including a changed combined status with no process. */
function unassignedDifference(): ReportFixture {
  const { run, letters, ...markers } = processJourneys();
  const result = run.reduced[0]!.criterionOnPageInProcess.find(p => p.criterion === "8.5" && p.pageId === "compte")!;
  result.status = "failed";
  run.sample.processes[0]!.name = run.sample.processes[1]!.name = "Same";
  run.statements.covered.pagesExamined = ["notice", "notice"];
  run.statements.covered.targetsExamined = ["notice/initial", "notice/initial"];
  run.statements.notCovered.testsNotTested = [{ test: "8.5.1", targetId: "compte/initial", reason: "check_error" }];
  return {
    ...markers, run, journey: "unassigned",
    letters: { ...letters, "8.5": ["NC", "NC", "C", "C", "C", "NC", "C"] },
  };
}

function multipleGaps(): ReportFixture {
  const { run, letters } = taskJourneys();
  run.statements.notCovered.targetsNotExamined = [
    { targetId: "accueil/initial", reason: "expect_already_met" },
    { targetId: "accueil/initial", reason: "target_not_established" },
  ];
  return { run, letters, journey: "multiple" };
}

/** A synthetic list with K3's units and size. Every official question
 * appears on all three targets, with no individual results or decisions.
 * Include all statement reasons, exercising labels beyond the legend. */
export function workload(): ReportFixture {
  const run = build(SampleFileSchema.parse({
    project: { name: "Work list", ruleset },
    pages: [withState("horaires", "detail"), minimalPage("notice")],
  }));
  const { covered, notCovered } = run.statements;
  covered.pagesExamined = ["horaires", "notice"];
  covered.targetsExamined = ["horaires/initial", "horaires/detail", "notice/initial"];
  const others = NEEDS_REVIEW_REASONS.filter(r => r !== "assistive_tech_required");
  catalogue.flatMap(c => c.tests).forEach((test, i) => {
    for (const targetId of covered.targetsExamined) {
      if (i < 214) {
        const reason = (i >= 21 && i < 36) || i === 37 ? "assistive_tech_required" : others[i % others.length]!;
        notCovered.testsForReview.push({ test, targetId, reason });
      } else {
        const reason = NOT_TESTED_REASONS[i % NOT_TESTED_REASONS.length]!;
        notCovered.testsNotTested.push({ test, targetId, reason });
      }
    }
  });
  return { run, letters: {}, journey: "workload" };
}

export const reportRows: [string, () => ReportFixture][] = [
  ["qx259, qx260, qx265 (R1, R2, R7) escaped evidence, head markup and counts", hostileEvidence],
  ["qx261–264 (R3, R4) URLs, full sample, withheld paths and fills", hostileSample],
  ["qx266 (R12) warning fields, statuses, reasons, notRun, manifest and statements", warningsAndManifest],
  ["qx267 (R13) run path only in CLI success line", () => ({ run: build(simpleSample()), letters: {}, pathMarker: "qx267-path" })],
  ["qx268–269 (R16) process and observation chains", chains],
  ...[0, 1, 2].map((n): [string, () => ReportFixture] => [`qx270 (R20) ${n} entries per list`, () => statements(n)]),
  ["qx273 (R23) declared step outside the sample", missingStep],
  ["qx274 (R8, Q104) HTML controls and literal CSV text", unicode],
  ["Q107 repeated tasks, missing records, shared and unreached steps", taskJourneys],
  ["qx275–276 (Q107) eligible failures, process links and secondary evidence", processJourneys],
  ["Q107 attribute only observed local failures to the right processes", sourceBoundaries],
  ["Q107 saved differences without a process, duplicate names and coverage", unassignedDifference],
  ["Q107 unreached execution with multiple list entries", multipleGaps],
  ["Q107 all 258 questions across three targets and both work lists", workload],
];

/**
 * R21. No criteria or statement references. The only other saved fields
 * that can change are the target ids required by C8. Q107 also repeats the
 * name, page, state, target, process and document in specific named places.
 */
const pairSample = SampleFileSchema.parse({
  project: { name: "Pair", ruleset, regime: "none", reportLanguage: "en" },
  model: { enabled: false, allowAuthenticated: false, provider: "local", model: "small" },
  session: { storageState: "qx271-file" },
  viewport: { width: 321, height: 456 },
  absentKinds: ["contact"],
  services: [{ id: "service", name: "Service" }],
  processes: [{ id: "process", name: "Process", steps: ["home"] }],
  documents: [{ url: "https://example.invalid/doc", service: "service" }],
  safeQueryParams: ["query"],
  pages: [{
    ...minimalPage("home"), service: "service", authenticated: false,
    expect: { visible: "main", url: "https://example.invalid/before" },
    capture: { screenshots: false, mask: ["aside"] },
    states: [{
      id: "next", expect: { visible: "header", url: "https://example.invalid/after" },
      steps: [
        { navigate: "https://example.invalid/next" },
        { click: "https://example.invalid/button" },
        { fill: { locator: "input", value: "qx272-value" } },
        { press: { key: "Enter", locator: "button" } },
        { setViewport: { width: 222, height: 333 } },
      ],
    }],
  }],
});

const state = "pages.0.states.0";
const stateSlot = "s4-page[0]-state[0]";
const uses = (role: string, index: number, count: number) =>
  Array.from({ length: count }, (_, n) => `ref-${role}[${index}]-use[${n}]`);
// Each target appears in the page sheet heading and execution link.
const renamedTarget = (i: number) => [`s5-target[${i}]-id`, ...uses("target", i, 2)];
/** One replacement and its exact slots when process membership is stable. */
export const sampleChanges: [path: string, value: unknown, ...slots: string[]][] = [
  ["project.name", "Other", "s4-project-name", "s0-name"],
  ["project.ruleset", "other", "s4-project-ruleset"],
  ["project.regime", "to_confirm", "s4-project-regime"],
  ["project.reportLanguage", "fr", "s4-project-language"],
  ["model.enabled", true, "s4-model-enabled"],
  ["model.allowAuthenticated", true, "s4-model-allow-auth"],
  ["model.provider", "another", "s4-model-provider"],
  ["model.model", "large", "s4-model-model"],
  ["viewport.width", 322, "s4-viewport-w"],
  ["viewport.height", 457, "s4-viewport-h"],
  ["absentKinds.0", "help", "s4-absent[0]"],
  ["services.0.id", "sid", "s4-service[0]-id"],
  ["services.0.name", "Service 2", "s4-service[0]-name"],
  ["processes.0.id", "pid", "s4-process[0]-id"],
  ["processes.0.name", "Process 2", "s4-process[0]-name", ...uses("process", 0, 2)],
  ["processes.0.steps.0", "other", "s4-process[0]-step[0]", ...uses("outside", 0, 2)],
  ["documents.0.url", "https://example.invalid/other", "s4-document[0]-url", ...uses("document", 0, 1)],
  ["documents.0.service", "sid", "s4-document[0]-service"],
  // Map, summary, page heading, settings link and one sparse cell per criterion.
  ["pages.0.id", "other", "s4-page[0]-id", ...renamedTarget(0), ...renamedTarget(1), ...uses("page", 0, 4 + 106)],
  ["pages.0.url", "https://example.invalid/other", "s4-page[0]-url"],
  ["pages.0.kinds.0", "search", "s4-page[0]-kind[0]"],
  ["pages.0.service", "sid", "s4-page[0]-service"],
  ["pages.0.authenticated", true, "s4-page[0]-auth"],
  ["pages.0.expect.visible", "nav", "s4-page[0]-expect-visible"],
  ["pages.0.expect.url", "https://example.invalid/page", "s4-page[0]-expect-url"],
  ["pages.0.capture.screenshots", true, "s4-page[0]-capture-screenshots"],
  ["pages.0.capture.mask.0", "nav", "s4-page[0]-capture-mask[0]"],
  [state + ".id", "other", stateSlot + "-id", ...renamedTarget(1), ...uses("state", 1, 1)],
  [state + ".expect.visible", "h2", stateSlot + "-expect-visible"],
  [state + ".expect.url", "https://example.invalid/state", stateSlot + "-expect-url"],
  [state + ".steps.0.navigate", "https://example.invalid/there", stateSlot + "-step[0]-url"],
  [state + ".steps.1.click", "button", stateSlot + "-step[1]-locator"],
  [state + ".steps.2.fill.locator", "textarea", stateSlot + "-step[2]-locator"],
  [state + ".steps.3.press.key", "Space", stateSlot + "-step[3]-key"],
  [state + ".steps.3.press.locator", "a", stateSlot + "-step[3]-locator"],
  [state + ".steps.4.setViewport.width", 223, stateSlot + "-step[4]-w"],
  [state + ".steps.4.setViewport.height", 334, stateSlot + "-step[4]-h"],
  ["safeQueryParams.0", "other", "s4-safeparam[0]"],
  // Change only the action, keeping operand text. The operand slot and its fixed label change kind.
  [state + ".steps.1", { navigate: "https://example.invalid/button" }, stateSlot + "-step[1]-action"],
  ["session.storageState", "qx271-other"],
  [state + ".steps.2.fill.value", "qx272-other"],
  ["session.storageState", undefined],
];

export function pairFixture(path?: string, value?: unknown, outside = false): ReportFixture {
  const sample = structuredClone(pairSample);
  if (outside) sample.processes[0]!.steps = ["outside"];
  if (path !== undefined) {
    const keys = path.split(".");
    const key = keys.pop()!;
    const record = keys.reduce<Record<string, any>>((at, k) => at[k], sample);
    if (!Object.hasOwn(record, key) || record[key] === value) throw new Error("Missing or unchanged input " + path);
    if (value === undefined) delete record[key];
    else record[key] = value;
  }
  const run = build(SampleFileSchema.parse(sample));
  const withheld = ["qx271-file", "qx271-other", "qx272-value", "qx272-other"].filter((m) => JSON.stringify(run).includes(m));
  return { run, letters: {}, withheld };
}
