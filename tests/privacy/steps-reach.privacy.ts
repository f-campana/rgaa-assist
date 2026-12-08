/**
 * Reach for the step 10 rows (design 4.2: "a row that cannot fail proves nothing"). The rows of `fixtures/rows6.ts` say that a
 * marker is in no output. That means something only if the marker really is in the raw material the engine had in hand. Here, with
 * bare Playwright and no engine code, each planted route is shown to carry its marker:
 *
 * - qx071: the error of a click that times out on a disabled button quotes the button's markup (the call log);
 * - qx072: the error of a navigation that is refused quotes the address, query included;
 * - qx073: the error of an `expect` locator Playwright refuses quotes the locator;
 * - qx245: Chromium refuses a cookie with a separator in its name when the context is created (the row's route). With this Playwright the refusal
 *   message does not quote the cookie, so the row cannot show a leak on this version; it keeps the fixed reason and the "nothing from the file" search;
 * - qx240, qx241: `fill` through a label, and `press`, do type into a password field (the page's input handler fires), which is
 *   what the rows rely on to show a typed value reaching evidence on code without the F1 guard.
 *
 * Nothing here reads the engine. The values are synthetic, local, and printed nowhere: a failure names the route, never the text.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { chromium } from "playwright";
import type { Browser } from "playwright";
import { serveFixture } from "../../src/engine/testing/index.ts";
import type { FixtureServer } from "../../src/engine/testing/index.ts";

let browser: Browser;
let server: FixtureServer;

const PAGE = `<!doctype html><html lang="fr"><title>x</title><body>
<div contenteditable="true"><button class="qx071-attr" id="blocked" disabled>qx071-label</button></div>
<label for="pw" id="lbl">Mot de passe</label><input id="pw" type="password"><p id="echo"></p>
<script>const p=document.getElementById("pw");p.addEventListener("input",()=>{document.getElementById("echo").textContent="typed"})</script>
</body></html>`;

beforeAll(async () => {
  browser = await chromium.launch({ headless: true });
  server = await serveFixture({ "index.html": PAGE });
});

afterAll(async () => {
  await server?.close();
  await browser?.close();
});

async function errorOf(run: () => Promise<unknown>): Promise<string> {
  try {
    await run();
  } catch (e) {
    return e instanceof Error ? e.message : String(e);
  }
  return "";
}

describe("the planted routes carry their markers in Playwright's own errors (so the step rows can fail)", () => {
  it("qx071: a click that times out quotes the element's markup", async () => {
    const context = await browser.newContext();
    try {
      const page = await context.newPage();
      await page.goto(server.url("index.html"));
      const message = await errorOf(() => page.locator("#blocked").click({ timeout: 800 }));
      expect(message.includes("qx071-attr") || message.includes("qx071-label"), "the click error holds the element's markup").toBe(true);
    } finally {
      await context.close();
    }
  });

  it("qx072: a refused navigation quotes the address with its query", async () => {
    const context = await browser.newContext();
    try {
      const page = await context.newPage();
      const message = await errorOf(() => page.goto("http://127.0.0.1:1/p?q=qx072-nav", { timeout: 3000 }));
      expect(message.includes("qx072-nav"), "the navigation error holds the query").toBe(true);
    } finally {
      await context.close();
    }
  });

  it("qx073: an expect locator Playwright refuses is quoted in the error", async () => {
    const context = await browser.newContext();
    try {
      const page = await context.newPage();
      await page.goto(server.url("index.html"));
      const message = await errorOf(() => page.locator("xpath=//*[@id=qx073-badlocator").filter({ visible: true }).count());
      expect(message.includes("qx073-badlocator"), "the locator error holds the locator").toBe(true);
    } finally {
      await context.close();
    }
  });

  it("qx245: a cookie Chromium refuses stops the context from being created (the route the row exercises)", async () => {
    const state = {
      cookies: [{ name: "a;qx245-cookiename", value: "qx245-cookievalue", domain: "127.0.0.1", path: "/", expires: 4102444800, httpOnly: true, secure: false, sameSite: "Lax" as const }],
      origins: [],
    };
    let message = "";
    try {
      const context = await browser.newContext({ storageState: state });
      await context.close();
    } catch (e) {
      message = e instanceof Error ? e.message : String(e);
    }
    expect(message !== "", "Chromium refuses the cookie").toBe(true);
  });

  it("qx240: fill on a label types into the password field it names, which fires the page's input handler", async () => {
    const context = await browser.newContext();
    try {
      const page = await context.newPage();
      await page.goto(server.url("index.html"));
      await page.locator("#lbl").fill("synthetic", { timeout: 2000 });
      expect(await page.locator("#echo").textContent()).toBe("typed");
    } finally {
      await context.close();
    }
  });

  it("qx241: press with a locator types into a password field, which fires the page's input handler", async () => {
    const context = await browser.newContext();
    try {
      const page = await context.newPage();
      await page.goto(server.url("index.html"));
      await page.locator("#pw").press("a", { timeout: 2000 });
      expect(await page.locator("#echo").textContent()).toBe("typed");
    } finally {
      await context.close();
    }
  });
});
