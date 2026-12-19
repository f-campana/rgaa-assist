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
    await destinations("#gaps .warn a", "executions");
    expect(await texts("#missing > p")).toEqual(["retiree · Visit, Shared"]);
    expect(await texts("#desk .mapMissing strong")).toEqual(["retiree", "retiree"]);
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
