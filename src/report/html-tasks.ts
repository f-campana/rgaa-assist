import type { Reason } from "../schema/common.ts";
import { criterionOf, groupBy, key, pageOf, type ReportIndex } from "./html-index.ts";
import type { Pair } from "./text.ts";

/** Order is intentional. Assistive-technology work is a direct route from the
 * overview, even if it is the last reason encountered in the input. */
export const TASK_LABELS = {
  assistive_tech_required: { fr: "Lecteur d’écran et autres aides techniques", en: "Screen reader and other assistive technology" },
  no_check: { fr: "Tests sans vérification automatique", en: "Tests without automated checks" },
  not_enabled: { fr: "Décision automatique désactivée", en: "Automatic decisions disabled" },
  judgment_required: { fr: "Appréciation humaine", en: "Human judgement" },
  alternative_unresolved: { fr: "Exigence à clarifier", en: "Unresolved requirement" },
  cannot_tell: { fr: "Vérification sans conclusion", en: "Inconclusive check" },
  checks_disagree: { fr: "Vérifications contradictoires", en: "Conflicting checks" },
  prerequisite_unmet: { fr: "Prérequis manquant", en: "Missing prerequisite" },
  model_disabled: { fr: "Modèle désactivé", en: "Model disabled" },
  target_not_established: { fr: "Cible non atteinte", en: "Unreached target" },
  expect_already_met: { fr: "État déjà atteint", en: "State already present" },
  check_error: { fr: "Erreur de vérification", en: "Check error" },
  missing_observation: { fr: "Observation manquante", en: "Missing observation" },
  scope_unreadable: { fr: "Contenu inaccessible à l’outil", en: "Content unreadable by the tool" },
} as const satisfies Record<Reason, Pair>;

type Entry = ReportIndex["reviewRows"][number] | ReportIndex["untestedRows"][number];
export type Task = Entry & {
  id: string;
  manual: boolean;
  criterion: string;
  detail: boolean;
  destination: string;
  order: number;
};
export type TaskTarget = { id: string; targetId: string; tasks: Task[] };
export type TaskGroup = { id: string; reason: Reason; manual: boolean; tasks: Task[]; targets: TaskTarget[] };

/** A statement can repeat an entry or name a test without a finding. Keep
 * each occurrence and its way back from the record or surrounding cell. */
export function taskIndex(index: ReportIndex) {
  const { findings, hasDetail, findingId, cellId, reviewRows, untestedRows } = index;
  const byTest = new Map<string, Task[]>();
  const byCell = new Map<string, Task[]>();
  function groups(rows: Entry[], manual: boolean): TaskGroup[] {
    const tasks = rows.map((entry, i) => {
      const { test, targetId } = entry;
      const page = pageOf(targetId);
      const criterion = criterionOf(test);
      const identity = key(test, targetId);
      const detail = hasDetail(criterion, page) && findings.has(identity);
      const destination = detail ? findingId(test, targetId) : cellId(criterion, page);
      const same = byTest.get(identity) ?? [];
      const id = `s1-${manual ? "review" : "nottested"}[${i}]`;
      const task: Task = { ...entry, manual, id, criterion, detail, destination, order: same.length + 1 };
      same.push(task);
      byTest.set(identity, same);
      if (!detail) {
        const cell = byCell.get(destination) ?? [];
        cell.push(task);
        byCell.set(destination, cell);
      }
      return task;
    });
    const order = Object.keys(TASK_LABELS);
    const reasons = [...groupBy(tasks, t => t.reason)];
    reasons.sort(([a], [b]) => order.indexOf(a) - order.indexOf(b));
    return reasons.map(([reason, items], i) => {
      const id = (manual ? "review-" : "untested-") + i;
      const targets = Array.from(groupBy(items, t => t.targetId), ([targetId, pairs], j) => ({
        id: `${id}-target-${j}`, targetId, tasks: pairs,
      }));
      return { id, reason, manual, tasks: items, targets };
    });
  }
  const manualGroups = groups(reviewRows, true);
  const untestedGroups = groups(untestedRows, false);
  const byTarget = groupBy([...manualGroups, ...untestedGroups].flatMap(g =>
    g.targets.map(target => ({ target, reason: g.reason }))), row => row.target.targetId);
  return { manualGroups, untestedGroups, byTest, byCell, byTarget };
}
