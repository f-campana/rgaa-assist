/** Navigation for an accepted run (C1–C8). Every index points back to its
 * original array. All statuses come directly from the file. */
import type { Status } from "../schema/common.ts";
import type { CriterionOnPage, Finding, RunFile } from "../schema/run.ts";
import type { Catalogue } from "./catalogue.ts";

export type Process = RunFile["sample"]["processes"][number];
export type At<T> = { readonly item: T; readonly index: number };

export function groupBy<T, K>(rows: readonly T[], key: (row: T) => K): Map<K, T[]> {
  const groups = new Map<K, T[]>();
  for (const row of rows) {
    const id = key(row);
    const group = groups.get(id);
    if (group) group.push(row);
    else groups.set(id, [row]);
  }
  return groups;
}

function indexed<T>(rows: readonly T[], key: (row: T) => string): Map<string, At<T>> {
  return new Map(rows.map((item, index) => [key(item), { item, index }]));
}

/** A level can repeat an id. Display each referenced record once per owner,
 * in the order of the records, regardless of the ordering of the links. */
export function ordered<T>(ids: readonly string[], lookup: ReadonlyMap<string, At<T>>): At<T>[] {
  return Array.from(new Set(ids), id => lookup.get(id)!).sort((a, b) => a.index - b.index);
}

// Neither official test and criterion ids nor status names can contain "/".
export const key = (id: string, place: string) => `${id}/${place}`;
export const pageOf = (target: string) => target.slice(0, target.indexOf("/"));
export const criterionOf = (test: string) => test.slice(0, test.lastIndexOf("."));
export const themeOf = (id: string) => Number(id.split(".")[0]);
const opensDetail = (status: Status | undefined) => status === "failed" || status === "needs_review";

export function reportIndex(run: RunFile, catalogue: Catalogue) {
  const { pages, processes } = run.sample;
  const reduced = run.reduced[0]!;
  const pageIndex = indexed(pages, p => p.id);
  const targetIndex = indexed(run.targets, t => t.targetId);
  const criterionIndex = indexed(catalogue.criteria, c => c.id);
  const testIndex = indexed(catalogue.criteria.flatMap(c => c.tests), id => id);
  const processIndex = indexed(processes, p => p.id);
  const processNames = groupBy(processes, p => p.name);
  const steps = [...new Set(processes.flatMap(p => p.steps))];
  const outside = indexed(steps.filter(s => !pageIndex.has(s)), s => s);
  const memberships = groupBy(processes.flatMap(proc =>
    [...new Set(proc.steps)].map(step => ({ step, proc }))), x => x.step);
  const processesFor = (id: string) => (memberships.get(id) ?? []).map(x => x.proc);
  const pageTargets = groupBy(run.targets, t => pageOf(t.targetId));
  const targets = indexed(reduced.criterionOnTarget, t => key(t.criterion, t.targetId));
  const local = indexed(reduced.criterionOnPage, p => key(p.criterion, p.pageId));
  const combined = indexed(reduced.criterionOnPageInProcess, p => key(p.criterion, p.pageId));
  const findings = indexed(run.findings, f => key(f.test, f.targetId));
  const observations = indexed(run.observations, o => o.id);

  const hasDetail = (criterion: string, page: string) => {
    const id = key(criterion, page);
    return opensDetail(local.get(id)?.item.status) || opensDetail(combined.get(id)?.item.status);
  };
  const pageId = (id: string) => `page-${pageIndex.get(id)!.index}`;
  const cellId = (criterion: string, page: string) =>
    `s6-i[${criterionIndex.get(criterion)!.index}]-j[${pageIndex.get(page)!.index}]`;
  const findingId = (test: string, target: string) => {
    const criterion = criterionOf(test);
    const page = local.get(key(criterion, pageOf(target)))!.index;
    const state = targets.get(key(criterion, target))!.index;
    const finding = findings.get(key(test, target))!.index;
    return `s7-r[0]-p[${page}]-t[${state}]-f[${finding}]`;
  };
  const inProcess = (p: CriterionOnPage) => combined.get(key(p.criterion, p.pageId))!.item.processes.length > 0;
  const combinedStatus = (p: CriterionOnPage) => combined.get(key(p.criterion, p.pageId))!.item.status;

  // Preserve all statement entries in the lists. A map link goes to the first
  // occurrence, or to the execution if the statement omitted this target.
  const { covered, notCovered } = run.statements;
  const { testsForReview: reviewRows, testsNotTested: untestedRows, targetsNotExamined: gaps } = notCovered;
  const listedGaps = groupBy(gaps.map((gap, i) => ({ gap, i })), row => row.gap.targetId);
  const coveredPages = new Set(covered.pagesExamined);
  const coveredTargets = new Set(covered.targetsExamined);
  const missed = new Set(run.targets.filter(x => !x.established).map(x => x.targetId));
  const gapMismatch = missed.size !== listedGaps.size || listedGaps.size !== gaps.length
    || [...missed].some(id => !listedGaps.has(id));
  const missedEntries = untestedRows.filter(t => missed.has(t.targetId));
  const missedTargets = new Set(missedEntries.map(t => t.targetId)).size;
  const sessions = run.targets.filter(t => t.sessionLoaded).length;

  return {
    run, catalogue, pages, processes, reduced, pageIndex, targetIndex, criterionIndex, testIndex,
    processIndex, processNames, outside, processesFor, pageTargets, targets, local, combined, findings, observations,
    hasDetail, pageId, cellId, findingId, combinedStatus, covered, reviewRows, untestedRows, gaps,
    listedGaps, gapMismatch, missedEntries, missedTargets, coveredPages, coveredTargets, sessions, inProcess,
  };
}

