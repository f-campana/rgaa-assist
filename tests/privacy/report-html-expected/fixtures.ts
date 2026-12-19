/**
 * Fixture relations for H2. Read identities in their own source arrays.
 * Nothing here consumes a DOM, a renderer index, a report slot registry,
 * or a reporter catalogue. C1–C8 have already been established for these runs.
 */
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { RunFile } from "../../../src/schema/run.ts";
import type { Reason } from "../../../src/schema/common.ts";
import { readHarnessCatalogue, titleAfterG5 } from "../report-consistency.ts";

// DINUM's vendored RGAA 4.1.2 file, as pinned in official/SOURCE.md. Use the
// existing independent order for criteria AND tests. Match the questions by
// their official numbers, so array positions cannot silently rename a test.
interface Topic {
  number: number;
  topic: string;
  criteria: { criterium: { number: number; tests: Record<string, string[]> } }[];
}
const bytes = readFileSync(join(import.meta.dirname, "../../../src/rulesets/rgaa-4.1.2/official/criteres.json"));
if (createHash("sha256").update(bytes).digest("hex") !== "25f71c18150d15514253badd883d0c62e329bc3928814779dc4b41497002a13a") {
  throw new Error("H2 catalogue does not match the pinned RGAA file");
}
const { topics }: { topics: Topic[] } = JSON.parse(bytes.toString("utf8"));
export const themes = topics.map(({ number, topic }, i) => ({ number, name: topic, i }));
export const catalogue = readHarnessCatalogue().map((entry, i) => ({
  ...entry, i, title: titleAfterG5(entry.title),
  theme: themes.find(t => entry.id.startsWith(t.number + "."))!,
}));
type Criterion = typeof catalogue[number];
const questions = catalogue.flatMap(criterion => criterion.tests.map(id => ({ id, criterion })))
  .map(({ id, criterion }, i) => {
    const [theme, c, test] = id.split(".").map(Number);
    const topic = topics.find(row => row.number === theme)!;
    const source = topic.criteria.find(row => row.criterium.number === c)!.criterium;
    const lines = source.tests[String(test)];
    if (!lines?.length) throw new Error("H2 expected the published question");
    return { id, criterion, i, lines: lines.map(line => titleAfterG5(line).split("`")) };
  });
if (themes.length !== 13 || catalogue.length !== 106 || questions.length !== 258) {
  throw new Error("H2 unexpected catalogue dimensions");
}
const byTest = new Map(questions.map(q => [q.id, q]));
export type Question = typeof questions[number];
export type Page = { id: string; i: number };
export const pageId = (page: Page) => "page-" + page.i;
export const cellId = (criterion: Criterion, page: Page) => `s6-i[${criterion.i}]-j[${page.i}]`;

// Every occurrence in each list has an identity, even when two records
// have identical fields. Use source order to disambiguate their returns.
export const shortReasons = {
  assistive_tech_required: ["Lecteur d’écran et autres aides techniques", "Screen reader and other assistive technology"],
  no_check: ["Tests sans vérification automatique", "Tests without automated checks"],
  not_enabled: ["Décision automatique désactivée", "Automatic decisions disabled"],
  judgment_required: ["Appréciation humaine", "Human judgement"],
  alternative_unresolved: ["Exigence à clarifier", "Unresolved requirement"],
  cannot_tell: ["Vérification sans conclusion", "Inconclusive check"],
  checks_disagree: ["Vérifications contradictoires", "Conflicting checks"],
  prerequisite_unmet: ["Prérequis manquant", "Missing prerequisite"],
  model_disabled: ["Modèle désactivé", "Model disabled"],
  target_not_established: ["Cible non atteinte", "Unreached target"],
  expect_already_met: ["État déjà atteint", "State already present"],
  check_error: ["Erreur de vérification", "Check error"],
  missing_observation: ["Observation manquante", "Missing observation"],
  scope_unreadable: ["Contenu inaccessible à l’outil", "Content unreadable by the tool"],
} as const satisfies Record<Reason, readonly [string, string]>;

