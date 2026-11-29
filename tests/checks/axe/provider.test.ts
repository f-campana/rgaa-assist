import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { chromium } from "playwright";
import type { Browser, BrowserContext, Page } from "playwright";
import { AXE_RULE_IDS, CHECK_VERSION, DEFAULT_OPTIONS, MAIN_BLOCKED_MESSAGE, axeProvider } from "../../../src/checks/axe/index.ts";
import type { Observation } from "../../../src/schema/index.ts";
import type { CheckRunResult } from "../../../src/checks/types.ts";
import { MASK } from "../../../src/engine/sanitise.ts";
import { contextFor, get, html, obsOf, observeAxe, serve } from "./helpers.ts";
import type { Site } from "./helpers.ts";

const PIXEL = "data:image/gif;base64,R0lGODlhAQABAAAAACw=";
const FAST = { frameProbeTimeoutMs: 600 };

let browser: Browser;
beforeAll(async () => {
  browser = await chromium.launch();
});
afterAll(async () => {
  await browser?.close();
});

/** A fresh context per test, with a page loaded from `site` (or from `setContent`). */
async function open(site: Site | string): Promise<{ context: BrowserContext; page: Page }> {
  const context = await browser.newContext();
  const page = await context.newPage();
  if (typeof site === "string") {
    await page.setContent(site);
  } else {
    await serve(context, site);
    await page.goto("https://main.test/");
  }
  return { context, page };
}

/** The axe provider through the engine, on a fresh page: the written observations by check id. */
async function run(site: Site | string, options: Record<string, unknown> = FAST): Promise<Map<string, Observation>> {
  const { context, page } = await open(site);
  try {
    return await observeAxe(page, options);
  } finally {
    await context.close();
  }
}

/** The raw provider result, without the engine. */
async function runRaw(site: Site | string, options: Record<string, unknown> = FAST): Promise<ReadonlyMap<string, CheckRunResult>> {
  const { context, page } = await open(site);
  try {
    return await axeProvider.run(contextFor(page, options));
  } finally {
    await context.close();
  }
}

const ok = (o: Observation): Observation => {
  expect(o.outcome, o.outcome === "error" ? o.error?.message : "").not.toBe("error");
  return o;
};

describe("declared checks", () => {
  it("declares one check per rule of axe-rules.json, 67 in all, each with the same recorded options", () => {
    expect(AXE_RULE_IDS).toHaveLength(67);
    expect(axeProvider.checks.map((c) => c.id)).toEqual(AXE_RULE_IDS.map((r) => `axe/${r}`));
    for (const c of axeProvider.checks) {
      expect(c.version).toBe(CHECK_VERSION);
      expect(c.defaultOptions).toBe(DEFAULT_OPTIONS);
      expect(c.declared).toBeDefined();
    }
    expect(CHECK_VERSION).toBe("axe-core@4.14.0+adapter.4");
    expect(DEFAULT_OPTIONS["rules"]).toEqual(AXE_RULE_IDS);
  });
});

describe("one simple page", () => {
  it("every result is sourced, with empty legacy fields; every observation is valid and none is an error", async () => {
    const page = html('<main><h1>Title</h1><p>Some text.</p><img src="' + PIXEL + '" alt="A pixel"><a href="/x">A link</a></main>');
    const raw = await runRaw(page);
    expect(raw.size).toBe(67);
    for (const rule of AXE_RULE_IDS) {
      const r = get(raw, rule);
      if (r.outcome === "error") throw new Error(`${rule}: ${r.message}`);
      expect(r.sourced, rule).toBeDefined();
      expect(r.evidence).toEqual([]);
      expect(r.fingerprint).toBe("");
    }
    const obs = await run(page);
    expect(obs.size).toBe(67);
    for (const rule of AXE_RULE_IDS) ok(obsOf(obs, rule));
  });
});

