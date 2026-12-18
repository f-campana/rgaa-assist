/**
 * The consistency rules C1 to C8 (report structure section 0; Q99, Q100).
 *
 * The run schema checks each record, not how records refer to each other. A
 * schema-valid, version-matched run is checked here against the catalogue and
 * against itself, rule by rule in order C1 to C8, and the first rule that
 * fails is the one refused (review 7, point 4). The refusal names the rule and
 * quotes no `run.json` text (`refusal.ts`).
 *
 * Nothing here derives a status or recomputes a result: the rules compare
 * records with each other, with the catalogue and with the sample, as the
 * shared reducer (`src/rulesets/shared/reduce.ts`) builds them.
 */
import { INITIAL_STATE_ID } from "../schema/common.ts";
import type { RunFile } from "../schema/run.ts";
import type { Catalogue } from "./catalogue.ts";
import type { ConsistencyCheck } from "./input.ts";
import { refuse, type Refusal } from "./refusal.ts";

type Rule = (run: RunFile, catalogue: Catalogue) => boolean;

/** The page part of a target id, or `undefined` when it has none (the schema already requires one). */
function pageOf(targetId: string): string | undefined {
  const i = targetId.indexOf("/");
  return i < 0 ? undefined : targetId.slice(0, i);
}

const key = (...parts: readonly string[]): string => parts.join("\u0000");

function hasDuplicate(values: readonly string[]): boolean {
  return new Set(values).size !== values.length;
}

function sameList(a: readonly string[], b: readonly string[]): boolean {
  return a.length === b.length && a.every((v, i) => v === b[i]);
}

/** Every target id the run names outside `targets`: levels 1 and 2, findings, observations, statements. */
function referencedTargetIds(run: RunFile): string[] {
  const ids: string[] = [];
  for (const r of run.reduced) {
    for (const l1 of r.criterionOnTarget) ids.push(l1.targetId);
    for (const l2 of r.criterionOnPage) ids.push(...l2.targets);
  }
  for (const f of run.findings) ids.push(f.targetId);
  for (const o of run.observations) ids.push(o.targetId);
  const { covered, notCovered } = run.statements;
  ids.push(...covered.targetsExamined);
  for (const t of notCovered.testsForReview) ids.push(t.targetId);
  for (const t of notCovered.testsNotTested) ids.push(t.targetId);
  for (const t of notCovered.targetsNotExamined) ids.push(t.targetId);
  return ids;
}

/** C1. Catalogue: every criterion id in `reduced`, and every test id in findings, level-1 `tests` and the statements' lists. */
const c1: Rule = (run, catalogue) => {
  const criteria = new Set(catalogue.criteria.map((c) => c.id));
  const tests = new Set(catalogue.criteria.flatMap((c) => c.tests));
  for (const r of run.reduced) {
    const levels = [r.criterionOnTarget, r.criterionOnPage, r.criterionOnPageInProcess, r.criterionOnSample];
    for (const level of levels) for (const e of level) if (!criteria.has(e.criterion)) return false;
    for (const l1 of r.criterionOnTarget) for (const t of l1.tests) if (!tests.has(t)) return false;
  }
  for (const f of run.findings) if (!tests.has(f.test)) return false;
  for (const t of run.statements.notCovered.testsForReview) if (!tests.has(t.test)) return false;
  for (const t of run.statements.notCovered.testsNotTested) if (!tests.has(t.test)) return false;
  return true;
};

/** C2. One record per identity, and exactly one `reduced` entry for the catalogue's ruleset. */
const c2: Rule = (run, catalogue) => {
  if (run.reduced.length !== 1) return false;
  const r = run.reduced[0];
  if (r === undefined || r.ruleset !== catalogue.rulesetId) return false;
  if (hasDuplicate(run.targets.map((t) => t.targetId))) return false;
  if (hasDuplicate(r.criterionOnTarget.map((e) => key(e.criterion, e.targetId)))) return false;
  if (hasDuplicate(r.criterionOnPage.map((e) => key(e.criterion, e.pageId)))) return false;
  if (hasDuplicate(r.criterionOnPageInProcess.map((e) => key(e.criterion, e.pageId)))) return false;
  if (hasDuplicate(run.findings.map((f) => key(f.ruleset, f.test, f.targetId)))) return false;
  if (hasDuplicate(run.observations.map((o) => o.id))) return false;
  return true;
};

/** C3. A target in its page. */
const c3: Rule = (run) => {
  const records = new Set(run.targets.map((t) => t.targetId));
  const pages = new Set(run.sample.pages.map((p) => p.id));
  for (const id of referencedTargetIds(run)) {
    const page = pageOf(id);
    if (!records.has(id) || page === undefined || !pages.has(page)) return false;
  }
  for (const r of run.reduced) {
    const level2 = new Map(r.criterionOnPage.map((e) => [key(e.criterion, e.pageId), e]));
    for (const l2 of r.criterionOnPage) {
      if (l2.targets.some((t) => pageOf(t) !== l2.pageId)) return false;
    }
    for (const l1 of r.criterionOnTarget) {
      // Applies where that level-2 entry exists; C7 requires that it exists.
      const l2 = level2.get(key(l1.criterion, pageOf(l1.targetId) ?? ""));
      if (l2 !== undefined && !l2.targets.includes(l1.targetId)) return false;
    }
  }
  return true;
};

/** C4. A test in its criterion: each level-1 entry's `tests` are tests of its own criterion. */
const c4: Rule = (run, catalogue) => {
  const testsOf = new Map(catalogue.criteria.map((c) => [c.id, new Set(c.tests)]));
  for (const r of run.reduced) {
    for (const l1 of r.criterionOnTarget) {
      const own = testsOf.get(l1.criterion);
      if (own === undefined || l1.tests.some((t) => !own.has(t))) return false;
    }
  }
  return true;
};

