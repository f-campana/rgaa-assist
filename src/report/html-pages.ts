import type { CriterionOnPage, TargetExecution } from "../schema/run.ts";
import { differences, groupBy } from "./html-index.ts";
import { relatedFaults } from "./html-overview.ts";
import { chapter, disclosure, invisible, jump, jumpTo, up, type View } from "./html-view.ts";

function pageTarget(v: View, t: TargetExecution): string {
  const { index, why, ref, reasonName, number, l, label } = v;
  const { targetId } = t;
  const gap = index.listedGaps.get(targetId);
  const intro = gap === undefined ? "" : `<p class="warn">${why(index.gaps[gap]!.reason)}</p>`;
  const work = v.tasks.byTarget.get(targetId) ?? [];
  const links = work.map(({ reason, target }) => {
    const name = reasonName(reason) + " · " + number("entries", target.tasks.length) + invisible(" · " + ref.target(targetId)) + jump;
    return `<li>${jumpTo(target.id, name)}</li>`;
  }).join("");
  const record = jumpTo(`s5-target[${index.targetIndex.get(targetId)!.index}]`,
    l("Données de la cible", "Target record") + invisible(" · " + ref.target(targetId)));
  const notice = t.sessionLoaded ? `<p>${label("sessionNotice")}</p>` : "";
  return `<section class="pageTarget"><h4>${ref.target(targetId)}</h4>${intro}${notice}`
    + (links ? `<ul>${links}</ul>` : "") + `<p class="extra">${record}</p></section>`;
}

function pageResults(v: View, page: string, rows: CriterionOnPage[]): string {
  const { l, ref, word, number, chip, index } = v;
  const links = (items: CriterionOnPage[]) => '<ul class="cellLinks">' + items.map(x => {
    const label = ref.criterion(x.criterion) + invisible(" · " + ref.page(page));
    return `<li>${jumpTo(index.cellId(x.criterion, page), label)}</li>`;
  }).join("") + "</ul>";
  const order = ["failed", "needs_review", "not_tested", "passed", "not_applicable"] as const;
  const byStatus = order.map(s => {
    const items = rows.filter(r => r.status === s);
    return items.length ? disclosure("minor", chip(s) + " " + number("results", items.length), links(items)) : "";
  }).join("");
  const { changed, pairs } = differences(index, rows);
  if (!changed.length) return byStatus;
  const changes = pairs.map(({ own, combined, items }) =>
    `<p class="fromTo">${word(own)} ${l("sur la page", "on this page")} → `
    + `${word(combined)} ${l("avec le parcours", "with the process")}</p>${links(items)}`);
  return byStatus + disclosure("minor", l("Écarts entre page et processus", "Differences between page and process")
    + " · " + number("results", changed.length), changes.join(""));
}

export function pageSheets(v: View): string {
  const { ref, label, l, index, sections, chapterHead, localCount, number, targetsWord } = v;
  const byPage = groupBy(index.reduced.criterionOnPage, x => x.pageId);
  const sheets = index.pages.map(({ id }, j) => {
    const local = v.failures.faultsAt.get(id) ?? [];
    const processes = index.processesFor(id);
    const targets = index.pageTargets.get(id) ?? [];
    const routes = local.length ? `<p class="localFaults"><strong>${l("Sur cette page", "On this page")}</strong> `
      + local.map(f => jumpTo(f.id, label("test") + " " + ref.test(f.test) + jump, "faultLink")).join(" · ") + "</p>" : "";
    const shared = processes.length
      ? `<p class="belongs">${label("processes")} · ${processes.map(ref.process).join(" · ")}</p>` : "";
    const related = processes.map(proc => relatedFaults(v, id, "pageEffect", proc)).join("");
    const n = local.length ? `<span class="failText">${localCount(local.length)}</span>` : "";
    const summary = `<strong>${number("page", j + 1)}. ${ref.page(id)}</strong><span class="measure">${n} `
      + `${number("targets", targets.length)} ${targetsWord(targets.length)}</span>`;
    const settings = jumpTo(`s4-page[${j}]`, l("Réglages de la page", "Page settings") + invisible(" · " + ref.page(id)));
    const panel = `<section class="pagePanel" id="${index.pageId(id)}"><h3>${label("page")} ${number("page", j + 1)} · ${ref.page(id)}</h3>`
      + shared + routes + related
      + `<section class="pageContents"><section>${targets.map(t => pageTarget(v, t)).join("")}</section>`
      + `<section><h4>${l("Critères sur la page seule", "Criteria on the page alone")}</h4>${pageResults(v, id, byPage.get(id) ?? [])}</section></section>`
      + `<p class="footNav">${settings}${jumpTo("pages", up + sections.pages)}</p></section>`;
    return disclosure("pageSheet", summary, panel);
  });
  const guide = l("Choisissez une page pour retrouver ses états, les vérifications à faire et ses résultats par critère.",
    "Choose a page to find its states, review tasks and criterion results.");
  return chapter("pages", chapterHead(sections.pages, guide) + sheets.join(""));
}
