/**
 * The privacy harness's own catalogue reader and C1 to C8 checker (privacy
 * design 5.4, "Two kinds of fixture"; report structure section 0).
 *
 * Written from the structure's rules, never from the reporter's code: this
 * module imports nothing from `src/report/`. It reads the vendored criteria
 * file itself, and checks a run (already schema-valid, as plain data) against
 * the eight rules in order, returning the first one that fails.
 *
 * Readings taken where the structure's words allow two (reported as
 * questions, not decided here):
 * - C3's "each level-1 entry's target is in the `targets` of the level-2
 *   entry for its criterion and page" is applied when that level-2 entry
 *   exists; a missing level-2 entry is C7's "which must exist".
 * - C8's "exactly" compares ordered lists (declared order, sample order,
 *   order of first appearance), as the reducer writes them.
 * - C1's "every criterion id in `reduced`" covers the four levels.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";

export type Rule = "C1" | "C2" | "C3" | "C4" | "C5" | "C6" | "C7" | "C8";

export interface HarnessCriterion {
  readonly id: string;
  /** The French title exactly as published. */
  readonly title: string;
  readonly tests: readonly string[];
}

const CRITERES = join(import.meta.dirname, "..", "..", "src", "rulesets", "rgaa-4.1.2", "official", "criteres.json");

/** The catalogue, read here from the vendored file: `topics[t].criteria[c].criterium`, numbered from 1. */
export function readHarnessCatalogue(): HarnessCriterion[] {
  const data = JSON.parse(readFileSync(CRITERES, "utf8")) as {
    topics: { number: number; criteria: { criterium: { number: number; title: string; tests: Record<string, unknown> } }[] }[];
  };
  const out: HarnessCriterion[] = [];
  for (const topic of data.topics) {
    for (const { criterium } of topic.criteria) {
      const id = `${topic.number}.${criterium.number}`;
      out.push({ id, title: criterium.title, tests: Object.keys(criterium.tests).map((n) => `${id}.${n}`) });
    }
  }
  return out;
}

/**
 * G5 (a), written here independently: each Markdown link whose target is a
 * fragment, `[text](#anchor)`, becomes `text`. Everything else is unchanged.
 */
export function titleAfterG5(title: string): string {
  let out = "";
  let i = 0;
  while (i < title.length) {
    if (title[i] === "[") {
      const close = title.indexOf("]", i + 1);
      if (close !== -1 && title.startsWith("(#", close + 1)) {
        const end = title.indexOf(")", close + 2);
        const inner = title.slice(i + 1, close);
        if (end !== -1 && !inner.includes("[")) {
          out += inner;
          i = end + 1;
          continue;
        }
      }
    }
    out += title[i];
    i += 1;
  }
  return out;
}

type Any = Record<string, any>;

const pageOf = (targetId: string): string => targetId.slice(0, targetId.indexOf("/"));
const key = (...parts: string[]): string => parts.join("\u0000");
const duplicated = (values: string[]): boolean => new Set(values).size !== values.length;
const sameList = (a: readonly string[], b: readonly string[]): boolean => a.length === b.length && a.every((v, i) => v === b[i]);

/** Every target id the run names outside `targets` itself (C3's list). */
function referencedTargets(run: Any): string[] {
  const out: string[] = [];
  for (const r of run.reduced) {
    for (const e of r.criterionOnTarget) out.push(e.targetId);
    for (const e of r.criterionOnPage) out.push(...e.targets);
  }
  for (const f of run.findings) out.push(f.targetId);
  for (const o of run.observations) out.push(o.targetId);
  const { covered, notCovered } = run.statements;
  out.push(...covered.targetsExamined);
  for (const e of notCovered.testsForReview) out.push(e.targetId);
  for (const e of notCovered.testsNotTested) out.push(e.targetId);
  for (const e of notCovered.targetsNotExamined) out.push(e.targetId);
  return out;
}

