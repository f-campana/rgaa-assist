/**
 * M4 P9. Audit the generated document, independently of the synthetic
 * findings it describes. Both fixture helpers confine requests to loopback.
 * This is the automated part of spec §12. Human review remains separate.
 */
import { AxeBuilder } from "@axe-core/playwright";
import type { Browser, Page } from "playwright";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { allProviders } from "../../src/checks/index.ts";
import { launchBrowser } from "../../src/engine/browser.ts";
import { examineFixture, withTarget, type FixtureFiles } from "../../src/engine/testing/index.ts";
import { renderReportHtml } from "../../src/report/html.ts";
import { checkRun } from "../../src/report/input.ts";
import type { RunFile } from "../../src/schema/run.ts";
import { toBytes } from "../fixtures/report-run.ts";
import { auditRun, coverage, libraryRun, plugin, processRun } from "./fixtures.ts";
import { keyboard } from "./keyboard.ts";
import { checkLayout, expandAll } from "./layout.ts";

let browser: Browser;
beforeAll(async () => { browser = await launchBrowser(); });
afterAll(async () => { await browser?.close(); });

function report(run: RunFile) {
  const checked = checkRun(toBytes(run));
  if (!checked.ok) throw new Error(checked.message);
  return { "report.html": renderReportHtml(checked.run, checked.catalogue, run.sample.project.reportLanguage) };
}

async function inspect(files: FixtureFiles, check: (page: Page) => Promise<void>) {
  await withTarget(files, async ({ page }, { blockedRequests, execution }) => {
    expect(execution.sessionLoaded).toBe(false);
    page.setDefaultTimeout(3_000);
    await check(page);
    expect(blockedRequests).toEqual([]);
  }, { browser, page: "report.html" });
}

