/** S7 has two reading locations, with a single full path for each finding.
 * Failures keep the original target and observation positions when moved. */
import type { CriterionOnPage, Evidence, Finding, Observation } from "../schema/run.ts";
import { criterionOf, key, ordered, pageOf, type At, type FaultGroup } from "./html-index.ts";
import { chapter, count, disclosure, invisible, jump, jumpTo, up, type View } from "./html-view.ts";
import { resumeFor } from "./html-work.ts";

function evidence(v: View, item: Evidence, path: string): string {
  const { label, slot } = v;
  const value = (name: "note" | "snippet" | "locator" | "kind" | "redactions") => slot(path + "-" + name, item[name]);
  const note = item.note === undefined ? "" : `<p lang="en" class="obNote">${value("note")}</p>`;
  const snippet = item.snippet === undefined ? "" : `<pre><code>${value("snippet")}</code></pre>`;
  const selector = item.locator === undefined ? "" : `<p class="locator">${label("locator")} <code>${value("locator")}</code></p>`;
  const meta = `<p class="evidenceMeta"><code>${value("kind")}</code> · ${label("redactions")} ${value("redactions")}</p>`;
  return `<section class="evidence" id="${path}">${note}${snippet}${selector}${meta}</section>`;
}

function observation(v: View, { item: record, index }: At<Observation>, parent: string): string {
  const { l, slot, field, ref } = v;
  const path = `${parent}-o[${index}]`;
  const outcomes = {
    fault: l("Défaut relevé", "Fault found"),
    no_fault: l("Aucun défaut relevé par cette vérification", "No fault found by this check"),
    cannot_tell: l("Sans conclusion", "Inconclusive"),
    inapplicable: l("Vérification non applicable", "Check inapplicable"),
    error: l("Erreur de vérification", "Check error"),
  };
  const title = `<p class="checkHeading"><strong>${outcomes[record.outcome]}</strong> <code>${slot(path + "-check", record.checkId)}</code></p>`;
  const items = record.evidence.length
    ? record.evidence.map((e, j) => evidence(v, e, `${path}-e[${j}]`)).join("")
    : `<p class="evidenceMeta">${l("Aucune pièce jointe à cette observation.", "No evidence was recorded for this observation.")}</p>`;
  const meta = "<dl>" + field("outcome", path + "-outcome", record.outcome)
    + field("fingerprint", path + "-fingerprint", record.fingerprint) + "</dl>";
  const more = disclosure("records", l("Données de la vérification", "Check data")
    + invisible(" · " + ref.check(index) + " · " + ref.target(record.targetId)), meta);
  return `<section class="observation" id="${path}">${title}${items}${more}</section>`;
}

function technicalRecord(v: View, finding: Finding, path: string): string {
  const { field, pair, slot, none, joinSlots, ref, l } = v;
  const meta = field("status", path + "-status", finding.status)
    + pair("reasons", finding.reason === undefined ? none : slot(path + "-reason", finding.reason))
    + field("complete", path + "-complete", finding.complete)
    + pair("notRun", joinSlots(path + "-notrun", finding.notRun));
  const test = ref.test(finding.test);
  const target = ref.target(finding.targetId);
  const identity = finding.status === "failed" ? target + " · " + test : test + " · " + target;
  return disclosure("records", l("Relevé technique", "Technical record") + invisible(" · " + identity), `<dl>${meta}</dl>`);
}

function sessionNotice(v: View, target: string): string {
  return v.index.targetIndex.get(target)!.item.sessionLoaded ? `<p class="notice">${v.label("sessionNotice")}</p>` : "";
}

function noObservation(v: View): string {
  return v.l("Aucune observation enregistrée pour ce test.", "No observation was recorded for this test.");
}

function faultState(v: View, { item: finding, index }: At<Finding>): string {
  const { label, slot, l, number, ref } = v;
  const { test, targetId } = finding;
  const path = v.index.findingId(test, targetId);
  const records = ordered(finding.observations, v.index.observations);
  const faults = records.filter(o => o.item.outcome === "fault");
  const other = records.filter(o => o.item.outcome !== "fault");
  const more = other.length ? disclosure("records", l("Autres vérifications", "Other checks") + " · " + number("checks", other.length)
    + invisible(" · " + ref.test(test) + " · " + ref.target(targetId)), other.map(o => observation(v, o, path)).join("")) : "";
  const empty = records.length ? "" : `<p class="evidenceMeta">${noObservation(v)}</p>`;
  const state = `<p class="stateKey">${label("target")} <strong>${slot(`s0-f[${index}]-target`, targetId)}</strong> · `
    + `${label("test")} ${slot(path + "-test", test)}</p>`;
  return `<section id="${path}" class="faultState">${state}${sessionNotice(v, targetId)}${empty}`
    + faults.map(o => observation(v, o, path)).join("") + more + technicalRecord(v, finding, path)
    + resumeFor(v, test, targetId) + "</section>";
}