export const unique = <T>(items: T[]) => [...new Set(items)];
export type WorkList = "manual" | "untested";
type SavedTasks = RunFile["statements"]["notCovered"];
export type Process = RunFile["sample"]["processes"][number] & { i: number };

export function project(run: RunFile) {
  const { criterionOnPage, criterionOnPageInProcess, criterionOnTarget, ruleset } = run.reduced[0]!;
  const { testsForReview, testsNotTested, targetsNotExamined } = run.statements.notCovered;
  const pages = run.sample.pages.map(({ id }, i) => ({ id, i }));
  const processes = run.sample.processes.map((process, i) => ({ ...process, i }));
  const pageFor = (id: string) => pages.find(page => page.id === id);
  const owningProcesses = (id: string) => processes.filter(p => p.steps.includes(id));
  const outside = unique(processes.flatMap(p => p.steps)).filter(step => !pageFor(step));
  const executions = run.targets.map((target, i) => ({
    ...target, i, page: pages.find(p => target.targetId.startsWith(p.id + "/"))!,
    gaps: targetsNotExamined.flatMap((gap, i) => gap.targetId === target.targetId ? [i] : []),
  }));
  const executionFor = (id: string) => executions.find(t => t.targetId === id)!;
  // Lists and execution facts are independent. Compare the multiset, then
  // preserve the stated order, duplicates and reasons of the saved list.
  const mismatch = executions.some(t => t.gaps.length !== (t.established ? 0 : 1));
  const unreachedTasks = testsNotTested.filter(task => !executionFor(task.targetId).established);
  const unreachedTargets = unique(unreachedTasks.map(task => task.targetId)).length;

  // A page/result pair admits an S7 chain. Eligible chains select findings
  // and observations by membership in the saved lists, in source-file order.
  // This includes shared observations once per admitted finding, and excludes
  // orphans and anything attached only to an ineligible page/result pair.
  const cells = criterionOnPage.map((local, p) => {
    const c = criterionOnPageInProcess.findIndex(x => x.pageId === local.pageId && x.criterion === local.criterion);
    const joint = criterionOnPageInProcess[c]!;
    const page = pageFor(local.pageId)!;
    const criterion = catalogue.find(row => row.id === local.criterion)!;
    const block = `s7-r[0]-p[${p}]`;
    const eligible = [local.status, joint.status].some(status => status === "failed" || status === "needs_review");
    const targets = eligible ? criterionOnTarget.flatMap((record, t) => {
      if (record.criterion !== local.criterion || !local.targets.includes(record.targetId)) return [];
      const path = `${block}-t[${t}]`;
      const target = executionFor(record.targetId);
      const findings = run.findings.flatMap((finding, f) => {
        if (finding.ruleset !== ruleset || finding.targetId !== target.targetId || !record.tests.includes(finding.test)) return [];
        const observations = run.observations.flatMap((observation, o) =>
          finding.observations.includes(observation.id) ? [{ observation, o }] : []);
        return [{ finding, f, target, question: byTest.get(finding.test)!, observations, path: `${path}-f[${f}]` }];
      });
      return [{ path, target, record, findings }];
    }) : [];
    return { page, criterion, p, c, local, joint, block, eligible, targets };
  });
  const result = (criterion: Criterion, page: Page) => cells.find(c => c.criterion === criterion && c.page === page);
  const admitted = cells.flatMap(cell => cell.targets.flatMap(target => target.findings));
  const failed = admitted.filter(r => r.finding.status === "failed").sort((a, b) => a.f - b.f);
  // Assign IDs by first occurrence, then order the groups by sample page
  // and catalogue criterion. The states within a group remain in file order.
  const faults = failed.flatMap((first, index) => {
    const { question, target: { page } } = first;
    const same = (r: typeof first) => r.target.page === page && r.question === question;
    return index === failed.findIndex(same) ? [{ page, question, records: failed.filter(same) }] : [];
  }).map((group, i) => ({ ...group, id: "fault-" + i }))
    .sort((a, b) => a.page.i - b.page.i || a.question.criterion.i - b.question.criterion.i);

  // The combined outcome belongs to one L3 record. The process-specific
  // navigation requires an observed local failure and a named common process.
  // Local navigation still lists a failed finding without an observation.
  const observed = faults.filter(fault =>
    result(fault.question.criterion, fault.page)?.local.status === "failed" &&
    fault.records.some(record => record.observations.some(o => o.observation.outcome === "fault")));
  const sources = (cell: typeof cells[number]) =>
    cell.joint.status !== "failed" || !cell.joint.processes.length ? [] : observed.filter(fault =>
      fault.question.criterion === cell.criterion && cell.joint.pages.includes(fault.page.id));
  const affected = cells.filter(cell => cell.local.status !== "failed" && sources(cell).length)
    .sort((a, b) => a.c - b.c);
  const related = (page: Page, process: Process) => affected
    .filter(cell => cell.page === page && cell.joint.processes.includes(process.id))
    .flatMap(cell => sources(cell).filter(fault => process.steps.includes(fault.page.id)));
  const impacted = (fault: typeof faults[number]) =>
    affected.filter(cell => sources(cell).includes(fault)).map(cell => cell.page);

  function occurrences(list: WorkList, entries: SavedTasks["testsForReview"] | SavedTasks["testsNotTested"]) {
    return entries.map(({ test, targetId, reason }, i) => {
      const question = byTest.get(test)!;
      const target = executionFor(targetId);
      const record = admitted.find(r => r.target === target && r.question === question);
      const id = `s1-${list === "manual" ? "review" : "nottested"}[${i}]`;
      return { list, question, target, reason, id, record, destination: record?.path ?? cellId(question.criterion, target.page) };
    });
  }
  const tasks = [...occurrences("manual", testsForReview), ...occurrences("untested", testsNotTested)];
  const groups = (["manual", "untested"] as const).flatMap(list => {
    const entries = tasks.filter(task => task.list === list);
    const reasons = (Object.keys(shortReasons) as Reason[]).filter(code => entries.some(t => t.reason === code));
    return reasons.map((reason, i) => {
      const id = (list === "manual" ? "review-" : "untested-") + i;
      const members = entries.filter(t => t.reason === reason);
      const targets = unique(members.map(t => t.target)).map((target, j) => ({
        id: `${id}-target-${j}`, target, items: members.filter(t => t.target === target),
      }));
      return { list, id, reason, members, targets };
    });
  });
  return {
    run, pages, processes, pageFor, owningProcesses, outside, executions, executionFor,
    mismatch, unreachedTasks, unreachedTargets, cells, result, admitted, faults, tasks, groups,
    sources, related, impacted, sessions: executions.filter(t => t.sessionLoaded).length,
  };
}

export type Fixture = ReturnType<typeof project>;
export type Cell = Fixture["cells"][number];
export type RecordDetail = Fixture["admitted"][number];
export type Fault = Fixture["faults"][number];
export type Task = Fixture["tasks"][number];
export type Group = Fixture["groups"][number];
export type Target = Fixture["executions"][number];

/** In first-seen L2 order. The shared letter NT does not imply the same result. */
export function changesByOutcome(cells: Cell[]) {
  const groups: {
    local: Cell["local"]["status"]; joint: Cell["joint"]["status"]; inProcess: boolean; cells: Cell[];
  }[] = [];
  for (const cell of cells) {
    const local = cell.local.status;
    const joint = cell.joint.status;
    if (local === joint) continue;
    const inProcess = cell.joint.processes.length > 0;
    const group = groups.find(g => g.local === local && g.joint === joint && g.inProcess === inProcess);
    if (group) group.cells.push(cell);
    else groups.push({ local, joint, inProcess, cells: [cell] });
  }
  return groups;
}
