/**
 * M4 P9. Audit the generated document, independently of the synthetic
 * findings it describes. Both fixture helpers confine requests to loopback.
 * This is the automated part of spec §12. Human review remains separate.
 */
import { AxeBuilder } from "@axe-core/playwright";
import type { Browser } from "playwright";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { allProviders } from "../../src/checks/index.ts";
import { launchBrowser } from "../../src/engine/browser.ts";
import { examineFixture, withTarget } from "../../src/engine/testing/index.ts";
import { renderReportHtml } from "../../src/report/html.ts";
import { checkRun } from "../../src/report/input.ts";
import { loadRgaa412 } from "../../src/rulesets/rgaa-4.1.2/index.ts";
import { build, SEVERAL } from "../fixtures/grid-run.ts";
import { toBytes } from "../fixtures/report-run.ts";

let browser: Browser;
beforeAll(async () => { browser = await launchBrowser(); });
afterAll(async () => { await browser?.close(); });

const plugin = loadRgaa412();
const coverage = [...plugin.coverage.entries.values()];

describe.each(["en", "fr"] as const)("report.html self-audit (%s)", lang => {
  const run = build(SEVERAL, lang);
  // A run of spaces near a line break must wrap inside its evidence block.
  run.observations[2].evidence[0].snippet = "<span>" + " ".repeat(24) + "text</span>";
  const checked = checkRun(toBytes(run));
  if (!checked.ok) throw new Error("Report fixture rejected");
  const files = { "report.html": renderReportHtml(checked.run, checked.catalogue, lang) };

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

  it("checks the rendered page with axe's WCAG A and AA rules through 2.2", async () => {
    await withTarget(files, async ({ page }, { blockedRequests }) => {
      const result = await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22a", "wcag22aa"])
        .analyze();
      expect(blockedRequests).toEqual([]);
      for (const { id, nodes } of result.incomplete) {
        console.warn("Manual review", lang, id, nodes.map(n => n.target));
      }
      expect(result.passes.map(r => r.id)).toEqual(expect.arrayContaining(["html-has-lang", "link-name", "target-size"]));
      expect(result.violations.map(r => [r.id, r.nodes.length])).toEqual([]);
    }, { browser, page: "report.html" });
  }, 90_000);

  it("supports keyboard jumps, narrow layouts, enlarged text and print", async () => {
    await withTarget(files, async ({ page }, { blockedRequests }) => {
      expect(await page.locator("html").getAttribute("lang")).toBe(lang);
      expect(await page.getByRole("heading", { level: 1 }).innerText()).toBe(
        lang === "en" ? "Automated checks" : "Vérifications automatiques",
      );
      const nav = page.getByRole("navigation");
      expect(await nav.getByRole("link").count()).toBe(7);
      const tabTo = async (href: string) => {
        await page.keyboard.press("Tab");
        const focused = page.locator("a:focus-visible");
        expect(await focused.getAttribute("href", { timeout: 2000 })).toBe(href);
        expect(await page.evaluate("parseFloat(getComputedStyle(document.activeElement).outlineWidth)")).toBeGreaterThan(0);
      };
      const follow = async (id: string) => {
        await page.keyboard.press("Enter");
        await page.waitForURL(url => url.hash === "#" + id, { timeout: 2000 });
        const box = await page.locator(":target").boundingBox();
        expect(box?.y).toBeGreaterThanOrEqual(0);
        expect(box?.y).toBeLessThan(800);
      };
      await tabTo("#s1");
      await follow("s1");
      await tabTo("#contents");
      await follow("contents");
      await tabTo("#s1");
      await follow("s1");
      await tabTo("#contents");
      await tabTo("#limits");
      await follow("limits");
      await tabTo("#contents");
      expect(await page.locator("#s2 > a:focus-visible").count()).toBe(1);

      const checkWidth = async () => {
        const overflow = await page.evaluate("document.documentElement.scrollWidth - document.documentElement.clientWidth");
        expect(overflow).toBe(0);
        // A space hanging into a margin can escape the document-width check.
        const fragments = await page.evaluate(`(() => {
          const blocks = new Set();
          const hanging = [];
          for (const slot of document.querySelectorAll("[data-slot]")) {
            const block = slot.closest("dd, h3, code");
            if (!block) continue;
            const bounds = block.getBoundingClientRect();
            for (const rect of slot.getClientRects()) {
              if (!rect.width) continue;
              blocks.add(block.localName);
              const excess = Math.max(bounds.left - rect.left, rect.right - bounds.right);
              if (excess > 1) hanging.push({ slot: slot.dataset.slot, excess });
            }
          }
          return { blocks: [...blocks].sort(), hanging };
        })()`);
        expect(fragments, JSON.stringify(page.viewportSize())).toEqual({ blocks: ["code", "dd", "h3"], hanging: [] });
      };
      for (const width of [1280, 1024, 760, 320]) {
        await page.setViewportSize({ width, height: 800 });
        await checkWidth();
      }
      // A text-resizing probe only. Browser zoom and print pagination need human review.
      const larger = await page.addStyleTag({ content: "html { font-size: 200% !important }" });
      expect(await page.evaluate("getComputedStyle(document.documentElement).fontSize")).toBe("32px");
      await checkWidth();
      await larger.evaluate(el => el.remove());

      await page.setViewportSize({ width: 760, height: 1000 });
      await page.emulateMedia({ media: "print" });
      expect(await nav.isVisible()).toBe(false);
      expect(await page.locator("main > section > h2:visible").count()).toBe(7);
      expect(await page.locator("#s1 .notice").isVisible()).toBe(true);
      expect(await page.locator("#s7 h4").first().isVisible()).toBe(true);
      await checkWidth();
      expect(blockedRequests).toEqual([]);
    }, { browser, page: "report.html" });
  }, 30_000);
});