/** The first rule of C1 to C8 that the run breaks, or `undefined` when it passes all eight. */
export function firstFailingRule(run: Any, catalogue: readonly HarnessCriterion[]): Rule | undefined {
  const criteria = new Map(catalogue.map((c) => [c.id, c]));
  const criterionOfTest = new Map(catalogue.flatMap((c) => c.tests.map((t) => [t, c.id] as const)));
  const samplePages = new Set<string>(run.sample.pages.map((p: Any) => p.id));
  const processes: Any[] = run.sample.processes ?? [];
  const declaredSteps = new Set<string>(processes.flatMap((p) => p.steps));
  const levels = (r: Any) => [r.criterionOnTarget, r.criterionOnPage, r.criterionOnPageInProcess, r.criterionOnSample] as Any[][];

  // C1. Catalogue.
  const testsNamed: string[] = [
    ...run.findings.map((f: Any) => f.test),
    ...run.reduced.flatMap((r: Any) => r.criterionOnTarget.flatMap((e: Any) => e.tests)),
    ...run.statements.notCovered.testsForReview.map((e: Any) => e.test),
    ...run.statements.notCovered.testsNotTested.map((e: Any) => e.test),
  ];
  const criteriaNamed: string[] = run.reduced.flatMap((r: Any) => levels(r).flatMap((l) => l.map((e) => e.criterion)));
  if (criteriaNamed.some((c) => !criteria.has(c)) || testsNamed.some((t) => !criterionOfTest.has(t))) return "C1";

  // C2. One record per identity.
  if (run.reduced.length !== 1) return "C2";
  const r: Any = run.reduced[0];
  if (
    duplicated(run.targets.map((t: Any) => t.targetId)) ||
    duplicated(r.criterionOnTarget.map((e: Any) => key(e.criterion, e.targetId))) ||
    duplicated(r.criterionOnPage.map((e: Any) => key(e.criterion, e.pageId))) ||
    duplicated(r.criterionOnPageInProcess.map((e: Any) => key(e.criterion, e.pageId))) ||
    duplicated(run.findings.map((f: Any) => key(f.ruleset, f.test, f.targetId))) ||
    duplicated(run.observations.map((o: Any) => o.id))
  ) {
    return "C2";
  }

  // C3. A target in its page.
  const records = new Set<string>(run.targets.map((t: Any) => t.targetId));
  if (referencedTargets(run).some((t) => !records.has(t) || !samplePages.has(pageOf(t)))) return "C3";
  const level2 = new Map<string, Any>(r.criterionOnPage.map((e: Any) => [key(e.criterion, e.pageId), e]));
  if (r.criterionOnPage.some((e: Any) => e.targets.some((t: string) => pageOf(t) !== e.pageId))) return "C3";
  for (const e of r.criterionOnTarget) {
    const l2 = level2.get(key(e.criterion, pageOf(e.targetId)));
    if (l2 !== undefined && !l2.targets.includes(e.targetId)) return "C3";
  }

  // C4. A test in its criterion.
  for (const e of r.criterionOnTarget) {
    if (e.tests.some((t: string) => criterionOfTest.get(t) !== e.criterion)) return "C4";
  }

  // C5. An observation on its finding's target.
  const observations = new Map<string, Any>(run.observations.map((o: Any) => [o.id, o]));
  for (const f of run.findings) {
    for (const id of f.observations) {
      const o = observations.get(id);
      if (o === undefined || o.targetId !== f.targetId) return "C5";
    }
  }

  // C6. Pages and process steps.
  const processIds = new Set<string>(processes.map((p) => p.id));
  if (r.criterionOnPage.some((e: Any) => !samplePages.has(e.pageId))) return "C6";
  for (const e of r.criterionOnPageInProcess) {
    if (!samplePages.has(e.pageId)) return "C6";
    if (e.processes.some((p: string) => !processIds.has(p))) return "C6";
    const known = (id: string) => samplePages.has(id) || declaredSteps.has(id);
    if (e.pages.some((p: string) => !known(p)) || e.missingSteps.some((p: string) => !known(p))) return "C6";
    if (e.missingSteps.some((p: string) => !e.pages.includes(p))) return "C6";
  }

  // C7. The chain matches in both directions.
  const level1 = new Map<string, Any>(r.criterionOnTarget.map((e: Any) => [key(e.criterion, e.targetId), e]));
  const findingKeys = new Set<string>(run.findings.map((f: Any) => key(f.test, f.targetId)));
  for (const f of run.findings) {
    const l1 = level1.get(key(criterionOfTest.get(f.test) ?? "", f.targetId));
    if (l1 === undefined || !l1.tests.includes(f.test)) return "C7";
  }
  for (const e of r.criterionOnTarget) {
    if (e.tests.some((t: string) => !findingKeys.has(key(t, e.targetId)))) return "C7";
    const l2 = level2.get(key(e.criterion, pageOf(e.targetId)));
    if (l2 === undefined || !l2.targets.includes(e.targetId)) return "C7";
  }
  for (const e of r.criterionOnPage) {
    if (e.targets.some((t: string) => !level1.has(key(e.criterion, t)))) return "C7";
  }
  const level3Keys = new Set<string>(r.criterionOnPageInProcess.map((e: Any) => key(e.criterion, e.pageId)));
  if (r.criterionOnPageInProcess.some((e: Any) => !level2.has(key(e.criterion, e.pageId)))) return "C7";
  if (r.criterionOnPage.some((e: Any) => !level3Keys.has(key(e.criterion, e.pageId)))) return "C7";

  // C8. States and process membership against the owning page.
  const declaredOf = new Map<string, string[]>(
    run.sample.pages.map((p: Any) => [p.id, [`${p.id}/initial`, ...(p.states ?? []).map((s: Any) => `${p.id}/${s.id}`)]]),
  );
  const declared = new Set<string>([...declaredOf.values()].flat());
  if ([...run.targets.map((t: Any) => t.targetId), ...referencedTargets(run)].some((t) => !declared.has(t))) return "C8";
  for (const t of declared) {
    if (run.targets.filter((x: Any) => x.targetId === t).length !== 1) return "C8";
  }
  for (const e of r.criterionOnPage) {
    if (!sameList(e.targets, declaredOf.get(e.pageId) ?? [])) return "C8";
  }
  const established = new Map<string, boolean>(run.targets.map((t: Any) => [t.targetId, t.established]));
  for (const e of r.criterionOnPageInProcess) {
    const owning = processes.filter((p) => p.steps.includes(e.pageId));
    if (!sameList(e.processes, owning.map((p) => p.id))) return "C8";
    const pages = owning.length === 0 ? [e.pageId] : [...new Set<string>(owning.flatMap((p) => p.steps))];
    const missing = owning.length === 0 ? [] : pages.filter((s) => !samplePages.has(s) || established.get(`${s}/initial`) !== true);
    if (!sameList(e.pages, pages) || !sameList(e.missingSteps, missing)) return "C8";
  }
  return undefined;
}
