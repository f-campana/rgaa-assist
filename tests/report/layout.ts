import type { Page } from "playwright";
import { expect } from "vitest";
import type { Lang } from "../../src/report/text.ts";

export async function expandAll(page: Page) {
  // Stress the complete document. Keyboard tests exercise native toggling separately.
  await page.evaluate("document.querySelectorAll('details').forEach(el => { el.open = true })");
  expect(await page.locator("details:not([open])").count()).toBe(0);
  expect(await page.locator("#manual .taskRef:visible").count()).toBe(12);
  expect(await page.locator(".evidence pre:visible").count()).toBeGreaterThan(0);
}

async function checkWidth(page: Page, expanded: boolean) {
  // Document width alone misses hanging spaces, clipped controls and wrapped slot fragments.
  const metrics = await page.evaluate(`(() => {
    const doc = document.documentElement;
    const blocks = new Set(), hanging = [], outside = [];
    for (const control of document.querySelectorAll("a, summary")) {
      const rect = control.getBoundingClientRect();
      if (rect.width > 1 && (rect.left < -1 || rect.right > doc.clientWidth + 1)) {
        outside.push(control.getAttribute("href") || control.textContent.slice(0, 40));
      }
    }
    for (const slot of document.querySelectorAll("[data-slot]")) {
      // Screen-reader-only headings deliberately live inside a one-pixel clipping box.
      if (slot.closest(".vh")) continue;
      const block = slot.closest("pre") ?? slot.closest("dd, h3, code");
      if (!block) continue;
      const bounds = block.getBoundingClientRect();
      for (const rect of slot.getClientRects()) {
        if (!rect.width) continue;
        blocks.add(block.localName);
        const excess = Math.max(bounds.left - rect.left, rect.right - bounds.right);
        if (excess > 1) hanging.push({ slot: slot.dataset.slot, excess });
      }
    }
    return { blocks: [...blocks].sort(), hanging, outside, overflow: doc.scrollWidth - doc.clientWidth };
  })()`);
  const size = JSON.stringify(page.viewportSize());
  expect(metrics, size).toMatchObject({ hanging: [], outside: [], overflow: 0 });
  if (expanded) expect(metrics, size).toMatchObject({ blocks: ["code", "dd", "h3", "pre"] });
}

export async function checkLayout(page: Page, lang: Lang) {
  const warning = page.getByText(lang === "en"
    ? "This printout includes the sections open at print time. Open the others in the HTML file."
    : "Cette impression reprend les rubriques ouvertes au moment de l’impression. Ouvrez les autres dans le fichier HTML.");
  expect(await warning.isVisible()).toBe(false);
  for (const expanded of [false, true]) {
    if (expanded) await expandAll(page);
    for (const width of [1280, 1024, 760, 320]) {
      await page.setViewportSize({ width, height: 800 });
      await checkWidth(page, expanded);
    }
    // Text-resize probes only. Actual browser zoom and pagination need human review.
    const larger = await page.addStyleTag({ content: "html { font-size: 200% !important }" });
    expect(await page.evaluate("getComputedStyle(document.documentElement).fontSize")).toBe("32px");
    await checkWidth(page, expanded);
    const spacing = await page.addStyleTag({ content: `
      * { letter-spacing: .12em !important; word-spacing: .16em !important; line-height: 1.5 !important }
      p { margin-bottom: 2em !important }
    ` });
    expect(await page.evaluate("parseFloat(getComputedStyle(document.body).letterSpacing)")).toBeCloseTo(3.84);
    await checkWidth(page, expanded);
    await spacing.evaluate(el => el.remove());
    await larger.evaluate(el => el.remove());

    await page.setViewportSize({ width: 760, height: 1000 });
    await page.emulateMedia({ media: "print" });
    expect(await page.locator("nav").isVisible()).toBe(false);
    expect(await page.locator("main > section > .chapterHead > h2:visible").count()).toBe(8);
    expect(await page.locator("header .warning").isVisible()).toBe(true);
    expect(await warning.isVisible()).toBe(true);
    expect(await page.locator("#manual .taskRef:visible").count()).toBe(expanded ? 12 : 0);
    expect(await page.locator("#s6 .testHeading").first().isVisible()).toBe(expanded);
    expect(await page.locator(".evidence pre").first().isVisible()).toBe(expanded);
    await checkWidth(page, expanded);
    await page.emulateMedia({ media: "screen" });
  }
}
