/** The criterion index. The page outcome and the process outcome are
 * different records, even when both have the same letter. */
import type { CriterionOnPage, CriterionOnPageInProcess } from "../schema/run.ts";
import type { CatalogueCriterion } from "./catalogue.ts";
import { testBlock } from "./html-evidence.ts";
import { differences, groupBy, key, themeOf } from "./html-index.ts";
import { chapter, count, disclosure, invisible, jumpTo, statusClass, statusOrder, up, type View } from "./html-view.ts";
import { cellReturns } from "./html-work.ts";
import { catalogueTitleText } from "./text.ts";

type Result = CriterionOnPage | CriterionOnPageInProcess;

function processSteps(v: View, result: CriterionOnPageInProcess, path: string) {
  const { l, slot, ref, index, label, chip, joinSlots } = v;
  const { criterion, pageId, pages, missingSteps } = result;
  const missing = new Set(missingSteps);
  const position = new Map(pages.map((s, i) => [s, i]));
  const seen = new Set<string>();
  function step(field: string | null, id: string): string {
    const value = field ? slot(field, id) : ref.page(id);
    if (!index.pageIndex.has(id)) return `${value} (${label("notInSample")})`;
    const link = pageId === id ? value : jumpTo(index.cellId(criterion, id), value + invisible(" · " + ref.criterion(criterion)));
    const local = index.local.get(key(criterion, id));
    const gap = missing.has(id) ? " · " + l("état initial non atteint", "initial state unreached") : "";
    return link + " " + (local ? chip(local.item.status) : "NT " + label("notExamined")) + gap;
  }
  // C8 checks exact membership and the deduplicated order in 'pages'.
  // Keep the first field once, then emit a reference at each repeated step.
  function occurrence(id: string): string {
    const field = seen.has(id) ? null : `${path}-pages[${position.get(id)!}]`;
    seen.add(id);
    return step(field, id);
  }
  const processes = index.processesFor(pageId);
  const explanation = processes.length > 1 ? `<p class="combined">${l(
    "Un seul résultat regroupe ces parcours. Le détail indique le résultat de chaque page seule.",
    "One result combines these processes. Each step below shows the result for that page alone.")}</p>` : "";
  const tracks = processes.length ? processes.map(proc =>
    `<p class="cross"><strong>${ref.process(proc)}</strong> ${proc.steps.map(occurrence).join(" · ")}</p>`).join("")
    : joinSlots(path + "-pages", pages, step);
  const sources = v.failures.sources.get(key(criterion, pageId)) ?? [];
  const locate = sources.length ? `<p class="where">${l("Défaut observé", "Observed fault")} · `
    + sources.map(f => jumpTo(f.id, ref.page(f.page) + " · " + ref.test(f.test), "faultLink")).join(", ") + "</p>" : "";
  return { explanation, locate, tracks, gaps: joinSlots(path + "-missing", missingSteps, step) };
}