/** C5. Every id in a finding's `observations` names an observation on the finding's target. */
const c5: Rule = (run) => {
  const targetOf = new Map(run.observations.map((o) => [o.id, o.targetId]));
  for (const f of run.findings) {
    for (const id of f.observations) if (targetOf.get(id) !== f.targetId) return false;
  }
  return true;
};

/** C6. Pages and process steps. */
const c6: Rule = (run) => {
  const pages = new Set(run.sample.pages.map((p) => p.id));
  const processes = new Set(run.sample.processes.map((p) => p.id));
  const steps = new Set(run.sample.processes.flatMap((p) => p.steps));
  const pageOrStep = (id: string) => pages.has(id) || steps.has(id);
  for (const r of run.reduced) {
    for (const l2 of r.criterionOnPage) if (!pages.has(l2.pageId)) return false;
    for (const l3 of r.criterionOnPageInProcess) {
      if (!pages.has(l3.pageId)) return false;
      if (l3.processes.some((p) => !processes.has(p))) return false;
      if (!l3.pages.every(pageOrStep) || !l3.missingSteps.every(pageOrStep)) return false;
      if (l3.missingSteps.some((s) => !l3.pages.includes(s))) return false;
    }
  }
  return true;
};

/** C7. The chain matches in both directions, within the one `reduced` entry. */
const c7: Rule = (run, catalogue) => {
  const r = run.reduced[0];
  if (r === undefined) return false;
  const criterionOfTest = new Map(catalogue.criteria.flatMap((c) => c.tests.map((t) => [t, c.id] as const)));
  const level1 = new Map(r.criterionOnTarget.map((e) => [key(e.criterion, e.targetId), e]));
  const level2 = new Map(r.criterionOnPage.map((e) => [key(e.criterion, e.pageId), e]));
  const level3 = new Set(r.criterionOnPageInProcess.map((e) => key(e.criterion, e.pageId)));
  const findings = new Set(run.findings.filter((f) => f.ruleset === r.ruleset).map((f) => key(f.test, f.targetId)));

  for (const f of run.findings) {
    const criterion = criterionOfTest.get(f.test);
    const l1 = criterion === undefined ? undefined : level1.get(key(criterion, f.targetId));
    if (l1 === undefined || !l1.tests.includes(f.test)) return false;
  }
  for (const l1 of r.criterionOnTarget) {
    if (l1.tests.some((t) => !findings.has(key(t, l1.targetId)))) return false;
    const l2 = level2.get(key(l1.criterion, pageOf(l1.targetId) ?? ""));
    if (l2 === undefined || !l2.targets.includes(l1.targetId)) return false;
  }
  for (const l2 of r.criterionOnPage) {
    if (l2.targets.some((t) => !level1.has(key(l2.criterion, t)))) return false;
    if (!level3.has(key(l2.criterion, l2.pageId))) return false;
  }
  for (const l3 of r.criterionOnPageInProcess) {
    if (!level2.has(key(l3.criterion, l3.pageId))) return false;
  }
  return true;
};

/** C8. States and process membership against the owning page, as the reducer builds them. */
const c8: Rule = (run) => {
  const { sample } = run;
  const pageIds = new Set(sample.pages.map((p) => p.id));
  const declaredOf = new Map(
    sample.pages.map((p) => [p.id, [`${p.id}/${INITIAL_STATE_ID}`, ...p.states.map((s) => `${p.id}/${s.id}`)]]),
  );
  const declared = new Set([...declaredOf.values()].flat());

  for (const id of [...run.targets.map((t) => t.targetId), ...referencedTargetIds(run)]) {
    if (!declared.has(id)) return false;
  }
  for (const id of declared) {
    if (run.targets.filter((t) => t.targetId === id).length !== 1) return false;
  }
  const established = new Map(run.targets.map((t) => [t.targetId, t.established]));

  for (const r of run.reduced) {
    for (const l2 of r.criterionOnPage) {
      if (!sameList(l2.targets, declaredOf.get(l2.pageId) ?? [])) return false;
    }
    for (const l3 of r.criterionOnPageInProcess) {
      const processes = sample.processes.filter((p) => p.steps.includes(l3.pageId));
      if (!sameList(l3.processes, processes.map((p) => p.id))) return false;
      if (processes.length === 0) {
        if (!sameList(l3.pages, [l3.pageId]) || l3.missingSteps.length !== 0) return false;
        continue;
      }
      const pages = [...new Set(processes.flatMap((p) => p.steps))];
      if (!sameList(l3.pages, pages)) return false;
      const missing = pages.filter(
        (step) => !pageIds.has(step) || established.get(`${step}/${INITIAL_STATE_ID}`) !== true,
      );
      if (!sameList(l3.missingSteps, missing)) return false;
    }
  }
  return true;
};

const RULES = [
  ["consistency_c1", c1],
  ["consistency_c2", c2],
  ["consistency_c3", c3],
  ["consistency_c4", c4],
  ["consistency_c5", c5],
  ["consistency_c6", c6],
  ["consistency_c7", c7],
  ["consistency_c8", c8],
] as const;

/**
 * C1 to C8 in order; the refusal of the first failing rule, or `undefined`
 * when the run passes all eight.
 */
export const checkConsistency: ConsistencyCheck = (run, catalogue): Refusal | undefined => {
  for (const [code, rule] of RULES) {
    if (!rule(run, catalogue)) return refuse(code);
  }
  return undefined;
};
