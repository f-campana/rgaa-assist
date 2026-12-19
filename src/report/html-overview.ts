import { escapeText } from "./html-fields.ts";
import { themeOf, type Process } from "./html-index.ts";
import type { TaskGroup } from "./html-tasks.ts";
import { count, disclosure, invisible, jump, jumpTo, tests, type View } from "./html-view.ts";
import { WHAT_THIS_IS_NOT_TEXT } from "./text.ts";

export function masthead(v: View): string {
  const { l, lang, label, slot, sections, index: { run, covered } } = v;
  const skip = jumpTo("desk", l("Aller aux résultats", "Skip to results"), "skip");
  const brand = '<span class="brand"><span class="mark"><span></span><span></span><span></span></span>rgaa-assist</span>';
  const date = run.manifest.startedAt.slice(0, 10);
  const stamp = `<span class="stamp">RGAA ${slot("s0-version", covered.ruleset.version)}`
    + `<span class="sep">/</span>${slot("s0-date", date)}</span>`;
  const warning = escapeText(WHAT_THIS_IS_NOT_TEXT[lang]);
  const print = l("Cette impression reprend les rubriques ouvertes au moment de l’impression. Ouvrez les autres dans le fichier HTML.",
    "This printout includes the sections open at print time. Open the others in the HTML file.");
  const heading = `<header id="overview">${skip}<section class="frame"><section class="signature"><p>${brand}`
    + `<span class="category">${l("Vérifications automatiques", "Automatic checks")}</span></p>${stamp}</section>`
    + `<h1>${slot("s0-name", run.sample.project.name)}</h1><p class="warning">${warning}</p>`
    + `<p class="printOnly">${print}</p></section></header>`;
  const links: (keyof typeof sections)[] = ["overview"];
  if (v.failures.faults.length) links.push("failures");
  links.push("manual", "untested", "pages", "s6", "s1", "s2");
  return heading + `<nav class="tabs" aria-label="${label("contents")}"><ul class="frame">`
    + links.map(id => `<li>${jumpTo(id, sections[id])}</li>`).join("") + "</ul></nav>";
}

/** The combined result can span several processes. Keep the references
 * alongside the particular journey that actually contains the source. */
export function relatedFaults(v: View, page: string, place: "mapEffect" | "pageEffect", proc: Process): string {
  const { l, ref } = v;
  const matches = (v.failures.inherited.get(page) ?? []).filter(f => proc.steps.includes(f.page));
  if (!matches.length) return "";
  const heading = place === "mapEffect" ? l("Dans ce parcours", "In this process") : ref.process(proc);
  const links = matches.map(f => jumpTo(f.id,
    ref.theme(themeOf(f.test)) + " " + ref.test(f.test) + l(" sur ", " on ") + ref.page(f.page)
    + invisible(" · " + l("parcours de ", "process for ") + ref.page(page))));
  return `<p class="related ${place}"><strong>${heading}</strong> ${links.join(" · ")}</p>`;
}

function mapStep(v: View, id: string, proc?: Process): string {
  const { ref, pageLink, localCount, number, l, index, failures } = v;
  const position = index.pageIndex.get(id)?.index;
  if (position === undefined) {
    return `<li class="mapMissing"><span class="pin"></span><section><strong>${ref.page(id)}</strong>`
      + `<p>${l("Hors de l’échantillon", "Outside the sample")}</p></section></li>`;
  }
  const stateNames = (index.pageTargets.get(id) ?? []).map(t => {
    const state = ref.state(t.targetId);
    const gap = index.listedGaps.get(t.targetId)?.[0]?.i;
    const destination = gap === undefined ? `s5-target[${index.targetIndex.get(t.targetId)!.index}]` : `s1-notexamined[${gap}]`;
    const name = t.established ? state : jumpTo(destination,
      state + " " + l("non atteint", "unreached") + invisible(" · " + ref.page(id)), "warn");
    return t.sessionLoaded ? name + " · " + l("session enregistrée", "saved session") : name;
  });
  const local = failures.faultsAt.get(id) ?? [];
  const violations = local.length ? jumpTo(local.length === 1 ? local[0]!.id : index.pageId(id),
    localCount(local.length) + invisible(" · " + ref.page(id)), "faultLink") : "";
  const related = proc ? relatedFaults(v, id, "mapEffect", proc) : "";
  return `<li><span class="pin">P${number("page", position + 1)}</span><section>`
    + `<p><span class="mapName">${pageLink(id)}${violations}</span><span class="stateNames">${stateNames.join(" · ")}</span></p>${related}</section></li>`;
}