describe("outcomes", () => {
  it("a fault carries the node as evidence: engine locator, guarded snippet, a note with the rule's help and check ids", async () => {
    const o = ok(obsOf(await run(html(`<main><img src="${PIXEL}"></main>`)), "image-alt"));
    expect(o.outcome).toBe("fault");
    const ev = o.evidence.find((e) => e.kind === "dom_node");
    expect(ev?.locator).toBe("html:nth-of-type(1) > body:nth-of-type(1) > main:nth-of-type(1) > img:nth-of-type(1)");
    expect(ev?.snippet).toContain("<img");
    expect(ev?.note).toMatch(/^Failed axe-core rule image-alt \(Images must have alternative text\)\. Failing check\(s\): /);
    expect(o.fingerprint).toMatch(/^axe\/image-alt:checks:[a-z-,]+:/);
  });

  it("the same fault on another page gives the same fingerprint; another fault gives another", async () => {
    const one = obsOf(await run(html(`<main><p>One</p><img src="${PIXEL}"></main>`)), "image-alt");
    const two = obsOf(await run(html(`<main><h1>Two</h1><img src="${PIXEL}"></main>`)), "image-alt");
    const other = obsOf(await run(html(`<main><img src="${PIXEL}" width="3"></main>`)), "image-alt");
    expect(one.fingerprint).toBe(two.fingerprint);
    expect(other.fingerprint).not.toBe(one.fingerprint);
  });

  it("no_fault carries scope_examined evidence: how many nodes and a capped list of engine locators", async () => {
    const imgs = Array.from({ length: 6 }, (_, i) => `<img src="${PIXEL}" alt="Pixel ${i}" id="i${i}">`).join("");
    const o = ok(obsOf(await run(html(`<main>${imgs}</main>`), { ...FAST, passLocatorCap: 4 }), "image-alt"));
    expect(o.outcome).toBe("no_fault");
    expect(o.fingerprint).toBe("axe/image-alt:no_fault");
    const scope = o.evidence.filter((e) => e.kind === "scope_examined");
    expect(scope).toHaveLength(1);
    expect(scope[0]?.note).toContain("6 element(s) examined");
    expect(scope[0]?.note).toContain("cap 4");
    const list = JSON.parse(scope[0]?.locator ?? "[]") as string[];
    expect(list).toEqual([1, 2, 3, 4].map((k) => `html:nth-of-type(1) > body:nth-of-type(1) > main:nth-of-type(1) > img:nth-of-type(${k})`));
  });

  it("inapplicable carries scope_examined evidence naming what was searched", async () => {
    const o = ok(obsOf(await run(html("<main><p>No image here.</p></main>")), "image-alt"));
    expect(o.outcome).toBe("inapplicable");
    expect(o.fingerprint).toBe("axe/image-alt:inapplicable");
    expect(o.evidence).toHaveLength(1);
    expect(o.evidence[0]?.kind).toBe("scope_examined");
    expect(o.evidence[0]?.note).toContain("no matching element");
    expect(o.evidence[0]?.note).toContain("0 frame(s)");
  });

  it("cannot_tell comes from an incomplete result, with the node as evidence", async () => {
    // Text over a background image: axe cannot compute the contrast.
    const body =
      '<main><div style="background-image: linear-gradient(#fff, #000); width: 200px; height: 80px"><p style="color: #777">Text over a gradient</p></div></main>';
    const o = ok(obsOf(await run(html(body)), "color-contrast"));
    expect(o.outcome).toBe("cannot_tell");
    expect(o.fingerprint).toBe("axe/color-contrast:cannot_tell");
    expect(o.evidence.some((e) => e.kind === "dom_node" && e.snippet?.includes("Text over a gradient"))).toBe(true);
    expect(o.evidence.some((e) => e.note?.startsWith("Could not be decided by axe-core rule color-contrast"))).toBe(true);
  });

  it("a rule axe disables by default still runs, and says something other than 'not reported'", async () => {
    const row = (n: number) => `<tr>${[1, 2, 3, 4].map((c) => `<td>r${n}c${c}</td>`).join("")}</tr>`;
    const table = `<table>${[1, 2, 3, 4].map(row).join("")}</table>`;
    const obs = await run(html(`<main>${table}</main>`));
    for (const rule of ["css-orientation-lock", "focus-order-semantics", "p-as-heading", "table-fake-caption", "td-has-header"]) ok(obsOf(obs, rule));
    const o = obsOf(obs, "td-has-header");
    expect(o.outcome).toBe("fault");
    expect(o.evidence.some((e) => e.kind === "dom_node")).toBe(true);
  });
});