describe.each(["en", "fr"] as const)("report.html self-audit (%s)", lang => {
  const files = report(auditRun(lang));
  const library = report(libraryRun(lang));
  const processes = report(processRun(lang));
  const fr = lang === "fr";

  it("runs every provider and derives findings at enabled and candidate levels", async () => {
    const providers = allProviders();
    const { execution, observations, blockedRequests } = await examineFixture(providers, files, { browser, page: "report.html" });
    expect(blockedRequests).toEqual([]);
    expect(execution.sessionLoaded).toBe(false);
    expect(observations.map(o => o.checkId).sort()).toEqual(providers.flatMap(p => p.checks.map(c => c.id)).sort());
    expect(observations.filter(o => o.outcome === "error" || o.outcome === "fault").map(o => o.checkId)).toEqual([]);

    for (const mode of ["enabled", "candidate"] as const) {
      // As in the evaluation harness, only the in-memory copy changes.
      const entries = coverage.map(entry => ({ entry: { ...entry, enabled: entry[mode] }, level: entry[mode] }));
      const result = plugin.deriveFindings({ target: execution, observations, entries });
      if (!result.ok) throw new Error(JSON.stringify(result.rejections));
      expect(result.findings).toHaveLength(coverage.length);
      expect(result.findings.filter(f => f.status === "failed").map(f => f.test)).toEqual([]);
      if (mode === "candidate") {
        // A map of disabled entries alone would trivially have no failures.
        for (const test of ["8.5.1", "10.1.1", "10.1.2"]) {
          expect(result.findings).toContainEqual(expect.objectContaining({ test, status: "passed", complete: true }));
        }
      }
    }
  }, 90_000);

  it("checks closed and expanded reports with axe's WCAG A and AA rules through 2.2", async () => {
    await inspect(files, async page => {
      expect(await page.locator("details[open]").count()).toBe(0);
      expect(await page.locator("#manual .taskRef:visible").count()).toBe(0);
      let links = 0;
      for (const expanded of [false, true]) {
        if (expanded) {
          await page.setViewportSize({ width: 320, height: 800 });
          await expandAll(page);
        }
        const result = await new AxeBuilder({ page })
          .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22a", "wcag22aa"])
          .analyze();
        for (const { id, nodes } of result.incomplete) {
          console.warn("Manual review", lang, { expanded }, id, nodes.map(n => n.target));
        }
        expect(result.violations.map(r => [r.id, r.nodes.slice(0, 3).map(n => n.target)])).toEqual([]);
        // The provider suite runs on the initial document. Also check the
        // heading-like paragraph heuristic on evidence revealed later.
        if (expanded) {
          const headings = await new AxeBuilder({ page }).withRules(["p-as-heading"]).analyze();
          expect(headings.violations.flatMap(r => r.nodes.map(n => n.target))).toEqual([]);
          expect(headings.passes.map(r => r.id)).toContain("p-as-heading");
        }
        expect(result.passes.map(r => r.id)).toEqual(expect.arrayContaining(["html-has-lang", "link-name", "target-size"]));
        // Prove the second scan exercised links behind disclosures.
        const tested = result.passes.find(r => r.id === "link-name")!.nodes.length;
        expect(tested).toBeGreaterThan(links);
        links = tested;
      }
    });
  }, 150_000);

  it("supports keyboard jumps, narrow layouts, enlarged text, spacing and print", async () => {
    await inspect(files, async page => {
      const slots = (prefix: string) => page.locator(`#s1 [data-slot^="s1-${prefix}"]`).allTextContents();
      expect(await slots("page")).toEqual(["0", "Za.b_c-", "p"]);
      expect(await slots("target")).toEqual(["0/9-._", "0/initial", "Za.b_c-/initial", "p/initial"]);
      expect(await slots("notexamined")).toEqual(["Za.b_c-/menu", "expect_already_met"]);
      // Eight 1.1 and six 1.2 tests decided. Each 1.2 test also needs review
      // on both home targets and was not tested on the initial contact target.
      expect(await slots("tests-decided")).toEqual(["14"]);
      expect(await page.locator('#manual li[id^="s1-review"]').count()).toBe(12);
      expect(await page.locator('#untested li[id^="s1-nottested"]').count()).toBe(6);
      expect(await page.locator("html").getAttribute("lang")).toBe(lang);
      expect(await page.locator('meta[name="viewport"]').getAttribute("content")).toBe("width=device-width");
      expect(await page.title()).toContain(fr ? "Vérifications automatiques" : "Automated checks");
      expect(await page.getByRole("heading", { level: 1 }).innerText()).toBe("Site");
      const nav = page.getByRole("navigation");
      expect(await nav.getByRole("link").count()).toBe(8);
      const { tabTo, follow, skipToResults } = keyboard(page);
      await skipToResults();
      await tabTo(page.locator(".decision a"));
      await follow(page.locator("#s1"));
      await tabTo(page.locator("#s1 .backTop"));
      await follow(page.locator("#overview"));
      await tabTo(nav.getByRole("link", { name: fr ? "Légende" : "Legend" }), 9);
      await follow(page.locator("#s2"));
      await tabTo(page.locator("#s2 .backTop"));
      await checkLayout(page, lang);
    });
  }, 30_000);

  it("returns to the exact question from both a criterion and an empty test record", async () => {
    await inspect(library, async page => {
      const { tabTo, follow, skipToResults } = keyboard(page);
      expect(await page.locator(".decision").innerText()).toContain(fr
        ? "Aucun test n’a été tranché automatiquement." : "No test received an automatic decision.");
      expect(await page.locator(".primaryRoute strong").innerText()).toBe("642");
      expect(await page.locator(".ntRoute strong").innerText()).toBe("132");
      expect(await page.locator("#manual .taskGroup > summary").first().locator(".measure > span").allTextContents())
        .toEqual(fr ? ["48 entrées", "16 tests distincts", "3 cibles"] : ["48 entries", "16 distinct tests", "3 targets"]);
      expect(await page.locator("#manual .assignment").count()).toBe(642);
      expect(await page.locator("#untested .assignment").count()).toBe(132);

      await skipToResults();
      await tabTo(page.locator(".decision a"));
      await tabTo(page.locator(".primaryRoute"));
      await tabTo(page.getByRole("link", { name: fr ? /Lecteur d’écran.*48/ : /Screen reader.*48/ }));
      const panel = page.locator("#review-0-target-0");
      expect(await panel.locator("h4").textContent()).toBe("horaires/detail");
      expect(await panel.isVisible()).toBe(false);
      await follow(panel);
      await tabTo(panel.locator(".skip"));
      await tabTo(panel.locator(".taskStart a"));

      const first = panel.locator(".assignment").first();
      expect(await first.getAttribute("id")).toBe("s1-review[51]");
      await follow(first);
      const question = first.locator('.question[lang="fr"]');
      expect(await question.innerText()).toMatch(/Pour chaque image bitmap.*correctement restitué par les technologies d’assistance/);
      expect(await question.locator("code").allTextContents()).toEqual(["<canvas>", "<canvas>", "</canvas>"]);
      await tabTo(first.getByRole("link", { name: /1\.3\.8.*1\.3.*horaires\/detail/ }));
      const criterion = page.locator('[id="s6-i[2]-j[0]"]');
      expect(await criterion.isVisible()).toBe(false);
      await follow(criterion);
      expect(await criterion.locator(".cellHead").innerText()).toMatch(/horaires.*1\.3/s);
      expect(await criterion.locator(".testGroup").count()).toBe(0);
      await tabTo(criterion.getByRole("link", { name: /1\.3\.8.*horaires\/detail/ }), 20);
      await follow(first);
      await tabTo(first.locator(".taskRef"));

      const next = panel.locator(".assignment").nth(1);
      expect(await next.getAttribute("id")).toBe("s1-review[96]");
      await tabTo(next.getByRole("link", { name: /1\.6\.6.*horaires\/detail/ }));
      const record = page.locator(".targetOut").filter({ has: page.locator(".tgtHead", { hasText: "horaires/detail" }) })
        .locator(".testRow").filter({ has: page.locator(".testHeading strong", { hasText: "1.6.6" }) });
      expect(await record.isVisible()).toBe(false);
      await follow(record);
      const note = record.getByText(fr ? /Aucune observation enregistrée pour ce test/ : /No observation was recorded for this test/);
      expect(await note.isVisible()).toBe(true);
      await tabTo(record.locator("summary"));
      await page.keyboard.press("Space");
      expect(await record.locator("dl").isVisible()).toBe(true);
      await page.keyboard.press("Space");
      expect(await record.locator("dl").isVisible()).toBe(false);
      await tabTo(record.getByRole("link", { name: /1\.6\.6.*horaires\/detail/ }));
      await follow(next);
      await tabTo(next.locator(".taskRef"));
      expect(await note.isVisible()).toBe(true); // Also visible when the record is no longer :target.
    });
  }, 30_000);

  it("distinguishes a missing step, an unreached target and the two NT results", async () => {
    await inspect(library, async page => {
      const { tabTo, follow, skipToResults } = keyboard(page);
      const map = page.locator(".stepMap");
      const missing = map.locator(".mapMissing");
      expect(await missing.innerText()).toContain("confirmation");
      expect(await missing.getByRole("link").count()).toBe(0);
      await skipToResults();
      await tabTo(map.getByRole("link", { name: /menu.*reservation/ }), 15);
      await follow(page.locator('[id="s1-notexamined[0]"]'));
      expect(await page.locator(":target code").innerText()).toBe("expect_already_met");
      await tabTo(page.locator(":target a"));
      await follow(page.locator('[id="s5-target[3]"]'));
      expect(await page.locator(":target h3").innerText()).toContain("reservation/menu");
      expect(await page.locator(':target [data-slot$="-established"]').innerText()).toBe(fr ? "non" : "no");
    });
    await inspect(library, async page => {
      const { tabTo, follow, skipToResults } = keyboard(page);
      const map = page.locator(".stepMap");
      await skipToResults();
      await tabTo(map.getByRole("link", { name: "horaires", exact: true }), 12);
      const sheet = page.locator("#page-0");
      await follow(sheet);
      const differences = sheet.locator("details").filter({ hasText: fr ? "Écarts entre page" : "Differences between page" });
      await tabTo(differences.locator("summary"), 18);
      await page.keyboard.press("Enter");
      await tabTo(differences.getByRole("link", { name: /1\.4 · horaires/ }), 5);
      const cell = page.locator('[id="s6-i[3]-j[0]"]');
      await follow(cell);
      expect(await cell.locator(".resultLine .tag").allTextContents()).toEqual(fr
        ? ["NT à vérifier", "NT non testé"] : ["NT needs review", "NT not tested"]);
      expect(await cell.locator(".cross").innerText()).toContain("confirmation");
      expect(await cell.locator(".cross a").count()).toBe(1);
      await tabTo(cell.getByRole("link", { name: /reservation.*1\.4/ }));
      await follow(page.locator('[id="s6-i[3]-j[1]"]'));
    });
  }, 30_000);

  it("links to execution when an unreached target is absent from the saved list", async () => {
    const run = auditRun(lang);
    run.statements.notCovered.targetsNotExamined = [];
    await inspect(report(run), async page => {
      const { tabTo, follow, skipToResults } = keyboard(page);
      expect(await page.locator("#gaps .warn").innerText()).toContain(fr
        ? "La liste et les états enregistrés diffèrent" : "This list differs from the recorded states");
      expect(await page.locator("#gaps li").count()).toBe(0);
      await skipToResults();
      await tabTo(page.locator(".stateNames a.warn"), 15);
      await follow(page.locator('[id="s5-target[4]"]'));
      expect(await page.locator(":target h3").innerText()).toContain("Za.b_c-/menu");
    });
  }, 30_000);

  it("keeps local faults separate from process sources and preserves both states", async () => {
    for (const local of [true, false]) {
      await inspect(processes, async page => {
        const { tabTo, follow, skipToResults } = keyboard(page);
        await skipToResults();
        await tabTo(page.locator(".mapFold > summary"), 7);
        await page.keyboard.press("Enter");
        const step = page.locator(".stepMap li").filter({ has: page.getByRole("link", { name: "inscription", exact: true }) });
        await tabTo(step.getByRole("link", { name: "inscription", exact: true }));
        await tabTo(step.getByRole("link", { name: fr ? /1 échec local.*inscription/ : /1 local failure.*inscription/ }));
        if (local) {
          await follow(page.locator(".faultBlock").filter({ has: page.locator("h3", { hasText: /inscription.*11\.1\.1/ }) }));
          expect(await page.locator(":target .locator code").innerText()).toBe("form > input");
        } else {
          await tabTo(step.getByRole("link", { name: /Images 1\.1\.1.*recherche/ }));
          await follow(page.locator(".faultBlock").filter({ has: page.locator("h3", { hasText: /recherche.*1\.1\.1/ }) }));
          expect(await page.locator(":target .stateKey strong").allTextContents()).toEqual(["recherche/initial", "recherche/menu-ouvert"]);
          expect(await page.locator(":target .locator code").allTextContents()).toEqual(
            Array(2).fill("main > ul > li:nth-of-type(2) > img"),
          );
        }
      });
    }
  }, 30_000);

  it("attributes a shared page's combined result to the correct process and source", async () => {
    await inspect(processes, async page => {
      const { tabTo, follow, skipToResults } = keyboard(page);
      await skipToResults();
      await tabTo(page.locator(".mapFold > summary"), 7);
      await page.keyboard.press("Enter");
      const visits = page.locator(".stepMap li").filter({ has: page.getByRole("link", { name: "notice", exact: true }) });
      expect(await visits.count()).toBe(2);
      expect(await visits.nth(0).locator(".related a").allTextContents()).toEqual([expect.stringMatching(/8\.5\.1.*reservation/)]);
      expect(await visits.nth(1).locator(".related a").allTextContents()).toEqual([expect.stringMatching(/9\.1\.2.*rappel/)]);
      await tabTo(visits.first().getByRole("link", { name: "notice", exact: true }), 9);
      const sheet = page.locator("#page-2");
      await follow(sheet);
      expect(await sheet.locator(".pageEffect strong").allTextContents()).toEqual(["Réserver", "Alerte"]);
      await tabTo(sheet.getByRole("link", { name: /8\.5\.1.*reservation/ }));
      await follow(page.locator(".faultBlock").filter({ has: page.locator("h3", { hasText: /reservation.*8\.5\.1/ }) }));
      expect(await page.locator(":target .evidence pre").innerText()).toBe("<title></title>");
      await tabTo(page.locator(":target .impact").getByRole("link", { name: /notice.*8\.5/ }), 6);
      const cell = page.locator(".cell").filter({ has: page.locator(".cellHead", { hasText: /notice.*8\.5/ }) });
      await follow(cell);
      expect(await cell.locator(".resultLine .tag").allTextContents()).toEqual(fr ? ["C réussi", "NC échoué"] : ["C passed", "NC failed"]);
      expect(await cell.locator(".cross strong").allTextContents()).toEqual(["Réserver", "Alerte"]);
      expect(await cell.locator(".where a").allTextContents()).toEqual(["reservation · 8.5.1"]);
    });
    // The map must distinguish IDs that differ only by case after CSS is applied.
    await inspect(report(processRun(lang, "same-name")), async page => {
      await page.locator(".mapFold > summary").click();
      expect((await page.locator(".mapFold .procTitle").allInnerTexts()).slice(1, 3))
        .toEqual(["Réserver · book", "Réserver · BOOK"]);
    });
  }, 30_000);

  it("keeps the secondary outcome, evidence and fingerprint with their own check", async () => {
    await inspect(processes, async page => {
      const { tabTo, follow, skipToResults } = keyboard(page);
      for (const section of ["#manual", "#untested"]) {
        expect(await page.locator(section + " .lead").innerText()).toMatch(fr ? /^0 entrées/ : /^0 entries/);
        expect(await page.locator(section + " em").innerText()).toBe(fr ? "Néant" : "None");
      }
      await skipToResults();
      await tabTo(page.locator(".faultRoute"), 2);
      await follow(page.locator("#failures"));
      await tabTo(page.getByRole("link", { name: "compte · 8.3.1", exact: true }), 7);
      const fault = page.locator(".faultBlock").filter({ has: page.locator("h3", { hasText: /compte.*8\.3\.1/ }) });
      await follow(fault);
      const primary = fault.locator(".observation").first();
      expect(await primary.locator(".checkHeading code").innerText()).toBe("custom/8-3-default-lang-present");
      expect(await primary.locator(".checkHeading strong").innerText()).toBe(fr ? "Défaut relevé" : "Fault found");
      expect(await primary.locator('[data-slot$="-fingerprint"]').textContent()).toBe("fault-8.3.1");
      await tabTo(fault.locator("summary").filter({ hasText: fr ? "Autres vérifications" : "Other checks" }), 3);
      await page.keyboard.press("Enter");
      const secondary = fault.locator(".observation").nth(1);
      expect(await secondary.locator(".checkHeading code").innerText()).toBe("axe/html-has-lang");
      expect(await secondary.locator(".checkHeading strong").innerText()).toBe(fr ? "Erreur de vérification" : "Check error");
      expect(await secondary.locator(".obNote").innerText()).toBe("Secondary check stopped.");
      await tabTo(secondary.locator("summary"));
      await page.keyboard.press("Space");
      expect(await secondary.locator('[data-slot$="-fingerprint"]').innerText()).toBe("secondary-check");
    });
  }, 30_000);
});