function mapOfSample(v: View): string {
  const { ref, l, label, index: { processes, pages, processesFor } } = v;
  const alone = pages.filter(p => !processesFor(p.id).length);
  const journeys = processes.map(proc =>
    `<section class="journey"><p class="procTitle">${ref.process(proc)}</p><ol class="stepMap">`
    + proc.steps.map(id => mapStep(v, id, proc)).join("") + "</ol></section>").join("");
  const heading = processes.length ? l("Autres pages", "Other pages") : label("pages");
  const other = alone.length ? `<section class="journey"><p class="procTitle">${heading}</p><ul class="stepMap separate">`
    + alone.map(p => mapStep(v, p.id)).join("") + "</ul></section>" : "";
  return pages.length > 6 || processes.length > 2
    ? disclosure("mapFold", l("Voir les parcours et les pages", "View processes and pages"), journeys + other)
    : journeys + other;
}

function nextSteps(v: View): string {
  const { l, sections, slot, number, reasonName, listScope, index: { covered, reviewRows, untestedRows } } = v;
  const heading = `<h2>${l("Travail à poursuivre", "Next steps")}</h2>`;
  const n = covered.testsDecided;
  const decided = n === 0
    ? l("Aucun test n’a été tranché automatiquement.", "No test received an automatic decision.")
    : l(`L’outil a tranché ${number("decided", n)} ${tests(n)} ${count(n, "distinct")} sur au moins une cible.`,
      `${number("decided", n)} distinct ${tests(n)} had a decision on at least one target.`);
  const route = (id: string, name: string, total: string, cls: string) => jumpTo(id,
    `<span class="routeName">${name}</span><strong>${total}</strong>${jump}`, "route " + cls);
  const faults = v.failures.faults.length;
  const failures = faults ? route("failures", sections.failures
    + `<span class="rowHint">${l("Regroupés par test et par page", "Grouped by test and page")}</span>`,
    slot("ux-fail-groups", faults), "faultRoute") : "";
  const byReason = (g: TaskGroup) => route(g.targets[0]!.id, reasonName(g.reason), number("entries", g.tasks.length), "reasonRoute");
  const manual = route("manual", sections.manual, slot("ux-reviewed", reviewRows.length), "primaryRoute");
  const untested = route("untested", sections.untested + `<span class="rowHint">${listScope()}</span>`,
    slot("ux-not-run", untestedRows.length), "ntRoute");
  const units = l("Chaque entrée correspond à un test sur une cible, c’est-à-dire une page dans un état donné.",
    "Each review or untested entry is one test on one target, a page in a particular state.");
  return `<section class="work">${heading}<p class="decision">${decided} ${jumpTo("s1", l("Limites", "Limits"))}</p>${failures}
      <section class="routeGroup">${manual}${v.tasks.manualGroups.map(byReason).join("")}</section>
      ${untested}
      <p class="units">${units}</p></section>`;
}

export function overview(v: View): string {
  const { l, label, number, slot, targetsWord, index: { run, coveredPages, coveredTargets, gaps, gapMismatch, outside, sessions } } = v;
  const pages = coveredPages.size;
  const targets = coveredTargets.size;
  const documents = run.sample.documents.length;
  const counts = `<p class="scopeLine">${slot("ux-pages", pages)} ${count(pages, "page")} · `
    + `${slot("ux-targets", targets)} ${targetsWord(targets)} ${l(targets === 1 ? "examinée" : "examinées", "examined")}</p>`;
  const notice = sessions ? `<p class="sessionLine">${label("sessionCount")} · ${number("sessions", sessions)}</p>` : "";
  const smallLink = (id: string, text: string) => jumpTo(id, `<span>${text}</span>${jump}`, "smallLink");
  const gapLabel = gapMismatch
    ? count(gaps.length, l("entrée dans la liste des cibles non atteintes", "entry in the unreached list"),
      l("entrées dans la liste des cibles non atteintes", "entries in the unreached list"))
    : count(gaps.length, l("cible non atteinte", "unreached target"), l("cibles non atteintes", "unreached targets"));
  const links = [
    smallLink("gaps", slot("ux-unreached", gaps.length) + " " + gapLabel),
    smallLink("missing", slot("ux-missing", outside.size) + " " + count(outside.size,
      l("étape hors échantillon", "step outside the sample"), l("étapes distinctes hors échantillon", "distinct steps outside the sample"))),
    smallLink("paper", slot("ux-paper", documents) + " " + count(documents,
      l("document à examiner", "document to review"), l("documents à examiner", "documents to review"))),
  ];
  const sample = `<section class="scope"><h2>${l("Échantillon", "Sample")}</h2>${counts}${notice}${mapOfSample(v)}`
    + `<section class="gapList">${links.join("")}</section></section>`;
  return `<section class="desk" id="desk">${nextSteps(v)}${sample}</section>`;
}