describe("the engine guard on axe sources (design 3.3)", () => {
  it("a node in an editable box keeps its outcome, its fields are withheld with the protected note", async () => {
    const o = ok(obsOf(await run(html(`<main><div contenteditable="true"><img src="${PIXEL}" data-x="zzboxed"></div></main>`)), "image-alt"));
    expect(o.outcome).toBe("fault");
    const ev = o.evidence.find((e) => e.kind === "dom_node");
    expect(ev?.snippet).toBe(MASK);
    expect(ev?.locator).toBe(MASK);
    expect(ev?.note).toBe("Element in protected context: fields withheld. Redactions include 1 withheld fingerprint part(s).");
    expect(o.fingerprint).toContain("[withheld]");
    expect(JSON.stringify(o)).not.toContain("zzboxed");
  });

  it("a page that keeps changing loses its axe evidence (withheld by design), outcomes untouched", async () => {
    const changing = html(
      `<main><img src="${PIXEL}"><span id="tick">0</span></main>`,
      '<script>setInterval(function () { var t = document.getElementById("tick"); t.setAttribute("data-n", String(Date.now())); }, 5);</script>',
    );
    const o = ok(obsOf(await run(changing), "image-alt"));
    expect(o.outcome).toBe("fault");
    const ev = o.evidence.find((e) => e.kind === "dom_node");
    expect(ev?.snippet).toBe(MASK);
    expect(ev?.locator).toBe(MASK);
    expect(ev?.note?.startsWith("Element whose context could not be established (axe-document-changed): fields withheld.")).toBe(true);
    expect(o.fingerprint).toContain("[withheld]");
  });
});