export type ReportIndex = ReturnType<typeof reportIndex>;
export type FaultGroup = {
  test: string;
  page: string;
  id: string;
  items: At<Finding>[];
};

/** A local failure has a single home across states. An observed process
 * effect additionally needs a failed page and a linked fault observation.
 * C1–C8 check references, so neither of these follows from a status alone. */
export function faultIndex(index: ReportIndex) {
  const { run, reduced, pageIndex, criterionIndex, local, observations, hasDetail } = index;
  const groups = new Map<string, FaultGroup>();
  run.findings.forEach((finding, i) => {
    const { test, targetId } = finding;
    const page = pageOf(targetId);
    if (finding.status !== "failed" || !hasDetail(criterionOf(test), page)) return;
    const id = key(test, page);
    const group = groups.get(id) ?? { test, page, id: `fault-${groups.size}`, items: [] };
    group.items.push({ item: finding, index: i });
    groups.set(id, group);
  });
  const byPage = (g: FaultGroup) => pageIndex.get(g.page)!.index;
  const byCriterion = (g: FaultGroup) => criterionIndex.get(criterionOf(g.test))!.index;
  const faults = [...groups.values()].sort((a, b) => byPage(a) - byPage(b) || byCriterion(a) - byCriterion(b));
  const faultsAt = groupBy(faults, g => g.page);
  const observed = faults.filter(g => local.get(key(criterionOf(g.test), g.page))!.item.status === "failed"
    && g.items.some(({ item }) => item.observations.some(id => observations.get(id)!.item.outcome === "fault")));
  const observedFor = groupBy(observed, g => criterionOf(g.test));
  const sources = new Map<string, FaultGroup[]>();
  const inherited = new Map<string, FaultGroup[]>();
  const affected = new Map<FaultGroup, string[]>();
  for (const result of reduced.criterionOnPageInProcess) {
    if (result.status !== "failed" || !result.processes.length) continue;
    const { pageId, criterion } = result;
    const id = key(criterion, pageId);
    const matches = (observedFor.get(criterion) ?? []).filter(g => result.pages.includes(g.page));
    sources.set(id, matches);
    if (!matches.length || local.get(id)!.item.status === "failed") continue;
    const effects = inherited.get(pageId) ?? [];
    for (const group of matches) {
      effects.push(group);
      const pages = affected.get(group) ?? [];
      pages.push(pageId);
      affected.set(group, pages);
    }
    inherited.set(pageId, effects);
  }
  return { groups, faults, faultsAt, sources, inherited, affected };
}

/** Pair the two recorded outcomes. Keep first occurrence order even if
 * the reducer arrays do not follow the sample or catalogue. */
export function differences(index: ReportIndex, rows: CriterionOnPage[]) {
  const changed = rows.filter(r => r.status !== index.combinedStatus(r));
  const groups = groupBy(changed, r => key(r.status, index.combinedStatus(r)) + "/" + index.inProcess(r));
  const pairs = Array.from(groups.values(), items => ({
    own: items[0]!.status, combined: index.combinedStatus(items[0]!), inProcess: index.inProcess(items[0]!), items,
  }));
  return { changed, pairs };
}
