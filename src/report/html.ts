/** A self-contained report of an accepted run. No file, network or browser access.
 * See report structure section 3 and privacy design sections 3.1, 5.1. */
import type { RunFile } from "../schema/run.ts";
import type { Catalogue } from "./catalogue.ts";
import { failureList } from "./html-evidence.ts";
import { escapeText, fields, numberOccurrences } from "./html-fields.ts";
import { executions, inventory } from "./html-inventory.ts";
import { masthead, overview } from "./html-overview.ts";
import { pageSheets } from "./html-pages.ts";
import { criteria } from "./html-results.ts";
import { REPORT_CSS } from "./html-style.ts";
import { REPORT_CSP } from "./html-text.ts";
import { chapter, disclosure, invisible, jump, jumpTo, reportView, statusOrder, type View } from "./html-view.ts";
import { workLists } from "./html-work.ts";
import { REASON_LABELS, SAMPLE_UNVERIFIABLE_TEXT, type Lang } from "./text.ts";

function scope(v: View): string {
  const { l, label, slot, field, pair, list, joinSlots, ref, number, none, why, lang, sections, chapterHead } = v;
  const { run, covered, gaps, targetIndex, gapMismatch, outside, processesFor, sessions } = v.index;
  const counts = field("rulesetId", "s1-ruleset-id", covered.ruleset.id)
    + field("rulesetVersion", "s1-ruleset-version", covered.ruleset.version)
    + pair("pageExamined", joinSlots("s1-page", covered.pagesExamined))
    + pair("targetExamined", joinSlots("s1-target", covered.targetsExamined))
    + field("testsDecided", "s1-tests-decided", covered.testsDecided)
    + pair("sessionCount", number("sessions", sessions));
  const unreached = list("s1-notexamined", gaps, (p, x) => {
    const target = targetIndex.get(x.targetId)!.index;
    const link = jumpTo(`s5-target[${target}]`, l("Voir les étapes", "See steps") + invisible(" · " + ref.target(x.targetId)));
    return `<section><p><strong>${slot(p + "-target", x.targetId)}</strong> · ${why(x.reason)}</p>`
      + `<code>${slot(p + "-reason", x.reason)}</code> · ${link}</section>`;
  });
  const issue = gapMismatch ? '<p class="warn">'
    + l("La liste et les états enregistrés diffèrent. Consultez ", "This list differs from the recorded states. See ")
    + jumpTo("executions", l("les données des cibles", "the target records")) + ".</p>" : "";
  const missing = outside.size ? Array.from(outside.keys(), s =>
    `<p>${ref.page(s)} · ${processesFor(s).map(ref.process).join(", ")}</p>`).join("") : none;
  const documents = run.sample.documents.length ? run.sample.documents.map((_, i) => {
    const name = l("Données du document", "Document details") + " " + number("document", i + 1);
    return `<p>${ref.document(i)} · ${jumpTo(`s4-document[${i}]`, name)}</p>`;
  }).join("") : none;
  const sub = (id: keyof typeof sections) => jumpTo(id, `<span>${sections[id]}</span>${jump}`, "subLink");
  const details = `<section class="gaps"><h3>${label("notCoveredHeading")}</h3>
      <section id="gaps"><h4>${l("Cibles non atteintes", "Unreached targets")}</h4>${issue}${unreached}</section>
      <section id="missing"><h4>${l("Étapes distinctes hors échantillon", "Distinct steps outside the sample")}</h4>${missing}</section>
      <section id="paper"><h4>${label("documents")}</h4>${documents}</section>
      <p class="footNav">${sub("manual")} ${sub("untested")}</p></section>`;
  const limits = `<h3>${label("sampleUnverifiableHeading")}</h3><ul class="limits">`
    + SAMPLE_UNVERIFIABLE_TEXT.map(s => `<li>${escapeText(s[lang])}</li>`).join("") + "</ul>";
  return chapter("s1", chapterHead(sections.s1)
    + `<section class="scopeGrid"><section><h3>${label("coveredHeading")}</h3><dl>${counts}</dl>`
    + `<p class="hint">${label("testsDecidedNote")}</p></section>${details}</section>${limits}`
    + `<p class="footNav">${sub("s4")} ${sub("s2")}</p>`);
}

function manifest(m: RunFile["manifest"], lang: Lang): string {
  const { field } = fields(lang);
  return `<dl>${field("tool", "s3-tool", m.toolVersion)}</dl>`
    + m.rulesets.map((ruleset, i) => {
      const id = `s3-ruleset[${i}]`;
      return `<dl id="${id}">` + field("rulesetId", `${id}-id`, ruleset.id)
        + field("rulesetVersion", `${id}-version`, ruleset.version)
        + field("commit", `${id}-commit`, ruleset.sourceCommit) + "</dl>";
    }).join("")
    + "<dl>" + field("axe", "s3-axe", m.versions.axeCore)
    + field("playwright", "s3-playwright", m.versions.playwright)
    + field("browser", "s3-browser", m.versions.browser)
    + field("os", "s3-os", m.os) + field("locale", "s3-locale", m.locale)
    + field("start", "s3-start", m.startedAt) + field("end", "s3-end", m.endedAt) + "</dl>";
}

function appendices(v: View): string {
  const { l, label, chip, lang, chapterHead, sections, index: { run } } = v;
  const sheet = (title: string, body: string, id: string) => disclosure("appendix",
    `<strong>${title}</strong>`, `<section class="technical" id="${id}">${body}</section>`);
  const technical = chapter("s4", chapterHead(sections.s4)
    + sheet(l("Échantillon et réglages", "Sample and settings"), inventory(run, lang), "inventory")
    + sheet(l("Cibles et étapes", "Targets and steps"), executions(run.targets, lang), "executions")
    + sheet(l("Versions et exécution", "Versions and run"), manifest(run.manifest, lang), "s3"));
  const intro = `<p>${label("legendLetters")}</p><p>${label("legendNt")}</p><p>${label("legendAggregates")}</p>`;
  const statuses = statusOrder.map(s => `<dt>${chip(s)}</dt><dd><code>${s}</code></dd>`).join("");
  const reasons = Object.entries(REASON_LABELS).map(([code, text]) =>
    `<dt><code>${code}</code></dt><dd>${escapeText(text[lang])}</dd>`).join("");
  const legend = chapter("s2", chapterHead(sections.s2) + intro
    + `<h3>${label("statuses")}</h3><dl class="legendList">${statuses}</dl>`
    + sheet(label("reasons"), `<dl>${reasons}</dl>`, "reasons") + `<p class="hint">${label("encoding")}</p>`);
  return technical + legend;
}

export function renderReportHtml(run: RunFile, catalogue: Catalogue, lang: Lang): string {
  const view = reportView(run, catalogue, lang);
  const title = view.l("Par tâche", "By task") + " · " + view.label("title") + " · rgaa-assist";
  const main = [overview(view), failureList(view), workLists(view), pageSheets(view), criteria(view), scope(view), appendices(view)];
  return numberOccurrences(`<!doctype html><html lang="${lang}"><head><meta http-equiv="Content-Security-Policy" content="${REPORT_CSP}">`
    + `<meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${title}</title><style>${REPORT_CSS}</style></head>`
    + `<body>${masthead(view)}<main class="frame">${main.join("")}</main>`
    + `<footer class="frame"><p>rgaa-assist · RGAA 4.1.2 · DINUM · <span lang="fr">Licence Ouverte 2.0</span></p>`
    + `${view.backToTop()}</footer></body></html>`);
}