function resultCell(v: View, criterion: string, page: string): string {
  const { index, label, ref, l, number, slot, chip, why, field, pair, joinSlots } = v;
  const id = index.cellId(criterion, page);
  const position = index.pageIndex.get(page)!.index;
  const identity = key(criterion, page);
  const combined = index.combined.get(identity);
  const pageName = combined ? slot(`s6-r[0]-c[${combined.index}]-page`, page) : ref.page(page);
  const head = `<p class="cellHead"><strong>${label("page")} ${number("page", position + 1)} · ${pageName}</strong> `
    + `<span>${l("Critère ", "Criterion ")}${ref.criterion(criterion)}</span></p>`;
  const returns = cellReturns(v, id);
  if (!combined) return `<section class="cell" id="${id}">${head}<p>NT ${label("notExamined")}</p>${returns}</section>`;
  const local = index.local.get(identity)!;
  const pagePath = `s6-r[0]-p[${local.index}]`;
  const processPath = `s6-r[0]-c[${combined.index}]`;
  const inProcess = combined.item.processes.length > 0;
  const { explanation, locate, tracks, gaps } = processSteps(v, combined.item, processPath);
  const secondLabel = inProcess ? label("processResult")
    : l("Résultat enregistré sans parcours", "Recorded result without a process");
  const line = (name: string, result: Result) =>
    `<p class="resultLine"><strong>${name}</strong> ${chip(result.status)}</p>`
    + result.reasons.map(reason => `<p>${why(reason)}</p>`).join("");
  const own = `<section class="local" id="${pagePath}">${line(label("pageResult"), local.item)}</section>`;
  // Accepted files can contain two different outcomes without membership
  // in any process. Show both where the reader compares them.
  const unassigned = !inProcess && local.item.status !== combined.item.status;
  const contrast = inProcess ? explanation + locate + tracks : `<p class="combined">${l(
    "Les deux résultats enregistrés diffèrent. Cette page ne fait partie d’aucun parcours.",
    "The two saved results differ. This page belongs to no process.")}</p>`;
  const process = inProcess || unassigned ? `<section class="collective" id="${processPath}">`
    + line(secondLabel, combined.item) + contrast + "</section>" : "";

  const common = (name: string, path: string, result: Result) =>
    `<strong>${name}</strong><dl>` + field("status", path + "-status", result.status)
    + field("complete", path + "-complete", result.complete) + pair("reasons", joinSlots(path + "-reason", result.reasons)) + "</dl>";
  const records = common(label("pageResult"), pagePath, local.item) + common(secondLabel, processPath, combined.item)
    + "<dl>" + (inProcess ? "" : pair("pages", tracks)) + pair("notRun", joinSlots(processPath + "-notrun", combined.item.notRun))
    + pair("missing", gaps) + "</dl>";
  const data = disclosure("records", l("Données du résultat", "Result data")
    + invisible(" · " + ref.criterion(criterion) + " · " + ref.page(page)), records);
  const back = jumpTo(index.pageId(page), up + "<span>" + label("page") + " " + ref.page(page) + "</span>", "resume");
  const tasks = returns + (index.hasDetail(criterion, page) ? testBlock(v, local) : "");
  return `<section id="${id}" class="cell">${head}<p class="arrival quoted">${ref.title(criterion)}</p>`
    + `<section class="twoResults">${own}${process}</section>${tasks}<section class="recordFoot">${data}${back}</section></section>`;
}

/** Only count local outcomes. Show the difference in a separate phrase. */
function tallies(v: View, rows: CriterionOnPage[], expected: number, byCriterion = false): string {
  const { l, index, word, ref, number } = v;
  const values = [
    ["failed", l("en échec", "failed")], ["needs_review", l("à vérifier", "to review")],
    ["not_tested", l("non testés", "untested")], ["passed", l("réussis", "passed")],
    ["not_applicable", l("non applicables", "not applicable")],
  ] as const;
  const counts = values.map(([status, name]) => {
    const n = rows.filter(r => r.status === status).length;
    if (!n) return "";
    const text = v.lang === "fr" && n === 1 ? name.replace(/s$/, "") : name;
    return `<span class="sum-${statusClass[status]}">${number("results", n)} ${text}</span>`;
  }).join("");
  const absent = expected - rows.length;
  const unrecorded = absent > 0 ? `<span class="sum-nt">${number("results", absent)} `
    + l(absent === 1 ? "non examiné" : "non examinés", "not examined") + "</span>" : "";
  const { changed, pairs } = differences(index, rows);
  let changes = "";
  if (byCriterion) {
    changes = pairs.map(({ own, combined, items, inProcess }) => {
      const ids = items.map(({ pageId }) => pageId.length <= 20 ? ref.page(pageId)
        : "P" + number("page", index.pageIndex.get(pageId)!.index + 1) + invisible(" · " + ref.page(pageId)));
      const suffix = inProcess ? l("avec parcours", "with process") : l("sans parcours", "without a process");
      return `<span class="changed paired"><strong>${ids.join(", ")}</strong> · ${word(own)} ${l("sur la page", "on page")} · `
        + `${word(combined)} ${suffix}</span>`;
    }).join("");
  } else if (changed.length) {
    const processed = changed.filter(index.inProcess);
    const n = processed.length;
    const unassigned = changed.length - n;
    if (n) {
      const effects = processed.filter(row => index.combinedStatus(row) === "failed").length;
      const signal = effects ? " · <strong>" + number("results", effects) + " " + count(effects,
        l("échec lié au parcours", "process failure"), l("échecs liés au parcours", "process failures")) + "</strong>" : "";
      changes = `<span class="changed">${number("results", n)} ${count(n, l("écart", "change"), l("écarts", "changes"))} `
        + `${l("avec parcours", "with processes")}${signal}</span>`;
    }
    if (unassigned) {
      const unit = count(unassigned, l("écart sans parcours", "difference without a process"),
        l("écarts sans parcours", "differences without a process"));
      changes += `<span class="changed">${number("results", unassigned)} ${unit}</span>`;
    }
  }
  return `<span class="tallies">${counts}${unrecorded}${changes}</span>`;
}

