/** Shared vocabulary and source-bound text positions for the HTML sections. */
import type { Reason, Status } from "../schema/common.ts";
import type { RunFile } from "../schema/run.ts";
import type { Catalogue } from "./catalogue.ts";
import { escapeText, fields } from "./html-fields.ts";
import { faultIndex, key, reportIndex, type Process, type ReportIndex } from "./html-index.ts";
import { TASK_LABELS, taskIndex, type Task } from "./html-tasks.ts";
import type { ReferenceRole } from "./slots.ts";
import { catalogueTitleText, REASON_LABELS, STATUS_LABELS, STATUS_LETTERS, type Lang } from "./text.ts";

const chevron = '<span class="chev"></span>';
export const jump = '<span class="jump"></span>';
export const up = '<span class="up"></span>';
export const statusClass = {
  passed: "pass", failed: "fail", not_applicable: "na", not_tested: "nt", needs_review: "review",
} as const satisfies Record<Status, string>;
export const statusOrder = Object.keys(STATUS_LABELS) as Status[];
export const invisible = (body: string) => `<span class="vh">${body}</span>`;
export const jumpTo = (id: string, text: string, cls = "") =>
  `<a href="#${id}"${cls ? ` class="${cls}"` : ""}>${text}</a>`;
export const chapter = (id: string, body: string) => `<section class="chapter " id="${id}">${body}</section>`;
export function disclosure(cls: string, summary: string, body: string, id = ""): string {
  return `<details class="${cls}"${id ? ` id="${id}"` : ""}><summary>${chevron}${summary}</summary>${body}</details>`;
}
export const count = (n: number, singular: string, plural = singular + "s") => n === 1 ? singular : plural;
export const tests = (n: number) => count(n, "test");

function references(index: ReportIndex, slot: ReturnType<typeof fields>["slot"]) {
  const { catalogue, run, pageIndex, targetIndex, criterionIndex, processIndex, testIndex, outside } = index;
  const emit = (role: ReferenceRole, i: number, value: string) => slot(`ref-${role}[${i}]`, value);
  return {
    page(id: string) {
      const match = pageIndex.get(id);
      return match ? emit("page", match.index, id) : emit("outside", outside.get(id)!.index, id);
    },
    target: (id: string) => emit("target", targetIndex.get(id)!.index, id),
    state: (id: string) => emit("state", targetIndex.get(id)!.index, id.slice(id.indexOf("/") + 1)),
    process(p: Process) {
      const i = processIndex.get(p.id)!.index;
      const name = emit("process", i, p.name);
      return index.processNames.get(p.name)!.length > 1 ? name + " · " + emit("processid", i, p.id) : name;
    },
    document: (i: number) => emit("document", i, run.sample.documents[i]!.url),
    check: (i: number) => emit("check", i, run.observations[i]!.checkId),
    criterion: (id: string) => emit("criterion", criterionIndex.get(id)!.index, id),
    test: (id: string) => emit("test", testIndex.get(id)!.index, id),
    title(id: string) {
      const c = criterionIndex.get(id)!;
      return `<span lang="fr">${emit("title", c.index, catalogueTitleText(c.item.title))}</span>`;
    },
    theme(n: number) {
      return `<span lang="fr">${emit("theme", n - 1, catalogue.themes[n - 1]!)}</span>`;
    },
  };
}

export function reportView(run: RunFile, catalogue: Catalogue, lang: Lang) {
  const index = reportIndex(run, catalogue);
  const tasks = taskIndex(index);
  const failures = faultIndex(index);
  const html = fields(lang);
  const { label, number, slot } = html;
  const ref = references(index, slot);
  const l = (fr: string, en: string) => lang === "fr" ? fr : en;
  const sections = {
    overview: l("Vue d’ensemble", "Overview"), failures: l("Échecs relevés", "Failures"),
    manual: l("Vérifications humaines", "Manual review"), untested: l("Tests non évalués", "Untested cases"),
    pages: l("Par page", "By page"), s6: l("Par critère", "By criterion"),
    s1: l("Périmètre et limites", "Scope and limits"), s4: l("Données techniques", "Technical records"),
    s2: l("Légende", "Legend"),
  };
  const none = `<em>${label("none")}</em>`;
  const joinSlots = (prefix: string, items: readonly string[], render: (path: string, value: string) => string = slot) =>
    items.length ? items.map((item, i) => render(`${prefix}[${i}]`, item)).join(", ") : none;
  const reasonName = (reason: Reason) => escapeText(TASK_LABELS[reason][lang]);
  const why = (reason: Reason) => escapeText(REASON_LABELS[reason][lang]);
  const word = (status: Status) => escapeText(STATUS_LABELS[status][lang]);
  const chip = (status: Status) =>
    `<span class="tag ${statusClass[status]}">${STATUS_LETTERS[status]} ${word(status)}</span>`;
  const backToTop = () => jumpTo("overview", up + sections.overview, "backTop");
  const chapterHead = (title: string, description = "") =>
    `<section class="chapterHead"><h2>${title}</h2>${backToTop()}</section>`
    + (description ? `<p class="lead">${description}</p>` : "");
  const pageLink = (page: string, criterion?: string) => criterion
    ? jumpTo(index.cellId(criterion, page), ref.page(page) + invisible(" · " + l("critère ", "criterion ") + ref.criterion(criterion)))
    : jumpTo(index.pageId(page), ref.page(page));
  const targetsWord = (n: number) => count(n, l("cible", "target"));
  const entries = (n: number) => number("entries", n) + " " + count(n, l("entrée", "entry"), l("entrées", "entries"));
  const localCount = (n: number) => number("failures", n) + " "
    + count(n, l("échec local", "local failure"), l("échecs locaux", "local failures"));
  function choiceSuffix(task: Task): string {
    if (tasks.byTest.get(key(task.test, task.targetId))!.length === 1) return "";
    return " · " + reasonName(task.reason) + " · " + l("entrée ", "entry ") + number("order", task.order);
  }
  function listScope(): string {
    const { missedEntries, missedTargets, untestedRows } = index;
    if (missedEntries.length) {
      return l("Dont ", "Including ") + number("entries", missedEntries.length) + l(" sur ", " on ")
        + number("targets", missedTargets) + " " + count(missedTargets,
          l("cible non atteinte", "unreached target"), l("cibles non atteintes", "unreached targets"));
    }
    if (!untestedRows.length) return l("Aucune entrée dans cette liste", "No entries on this list");
    return untestedRows.every(t => index.coveredTargets.has(t.targetId))
      ? l("Cibles examinées uniquement", "Examined targets only")
      : l("Cibles atteintes, couverture à vérifier", "Targets reached, check the coverage list");
  }
  return {
    index, tasks, failures, ...html, ref, l, lang, sections, none, joinSlots, reasonName, why,
    word, chip, backToTop, chapterHead, pageLink, targetsWord, entries, localCount, choiceSuffix, listScope,
  };
}

export type View = ReturnType<typeof reportView>;
