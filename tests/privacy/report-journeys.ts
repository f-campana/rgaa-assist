/**
 * Q107 reader examples, independent of the full event projection. These
 * assertions name the intended destinations and units for the CLI fixtures
 * directly. Browser operation and the human worksheet are separate checks.
 */
import type { Page } from "playwright";
import { expect } from "vitest";
import type { Lang } from "../../src/report/text.ts";
import type { ReportFixture } from "./fixtures/report-html.ts";

type Link = { getAttribute(name: string): string | null };
export async function checkJourney(page: Page, lang: Lang, journey: NonNullable<ReportFixture["journey"]>) {
  const fr = lang === "fr";
  const empty = fr ? "Aucune observation enregistrée pour ce test." : "No observation was recorded for this test.";
  const texts = (selector: string) => page.locator(selector).allTextContents();
  const destinations = async (selector: string, ...targets: string[]) => {
    const links = await page.locator(selector).evaluateAll(nodes => nodes.map(n => (n as Link).getAttribute("href")));
    expect(links, selector).toEqual(targets.map(id => "#" + id));
  };
  if (journey === "workload") {
    expect(await texts("#desk .decision")).toEqual([fr
      ? "Aucun test n’a été tranché automatiquement. Limites"
      : "No test received an automatic decision. Limits"]);
    expect(await texts("#desk .primaryRoute strong, #desk .ntRoute strong")).toEqual(["642", "132"]);
    expect(await page.locator("#manual .assignment").count()).toBe(642);
    expect(await page.locator("#untested .assignment").count()).toBe(132);
    expect(await texts("#manual .taskGroup:first-of-type > summary .measure > span")).toEqual(fr
      ? ["48 entrées", "16 tests distincts", "3 cibles"]
      : ["48 entries", "16 distinct tests", "3 targets"]);
    expect(await page.locator("#review-0 .assignment").count()).toBe(48);
    expect(await page.locator("#failures > *").count()).toBe(0);
    return;
  }
  if (journey === "missing") {
    // A saved failure with no linked observation has a local record. It
    // cannot supply evidence of an observed source on any other page.
    expect(await texts(".faultState > .evidenceMeta")).toEqual([empty]);
    expect(await page.locator(".mapEffect, .pageEffect, .where, .impact").count()).toBe(0);
    expect(await texts(".mapMissing strong")).toEqual(["absent"]);
    return;
  }
  if (journey === "tasks") {
    // Same test, different states. One record exists for 1.3.8, while
    // both identical requests on detail need the same criterion context.
    const criterion = "s6-i[2]-j[0]";
    const record = "s7-r[0]-p[4]-t[7]-f[63]";
    await destinations("#review-0-target-0 .taskStart a", "s1-review[2]");
    await destinations('[id="s1-review[1]"] .taskRef', "s7-r[0]-p[0]-t[0]-f[21]");
    await destinations('[id="s1-review[2]"] .taskRef, [id="s1-review[3]"] .taskRef', criterion, criterion);
    await destinations(`[id="${criterion}"] .returnHome a`, "s1-review[2]", "s1-review[3]", "s1-nottested[1]");
    expect(await texts('[id="s1-review[2]"] .question[lang="fr"] code')).toEqual(["<canvas>", "<canvas>", "</canvas>"]);
    expect(await texts('[id="s1-review[6]"] .question li')).toHaveLength(4);
    await destinations('[id="s1-review[0]"] .taskRef', record);
    await destinations(`[id="${record}"] a.resume`, "s1-review[0]", "s1-review[4]", "s1-nottested[0]");
    expect(await texts(`[id="${record}"] .arrival.empty`)).toEqual([
      "horaires/detail · " + (fr ? "Critère" : "Criterion") + " 1.6 · " + empty,
    ]);
    await destinations('[id="s1-review[5]"] .taskRef', "s6-i[46]-j[0]");
    await destinations('[id="s6-i[46]-j[0]"] .returnHome a', "s1-review[5]");
    expect(await texts('[id="s6-i[3]-j[0]"] .resultLine .tag')).toEqual(fr
      ? ["NT à vérifier", "NT non testé"] : ["NT needs review", "NT not tested"]);
    await destinations("#desk .journey ol .mapName a", "page-0", "page-1", "page-0", "page-0");
    await destinations("#desk .stateNames a.warn", "s5-target[2]");
    expect(await texts("#page-1 .pageTarget .warn")).toEqual([fr
      ? "Cible non atteinte. Aucun motif dans la liste." : "Target not reached. No reason on the list."]);
    expect(await page.locator('[id="s7-r[0]-p[0]"] > summary').textContent()).toContain(
      fr ? "17 fiches de test" : "17 test records",
    );
    await destinations("#gaps .warn a", "executions");
    expect(await texts("#missing > p")).toEqual(["retiree · Visit, Shared"]);
    expect(await texts("#desk .mapMissing strong")).toEqual(["retiree", "retiree"]);
    return;
  }

  if (journey === "unassigned") {
    expect(await texts("#desk .scopeLine")).toEqual([fr ? "1 page · 1 cible examinée" : "1 page · 1 target examined"]);
    expect(await texts('#s1 [data-slot^="s1-target["]')).toEqual(["notice/initial", "notice/initial"]);
    expect(await texts('#s1 [data-slot^="s1-page["]')).toEqual(["notice", "notice"]);
    expect(await texts("#desk .ntRoute .rowHint")).toEqual([fr
      ? "Cibles atteintes, couverture à vérifier" : "Targets reached, check the coverage list"]);
    expect(await texts("#page-0 .pageEffect strong")).toEqual(["Same · book", "Same · alert"]);
    expect(await texts("#desk .journey ol")).toHaveLength(3);
    expect((await texts("#desk .procTitle")).slice(0, 2)).toEqual(["Same · book", "Same · alert"]);
    expect(await texts('#inventory h4 [data-slot^="count-page["]')).toEqual(["1", "2", "3", "4", "5", "6", "7"]);
    await destinations("#page-0 .pageEffect a", "fault-2", "fault-3");
    expect(await texts('[id="s6-i[46]-j[0]"] .cross strong')).toEqual(["Same · book", "Same · alert"]);
    expect(await texts('#theme-8 > summary .changed')).toEqual(fr
      ? ["1 écart avec parcours · 1 échec lié au parcours", "1 écart sans parcours"]
      : ["1 change with processes · 1 process failure", "1 difference without a process"]);
    expect(await texts('[id="s6-crit[46]"] > summary .paired')).toEqual(fr
      ? ["notice · réussi sur la page · échoué avec parcours", "compte · réussi sur la page · échoué sans parcours"]
      : ["notice · passed on page · failed with process", "compte · passed on page · failed without a process"]);
    expect(await texts('[id="s6-i[46]-j[5]"] .resultLine .tag')).toEqual(fr
      ? ["C réussi", "NC échoué"] : ["C passed", "NC failed"]);
    expect(await texts('[id="s6-i[46]-j[5]"] .collective .combined')).toEqual([fr
      ? "Les deux résultats enregistrés diffèrent. Cette page ne fait partie d’aucun parcours."
      : "The two saved results differ. This page belongs to no process."]);
    expect(await texts("#page-5 .fromTo")).toEqual([fr
      ? "réussi sur la page → échoué enregistré sans parcours" : "passed on this page → failed recorded without a process"]);
    await destinations('[id="s6-i[46]-j[5]"] .where a');
    return;
  }
  if (journey === "multiple") {
    await destinations("#desk .stateNames a.warn", "s1-notexamined[0]");
    await destinations("#page-1 .pageTarget .warn a", "s1-notexamined[0]", "s1-notexamined[1]");
    expect(await page.locator("#page-1 .pageTarget .warn").textContent()).toContain(fr
      ? "Cible non atteinte. Plusieurs entrées dans la liste." : "Target not reached. Several entries on the list.");
    return;
  }
  if (journey === "sources") {
    expect(await page.locator("#failures .faultBlock").count()).toBe(4);
    await destinations("#page-0 .pageEffect a", "fault-0", "fault-1", "fault-0");
    await destinations('[id="s6-i[0]-j[0]"] .where a', "fault-0", "fault-1");
    expect(await page.locator("#fault-2 .impact, #fault-3 .impact").count()).toBe(0);
    expect(await texts('#gaps [data-slot$="-reason"]')).toEqual(["target_not_established", "expect_already_met"]);
    await destinations("#gaps .warn a", "executions");
    await destinations("#desk .stateNames a.warn");
    expect(await texts('#desk a[href="#gaps"]')).toEqual([fr
      ? "2 entrées dans la liste des cibles non atteintes" : "2 entries in the unreached list"]);
    await destinations("#page-2 .pageTarget .warn a", "s1-notexamined[0]", "s1-notexamined[1]");
    expect(await page.locator("#page-2 .pageTarget .warn").textContent()).toContain(fr
      ? "Cible atteinte, mais signalée comme non atteinte dans la liste." : "Target reached, but listed as unreached.");
    return;
  }

  // Booking and Alerts share notice. One combined result for 8.5, but
  // only Booking names the title defect. No process verdict is inferred.
  await destinations("#desk .mapEffect a", "fault-2", "fault-3", "fault-4", "fault-0");
  expect(await texts("#page-0 .pageEffect strong")).toEqual(["Booking", "Alerts"]);
  await destinations("#page-0 .pageEffect a", "fault-2", "fault-3");
  expect(await texts('[id="s6-i[46]-j[0]"] .resultLine .tag')).toEqual(fr
    ? ["C réussi", "NC échoué"] : ["C passed", "NC failed"]);
  await destinations('[id="s6-i[46]-j[0]"] .where a', "fault-2");
  expect(await texts("#fault-2 .evidence pre")).toEqual(["<title></title>"]);
  // Inscription's field and the image on recherche have separate routes.
  await destinations("#page-4 .localFaults a", "fault-4");
  await destinations("#page-4 .pageEffect a", "fault-0");
  expect(await page.locator('[id="s7-r[0]-p[3]"] > summary').textContent()).toContain(
    fr ? "16 fiches de test" : "16 test records",
  );
  expect(await texts("#fault-0 .stateKey strong")).toEqual(["recherche/initial", "recherche/menu-ouvert"]);
  expect(await texts("#fault-0 .locator code")).toEqual(Array(2).fill("main > ul > li:nth-of-type(2) > img"));
  await destinations('[id="s1-review[0]"] .taskRef', "s7-r[0]-p[3]-t[4]-f[4]");
  await destinations('[id="s7-r[0]-p[3]-t[4]-f[4]"] .resume', "s1-review[0]");
  await destinations('[id="s1-review[2]"] .taskRef', "s6-i[44]-j[6]");
  expect(await page.locator("#failures .faultBlock").count()).toBe(5);
  expect(await page.locator('[id="s7-r[0]-p[13]"]').count()).toBe(0);
  expect(await texts("#fault-1 .checkHeading code")).toEqual(["custom/language", "custom/uncertain", "custom/secondary"]);
  expect(await texts('#fault-1 [data-slot$="-outcome"]')).toEqual(["fault", "cannot_tell", "error"]);
  const prints = await texts('#fault-1 [data-slot$="-fingerprint"]');
  expect(prints.join() === ["fingerprint language", "fingerprint uncertain", "qx276-secondary"].join()).toBe(true);
  expect(await texts("#failures .faultState > .notice")).toEqual([fr
    ? "La session enregistrée a été chargée dans le contexte de cette cible."
    : "The saved session was loaded into this target's context."]);
}
