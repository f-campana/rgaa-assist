/**
 * The guard on XHTML documents and on nodes inside template content (M3
 * privacy design 3.4a). XHTML composites follow the XML serialisation of
 * `outerHTML`; a node in template content takes its host template's context,
 * and a template that cannot be found from the document fails closed.
 * Markers are `zz`-prefixed.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Browser, ElementHandle, Frame } from "playwright";
import type { CheckContext, Derivation } from "../../src/checks/types.ts";
import { launchBrowser } from "../../src/engine/index.ts";
import { derivePiece } from "../../src/engine/editable-context.ts";
import { MASK, createSanitiser } from "../../src/engine/sanitise.ts";
import { withTarget } from "../../src/engine/testing/index.ts";

let browser: Browser;
beforeAll(async () => {
  browser = await launchBrowser();
});
afterAll(async () => {
  await browser.close();
});

// A sanitiser with no snippet cap effect at these sizes.
const sanitiser = createSanitiser();
const xhtml = (body: string): string =>
  `<?xml version="1.0" encoding="utf-8"?><html xmlns="http://www.w3.org/1999/xhtml" lang="fr"><head><title>X</title></head><body>${body}</body></html>`;
const html = (body: string): string => `<!doctype html><html lang="fr"><title>Fixture</title><body>${body}</body></html>`;

type Kind = "outer" | "startTag" | "locator" | "textRange";
function derivation(frame: Frame, handle: ElementHandle, kind: Kind): Derivation {
  const source = { node: { frame: { frame }, handle } };
  if (kind === "locator") return { source, kind: "locator" };
  if (kind === "textRange") return { source, kind: "snippet", shape: "textRange", start: 0, end: 3 };
  return { source, kind: "snippet", shape: kind };
}

async function onPage<T>(files: Record<string, string>, page: string, fn: (ctx: CheckContext, frame: Frame) => Promise<T>): Promise<T> {
  return withTarget(
    files,
    async (ctx) => {
      const frame = ctx.frames[0]?.frame;
      if (frame === undefined) throw new Error("no frame");
      return fn(ctx, frame);
    },
    { browser, page },
  );
}

async function el(frame: Frame, expr: string): Promise<ElementHandle> {
  const h = (await frame.evaluateHandle(expr)).asElement();
  if (h === null) throw new Error(`no element for ${expr}`);
  return h as ElementHandle;
}

describe("XHTML documents are walked", () => {
  const PLAIN = `<div id="d" class="c"><p title="a &amp; &quot;b&quot;">a &amp; b &lt; c</p><br/><BR/><svg xmlns="http://www.w3.org/2000/svg" width="2"><circle r="1"/><g><rect/></g></svg><span>x</span><script>var zz = 1 &lt; 2;</script><template><b>t</b></template><textarea></textarea></div>`;

  it("a plain composite equals the document's own outerHTML", async () => {
    const [piece, outer] = await onPage({ "index.xhtml": xhtml(PLAIN) }, "index.xhtml", async (ctx, frame) => {
      const h = await el(frame, `document.getElementById("d")`);
      return [await derivePiece(derivation(frame, h, "outer"), ctx, sanitiser), (await h.evaluate((n) => (n as unknown as { outerHTML: string }).outerHTML)) as string];
    });
    expect(piece).toMatchObject({ withheld: false, redactions: 0 });
    expect(piece.value).toBe(outer);
  });

  it("prefixed attributes declared outside the composite (xlink, xml) equal outerHTML", async () => {
    const body = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink"><a id="l" xlink:href="/b" xml:lang="fr"><rect width="5"/></a></svg>`;
    const [piece, outer] = await onPage({ "index.xhtml": xhtml(body) }, "index.xhtml", async (ctx, frame) => {
      const h = await el(frame, `document.getElementById("l")`);
      return [await derivePiece(derivation(frame, h, "outer"), ctx, sanitiser), (await h.evaluate((n) => (n as unknown as { outerHTML: string }).outerHTML)) as string];
    });
    expect(piece.value).toBe(outer);
  });

  it("protected nodes and reflected field values are replaced inside an XHTML composite", async () => {
    const body = `<div id="w"><div contenteditable="true">zzsecret</div><input name="q" value="zzvalue"/><p data-x="zzvalue">zzvalue</p><span>zzkept</span></div>`;
    const piece = await onPage({ "index.xhtml": xhtml(body) }, "index.xhtml", async (ctx, frame) => derivePiece(derivation(frame, await el(frame, `document.getElementById("w")`), "outer"), ctx, sanitiser));
    expect(piece.withheld).toBe(false);
    expect(piece.value).not.toMatch(/zzsecret|zzvalue/);
    expect(piece.value).toContain("zzkept");
    expect(piece.value).toContain(MASK);
  });

  it("a node inside an editable box is withheld; start tag, locator and text range are derived", async () => {
    const body = `<div contenteditable="true"><p id="in">zzsecret</p></div><p id="out" class="k">zzplain</p>`;
    const r = await onPage({ "index.xhtml": xhtml(body) }, "index.xhtml", async (ctx, frame) => {
      const inside = await el(frame, `document.getElementById("in")`);
      const out = await el(frame, `document.getElementById("out")`);
      return {
        inside: await derivePiece(derivation(frame, inside, "outer"), ctx, sanitiser),
        start: await derivePiece(derivation(frame, out, "startTag"), ctx, sanitiser),
        loc: await derivePiece(derivation(frame, out, "locator"), ctx, sanitiser),
        range: await derivePiece(derivation(frame, out, "textRange"), ctx, sanitiser),
      };
    });
    expect(r.inside).toMatchObject({ value: MASK, withheld: true, reason: "protected" });
    expect(r.start).toMatchObject({ value: `<p id="out" class="k">`, withheld: false });
    expect(r.loc).toMatchObject({ value: "html:nth-of-type(1) > body:nth-of-type(1) > p:nth-of-type(1)", withheld: false });
    expect(r.range).toMatchObject({ value: "zzp", withheld: false });
  });

  it("a prefixed element (a representation the serialiser does not model) withholds the composite", async () => {
    const body = `<div id="d" xmlns:z="http://www.w3.org/2000/svg"><z:svg><z:circle r="1"/></z:svg></div>`;
    const piece = await onPage({ "index.xhtml": xhtml(body) }, "index.xhtml", async (ctx, frame) => derivePiece(derivation(frame, await el(frame, `document.getElementById("d")`), "outer"), ctx, sanitiser));
    expect(piece).toMatchObject({ value: MASK, redactions: 1, withheld: true, reason: "unsupported-namespace" });
  });
});

describe("nodes inside template content", () => {
  const inContent = `document.getElementById("t").content.querySelector("p")`;

  it("take the context of their host template: plain", async () => {
    const piece = await onPage({ "index.html": html(`<div><template id="t"><p class="k">zzinert</p></template></div>`) }, "index.html", async (ctx, frame) => derivePiece(derivation(frame, await el(frame, inContent), "outer"), ctx, sanitiser));
    expect(piece).toEqual({ value: `<p class="k">zzinert</p>`, redactions: 0, withheld: false });
  });

  it("take the context of their host template: protected under an editable box", async () => {
    const piece = await onPage({ "index.html": html(`<div role="textbox"><template id="t"><p>zzsecret</p></template></div>`) }, "index.html", async (ctx, frame) => derivePiece(derivation(frame, await el(frame, inContent), "outer"), ctx, sanitiser));
    expect(piece).toMatchObject({ value: MASK, withheld: true, reason: "protected" });
  });

  it("nested template content and a template in an open shadow root are found", async () => {
    const files = {
      "index.html": html(`<div contenteditable="true" id="h"></div><template id="o"><template id="i"><p>zzsecret</p></template></template>
<script>document.getElementById("h").attachShadow({ mode: "open" }).innerHTML = '<template id="s"><p>zzshadow</p></template>';</script>`),
    };
    const r = await onPage(files, "index.html", async (ctx, frame) => ({
      nested: await derivePiece(derivation(frame, await el(frame, `document.getElementById("o").content.getElementById("i").content.querySelector("p")`), "outer"), ctx, sanitiser),
      shadow: await derivePiece(derivation(frame, await el(frame, `document.getElementById("h").shadowRoot.getElementById("s").content.querySelector("p")`), "outer"), ctx, sanitiser),
    }));
    expect(r.nested).toEqual({ value: `<p>zzsecret</p>`, redactions: 0, withheld: false });
    // The shadow tree's host is editable: the template's context is protected.
    expect(r.shadow).toMatchObject({ value: MASK, withheld: true, reason: "protected" });
  });

  it("a template removed from the document (detached) fails closed", async () => {
    const piece = await onPage({ "index.html": html(`<template id="t"><p>zzdetached</p></template>`) }, "index.html", async (ctx, frame) => {
      const h = await el(frame, `(() => { const t = document.getElementById("t"); t.remove(); return t.content.querySelector("p"); })()`);
      return derivePiece(derivation(frame, h, "outer"), ctx, sanitiser);
    });
    expect(piece).toMatchObject({ value: MASK, redactions: 1, withheld: true, reason: "detached" });
  });
});