describe("frames", () => {
  const outer = (frame: string, own = `<img src="${PIXEL}" alt="Fine">`) => html(`<main>${own}${frame}</main>`);

  it("finds a fault inside a cross-site frame and writes a locator with the frame hop", async () => {
    const site: Site = {
      "https://main.test/": { body: outer('<iframe title="Other" src="https://other.test/"></iframe>') },
      "https://other.test/": { body: html(`<main><img src="${PIXEL}"></main>`) },
    };
    const obs = await run(site);
    const o = ok(obsOf(obs, "image-alt"));
    expect(o.outcome).toBe("fault");
    const ev = o.evidence.find((e) => e.kind === "dom_node");
    expect(ev?.locator).toBe(
      "html:nth-of-type(1) > body:nth-of-type(1) > main:nth-of-type(1) > iframe:nth-of-type(1) >>> html:nth-of-type(1) > body:nth-of-type(1) > main:nth-of-type(1) > img:nth-of-type(1)",
    );
    expect(o.evidence.some((e) => e.note?.startsWith("Frame not analysed"))).toBe(false);
    // The main document's image is fine, the frame's is not: another check of the page is unaffected.
    expect(obsOf(obs, "document-title").outcome).toBe("no_fault");
  });

  it("a frame axe cannot test turns no_fault into cannot_tell, with the frame named", async () => {
    // Scripts are blocked in a sandboxed frame without allow-scripts: no timer fires, axe never answers.
    const site: Site = {
      "https://main.test/": { body: outer('<iframe title="Sandboxed" sandbox src="https://main.test/inner"></iframe>') },
      "https://main.test/inner": { body: html("<main><p>Inner</p></main>") },
    };
    const obs = await run(site);
    const o = ok(obsOf(obs, "image-alt"));
    expect(o.outcome).toBe("cannot_tell");
    const gap = o.evidence.filter((e) => e.note?.startsWith("Frame not analysed"));
    expect(gap.length).toBeGreaterThan(0);
    expect(gap.some((e) => e.note?.includes("frame https://main.test/inner: scripts do not run in this frame (a timer did not fire within 600 ms)"))).toBe(true);
    expect(gap.some((e) => e.locator?.endsWith("iframe:nth-of-type(1)") && e.snippet?.includes("sandbox"))).toBe(true);
    // An inapplicable rule is not decided either.
    expect(obsOf(obs, "area-alt").outcome).toBe("cannot_tell");
    for (const rule of AXE_RULE_IDS) ok(obsOf(obs, rule));
  });

  it("a fault in the main document stays a fault when a frame could not be tested", async () => {
    const site: Site = {
      "https://main.test/": { body: outer('<iframe title="Sandboxed" sandbox src="https://main.test/inner"></iframe>', `<img src="${PIXEL}">`) },
      "https://main.test/inner": { body: html("<main><p>Inner</p></main>") },
    };
    const o = obsOf(await run(site), "image-alt");
    expect(o.outcome).toBe("fault");
    expect(o.evidence.some((e) => e.kind === "dom_node" && e.locator?.endsWith("img:nth-of-type(1)"))).toBe(true);
    expect(o.evidence.some((e) => e.note?.startsWith("Frame not analysed"))).toBe(true);
  });

  it("a document sent with a sandbox policy header is also taken for a frame axe cannot test", async () => {
    const site: Site = {
      "https://main.test/": { body: outer('<iframe title="Policy" src="https://main.test/inner"></iframe>') },
      "https://main.test/inner": { body: html("<main><p>Inner</p></main>"), headers: { "content-security-policy": "sandbox" } },
    };
    expect(obsOf(await run(site), "image-alt").outcome).toBe("cannot_tell");
  });

  it("frames are put back as they were: the page answers scripts in every frame after the run", async () => {
    const site: Site = {
      "https://main.test/": { body: outer('<iframe title="Sandboxed" sandbox src="https://main.test/inner"></iframe>') },
      "https://main.test/inner": { body: html("<p>Inner</p>") },
    };
    const { context, page } = await open(site);
    try {
      await axeProvider.run(contextFor(page, FAST));
      for (const frame of page.frames()) expect(await frame.evaluate("1 + 1")).toBe(2);
    } finally {
      await context.close();
    }
  });
});

describe("failures", () => {
  it("returns check_error for every declared check when axe cannot run", async () => {
    const { context, page } = await open(html("<main><p>x</p></main>"));
    try {
      const ctx = contextFor(page, FAST);
      await page.close();
      const results = await axeProvider.run(ctx);
      expect(results.size).toBe(67);
      for (const r of results.values()) {
        expect(r.outcome).toBe("error");
        if (r.outcome === "error") {
          expect(r.kind).toBe("check_error");
          expect(r.message).toContain("axe-core run failed");
        }
      }
    } finally {
      await context.close();
    }
  });

  it("returns check_error for every check when the provider's signal is already aborted", async () => {
    const { context, page } = await open(html("<main><p>x</p></main>"));
    try {
      const abort = new AbortController();
      abort.abort();
      const results = await axeProvider.run(contextFor(page, FAST, abort.signal));
      for (const r of results.values()) expect(r.outcome).toBe("error");
    } finally {
      await context.close();
    }
  });

  it("a main frame where scripts do not run gives a declared constant message", async () => {
    const site: Site = { "https://main.test/": { body: html("<main><p>x</p></main>"), headers: { "content-security-policy": "sandbox" } } };
    const results = await runRaw(site);
    for (const r of results.values()) expect(r).toEqual({ outcome: "error", kind: "check_error", message: MAIN_BLOCKED_MESSAGE, declared: true });
  });
});