function faultArticle(v: View, group: FaultGroup): string {
  const { l, ref, label, pageLink, number, targetsWord, sections } = v;
  const { page, test, items, id } = group;
  const criterion = criterionOf(test);
  const affected = v.failures.affected.get(group) ?? [];
  const impact = affected.length
    ? `<section class="impact"><p><strong>${l("Effet sur le parcours", "Effect on the process")}</strong></p><p>`
      + l("Cet échec affecte aussi le résultat du critère sur ", "The fault also affects the criterion result on ")
      + affected.map(p => pageLink(p, criterion)).join(", ") + ". "
      + l("Le défaut observé se situe sur ", "The observed fault is on ") + ref.page(page) + ".</p></section>"
    : "";
  const caption = `<h3>${pageLink(page)} <span class="dot">/</span> ${label("test")} ${ref.test(test)}</h3>`;
  const help = jumpTo(v.index.cellId(criterion, page), l("Voir le critère ", "View criterion ")
    + ref.criterion(criterion) + invisible(" · " + ref.page(page)) + jump);
  return `<section id="${id}" class="faultBlock"><section class="faultTitle">${caption}`
    + `<p>${number("targets", items.length)} ${targetsWord(items.length)}</p></section>`
    + `<section class="faultCopy"><p class="quoted"><strong>${ref.criterion(criterion)}</strong> · ${ref.title(criterion)}</p>`
    + items.map(t => faultState(v, t)).join("") + impact
    + `<p class="footNav">${help}${jumpTo("failures", up + sections.failures)}</p></section></section>`;
}

export function failureList(v: View): string {
  const { l, sections, ref, chapterHead, failures: { faults } } = v;
  if (!faults.length) return '<section id="failures"></section>';
  const lead = l("Un même test en échec sur plusieurs états d’une page est présenté une seule fois. Le détail conserve chaque état.",
    "The same failed test across states of one page is grouped here. The detail preserves every state.");
  const links = faults.map(g => `<li>${jumpTo(g.id, ref.page(g.page) + " · " + ref.test(g.test))}</li>`).join("");
  return chapter("failures", chapterHead(sections.failures, lead) + `<ul class="shortcuts">${links}</ul>`
    + faults.map(g => faultArticle(v, g)).join(""));
}

function testRow(v: View, finding: Finding): string {
  const { l, ref, label, chip, slot, why } = v;
  const { test, targetId } = finding;
  if (finding.status === "failed") {
    const group = v.failures.groups.get(key(test, pageOf(targetId)))!;
    const link = jumpTo(group.id, l("Voir le défaut du test ", "See the fault for test ")
      + ref.test(test) + " · " + ref.target(targetId) + jump, "faultLink");
    return `<li class="testRow">${link}</li>`;
  }
  const path = v.index.findingId(test, targetId);
  const items = ordered(finding.observations, v.index.observations);
  const heading = `<p class="testHeading"><strong>${label("test")} ${slot(path + "-test", test)}</strong> `
    + `${chip(finding.status)} <span>${finding.reason ? why(finding.reason) : ""}</span></p>`;
  const context = `<p class="arrival${items.length ? "" : " empty"}">${ref.target(targetId)} · ${l("Critère ", "Criterion ")}`
    + ref.criterion(criterionOf(test)) + (items.length ? "" : " · " + noObservation(v)) + "</p>";
  return `<li class="testRow" id="${path}">${context}${heading}` + items.map(o => observation(v, o, path)).join("")
    + `<section class="recordFoot">${technicalRecord(v, finding, path)}${resumeFor(v, test, targetId)}</section></li>`;
}

export function testBlock(v: View, { item: page, index }: At<CriterionOnPage>): string {
  const { slot, chip, field, pair, joinSlots, l, ref, number } = v;
  const base = `s7-r[0]-p[${index}]`;
  const targets = ordered(page.targets.map(t => key(page.criterion, t)), v.index.targets);
  const rows = targets.map(({ item: target, index: i }) => {
    const path = `${base}-t[${i}]`;
    const title = `<p class="tgtHead"><strong>${slot(path + "-target", target.targetId)}</strong> ${chip(target.status)}</p>`;
    const meta = "<dl>" + field("status", path + "-status", target.status)
      + pair("reasons", joinSlots(path + "-reason", target.reasons)) + field("complete", path + "-complete", target.complete)
      + pair("notRun", joinSlots(path + "-notrun", target.notRun)) + "</dl>";
    const records = disclosure("records", l("Données de la cible", "Target data") + invisible(" · " + ref.target(target.targetId)), meta);
    const findings = ordered(target.tests.map(test => key(test, target.targetId)), v.index.findings);
    return `<section class="targetOut" id="${path}">${title}${sessionNotice(v, target.targetId)}${records}`
      + `<ul class="testList">${findings.map(f => testRow(v, f.item)).join("")}</ul></section>`;
  });
  const n = targets.reduce((sum, t) => sum + new Set(t.item.tests).size, 0);
  const units = count(n, l("fiche de test", "test record"), l("fiches de test", "test records"));
  const title = `<strong>${l("Tests et observations", "Tests and observations")}</strong> <span>${number("tests", n)} ${units}</span>`;
  return disclosure("testGroup", title + invisible(" · " + ref.criterion(page.criterion) + " · " + ref.page(page.pageId)), rows.join(""), base);
}