function criterion(v: View, c: CatalogueCriterion, rows: CriterionOnPage[]): string {
  const { index: { pages, criterionIndex }, slot, ref, pageLink, sections } = v;
  const id = `s6-crit[${criterionIndex.get(c.id)!.index}]`;
  const caption = `<span class="critName" lang="fr"><strong>${slot(id + "-id", c.id)}</strong>`
    + `<span>${slot(id + "-title", catalogueTitleText(c.title))}</span></span>`;
  const shortcuts = pages.length > 4 ? '<ul class="shortcuts">'
    + pages.map(p => `<li>${pageLink(p.id, c.id)}</li>`).join("") + "</ul>" : "";
  const theme = themeOf(c.id);
  const back = jumpTo("theme-" + theme, up + ref.theme(theme)) + jumpTo("s6", up + sections.s6);
  const body = `<section class="cells">${shortcuts}${pages.map(p => resultCell(v, c.id, p.id)).join("")}`
    + `<p class="footNav">${back}</p></section>`;
  return disclosure("criterion", caption + tallies(v, rows, pages.length, true), body, id);
}

export function criteria(v: View): string {
  const { l, ref, chip, sections, chapterHead, index: { catalogue, reduced, pages } } = v;
  const hasUnassignedChanges = reduced.criterionOnPage.some(p => !v.index.inProcess(p) && v.index.combinedStatus(p) !== p.status);
  const guide = hasUnassignedChanges ? l(
    "Les nombres comptent les critères sur chaque page seule. Ouvrez un critère pour comparer les résultats enregistrés. Les écarts sans parcours sont indiqués séparément.",
    "Counts refer to criterion results on individual pages. Open a criterion to compare the saved results. Differences without a process are shown separately.")
    : l("Les nombres comptent les critères sur chaque page seule. Les écarts indiquent le résultat sur la page seule, puis avec le parcours. Ouvrez un critère pour voir les deux résultats.",
    "Counts refer to criterion results on individual pages. Changes show the result on the page alone, then with the process. Open a criterion to compare both results.");
  const legend = `<p class="key">${statusOrder.map(chip).join(" ")}</p>`;
  const byCriterion = groupBy(reduced.criterionOnPage, p => p.criterion);
  const byTheme = groupBy(reduced.criterionOnPage, p => themeOf(p.criterion));
  const themes = catalogue.themes.map((_, i) => {
    const n = i + 1;
    const items = catalogue.criteria.filter(c => themeOf(c.id) === n);
    const caption = `<span class="themeName"><span>${String(n).padStart(2, "0")}</span><strong>${ref.theme(n)}</strong></span>`
      + tallies(v, byTheme.get(n) ?? [], items.length * pages.length);
    const title = `<h3 class="vh">${n}. ${ref.theme(n)}</h3>`;
    const body = items.map(c => criterion(v, c, byCriterion.get(c.id) ?? [])).join("");
    return disclosure("theme", caption, `<section class="criteria">${title}${body}</section>`, "theme-" + n);
  });
  return chapter("s6", chapterHead(sections.s6, guide) + legend + themes.join(""));
}
