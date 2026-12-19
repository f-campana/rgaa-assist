import type { Locator, Page } from "playwright";
import { expect } from "vitest";

/** Every step here uses native sequential navigation or activation, including after a jump. */
export function keyboard(page: Page) {
  const focused = page.locator("a:focus-visible, summary:focus-visible");
  async function tabTo(control: Locator, limit = 1) {
    for (let i = 0; i < limit; i++) {
      await page.keyboard.press("Tab");
      if (await control.and(focused).count()) break;
    }
    expect(await control.and(focused).count(), `Tab to ${control}`).toBe(1);
    // Focus must be painted and at least one visible fragment unobscured.
    expect(await page.evaluate(`(() => {
      const el = document.activeElement;
      const style = getComputedStyle(el);
      if (style.outlineStyle === 'none' || parseFloat(style.outlineWidth) <= 0) return false;
      return [...el.getClientRects()].some(rect => {
        const top = Math.max(0, rect.top), bottom = Math.min(innerHeight, rect.bottom);
        return bottom > top && rect.width > 1 && el.contains(document.elementFromPoint(
          rect.left + rect.width / 2, (top + bottom) / 2
        ));
      });
    })()`), `Visible focus on ${control}`).toBe(true);
  }

  async function follow(destination: Locator) {
    expect(await destination.count(), `Unique destination ${destination}`).toBe(1);
    const id = await destination.getAttribute("id");
    expect(id).toBeTruthy();
    expect(await focused.getAttribute("href")).toBe("#" + id);
    await page.keyboard.press("Enter");
    await page.waitForURL(url => url.hash === "#" + id, { timeout: 2_000 });
    await destination.and(page.locator(":target")).waitFor({ state: "visible", timeout: 2_000 });
    const box = await destination.boundingBox();
    expect(box?.y).toBeGreaterThanOrEqual(0);
    expect(box?.y).toBeLessThan(page.viewportSize()!.height);
  }

  async function skipToResults() {
    await tabTo(page.locator("header .skip"));
    await follow(page.locator("#desk"));
  }
  return { tabTo, follow, skipToResults };
}
