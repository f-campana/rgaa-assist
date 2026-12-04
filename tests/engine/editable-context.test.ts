/**
 * The engine guard, first slice (M3 privacy design 2.1, 3.4a, 3.5, 3.6), on
 * small synthetic pages through `withTarget`. Markers are `zz`-prefixed.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Browser } from "playwright";
import type { CheckContext, Derivation } from "../../src/checks/types.ts";
import { launchBrowser } from "../../src/engine/index.ts";
import {
  attributeFingerprintWithholding,
  buildFingerprint,
  derivePiece,
  fingerprintNote,
  startDomEventLog,
  WITHHELD_PART,
} from "../../src/engine/editable-context.ts";
import type { DeriveOptions, Piece, PrivacyProbe, ProbeEntry } from "../../src/engine/editable-context.ts";
import { createSanitiser, MASK } from "../../src/engine/sanitise.ts";
import { withTarget } from "../../src/engine/testing/index.ts";

let browser: Browser;
beforeAll(async () => {
  browser = await launchBrowser();
});
afterAll(async () => {
  await browser.close();
});

const sanitiser = createSanitiser();
const page = (body: string): string => `<!doctype html><html lang="fr"><title>Fixture</title><body>${body}</body></html>`;

type Shape = "outer" | "startTag" | "startTagAndText";

/** Derive one snippet from the element `selector` finds in the main frame (or its first text node, for startTagAndText). */
async function snippetOf(ctx: CheckContext, selector: string, shape: Shape, options: DeriveOptions = {}): Promise<Piece> {
  const frame = ctx.frames[0]?.frame;
  if (frame === undefined) throw new Error("no frame");
  const el = await frame.$(selector);
  if (el === null) throw new Error(`no ${selector}`);
  const handle = shape === "startTagAndText" ? await el.evaluateHandle((e) => (e as unknown as { firstChild: unknown }).firstChild) : el;
  const d: Derivation = { source: { node: { frame: { frame }, handle } }, kind: "snippet", shape };
  return derivePiece(d, ctx, sanitiser, options);
}

async function deriveOn(ctx: CheckContext, selector: string, make: (src: Derivation["source"]) => Derivation): Promise<Piece> {
  const frame = ctx.frames[0]?.frame;
  if (frame === undefined) throw new Error("no frame");
  const handle = await frame.$(selector);
  if (handle === null) throw new Error(`no ${selector}`);
  return derivePiece(make({ node: { frame: { frame }, handle } }), ctx, sanitiser);
}

const run = <T>(body: string, fn: (ctx: CheckContext) => Promise<T>, extra = ""): Promise<T> =>
  withTarget({ "index.html": page(body) + extra }, fn, { browser });

describe("editable-context: raw text the guard does not parse", () => {
  it("withholds script text inside a composite whole (count 1), keeps style text", async () => {
    const p = await run(
      `<div id="w"><style>p { color: red; }</style><script>document.body.dataset.x = "zzscript";</script><p>zzplain</p></div>`,
      (ctx) => snippetOf(ctx, "#w", "outer"),
    );
    expect(p).toEqual({ value: `<div id="w"><style>p { color: red; }</style><script>${MASK}</script><p>zzplain</p></div>`, redactions: 1, withheld: false });
  });

  it("withholds the script text of a startTagAndText and a textRange", async () => {
    const r = await run(`<div id="w"><script id="s">var zz = "zzscript";</script></div>`, async (ctx) => ({
      text: await snippetOf(ctx, "#s", "startTagAndText"),
      range: await deriveOn(ctx, "#w", (source) => ({ source, kind: "snippet", shape: "textRange", start: 0, end: 10 })),
    }));
    expect(r.text).toEqual({ value: `<script id="s">${MASK}`, redactions: 1, withheld: false });
    expect(r.range).toEqual({ value: MASK, redactions: 1, withheld: false });
  });
});

describe("editable-context: rows qx209 and qx032 (design 2.1)", () => {
  it("qx209: a non-allow-listed value is withheld in place in the field's snippet and in a page composite; the allow-listed id stays", async () => {
    const body = `<input type="text" data-testid="zzcost-x" id="zzid">`;
    const r = await run(body, async (ctx) => ({ own: await snippetOf(ctx, "input", "outer"), page: await snippetOf(ctx, "body", "outer") }));
    expect(r.own).toEqual({ value: `<input type="text" data-testid="${MASK}" id="zzid">`, redactions: 1, withheld: false });
    expect(r.page).toEqual({ value: `<body><input type="text" data-testid="${MASK}" id="zzid"></body>`, redactions: 1, withheld: false });
  });

  it("qx032: the field's live value in its own id and class is withheld in its snippet and in a page composite; a neighbour's echo is the stated limit only outside the composite", async () => {
    const body = `<input type="text" id="f"><div id="d">dup</div>`;
    const script = `<script src="s.js"></script>`;
    const r = await withTarget(
      {
        "index.html": page(body + script),
        "s.js": `var i = document.getElementById("f"); i.value = "zzlive"; i.id = "zzlive"; i.className = "zzlive"; document.getElementById("d").id = "zzlive";`,
      },
      async (ctx) => ({ own: await snippetOf(ctx, "input", "outer"), page: await snippetOf(ctx, "body", "outer"), div: await snippetOf(ctx, "div", "outer") }),
      { browser },
    );
    expect(r.own).toMatchObject({ value: MASK, redactions: 1, withheld: true, reason: "value-match" });
    expect(r.page.value).toBe(`<body><input type="text" id="${MASK}" class="${MASK}"><div id="${MASK}">dup</div><script src="s.js"></script></body>`);
    // The div alone is another element: its echo is not identified (2.1, "an echo on another element").
    expect(r.div.value).toBe(`<div id="zzlive">dup</div>`);
  });
});

describe("editable-context: plain and fields", () => {
  it("keeps a plain control's text", async () => {
    const p = await run(`<div id="w"><p class="zzc">zzplain text</p><a href="#top">zzlink</a></div>`, (ctx) => snippetOf(ctx, "#w", "outer"));
    expect(p).toEqual({ value: `<div id="w"><p class="zzc">zzplain text</p><a href="#top">zzlink</a></div>`, redactions: 0, withheld: false });
  });

  it("serialises a field inside a plain ancestor under the field rule", async () => {
    const p = await run(
      `<div id="w"><label for="f">zzlabel</label><input id="f" name="zzname" value="zzsecretvalue" data-x="zzdata" aria-label="zzaria"></div>`,
      (ctx) => snippetOf(ctx, "#w", "outer"),
    );
    expect(p.withheld).toBe(false);
    expect(p.value).toBe(
      `<div id="w"><label for="f">zzlabel</label><input id="f" name="zzname" value="${MASK}" data-x="${MASK}" aria-label="zzaria"></div>`,
    );
    expect(p.redactions).toBe(2);
    expect(p.value).not.toContain("zzsecretvalue");
  });

  it("withholds a live value reflected into the field's title and into a neighbour", async () => {
    const p = await run(
      `<div id="w"><input id="f" title="you typed zzlive" value="x"><span data-echo="zzlive">echo zzLIVE here</span></div>`,
      async (ctx) => {
        await ctx.page.fill("#f", "zzlive");
        return snippetOf(ctx, "#w", "outer");
      },
    );
    expect(p.value).not.toMatch(/zzlive/i);
    // title (allow-listed, contains the value), value attribute (not allow-listed), data-echo, the neighbour's text.
    expect(p.value).toBe(`<div id="w"><input id="f" title="${MASK}" value="${MASK}"><span data-echo="${MASK}">${MASK}</span></div>`);
    expect(p.redactions).toBe(4);
  });

  it("withholds a one-character value's reflection, and the field's own attribute piece", async () => {
    const p = await run(`<input id="f" placeholder="zz a b" value="a">`, (ctx) => snippetOf(ctx, "#f", "startTag"));
    // 2.1: the field's own snippet contains a live value in an allow-listed attribute: withheld whole.
    expect(p).toMatchObject({ value: MASK, redactions: 1, withheld: true, reason: "value-match" });
    const a = await run(`<input id="f" placeholder="zz a b" value="a">`, (ctx) =>
      deriveOn(ctx, "#f", (source) => ({ source, kind: "attr", name: "placeholder" })),
    );
    expect(a).toMatchObject({ value: MASK, redactions: 1, withheld: true, reason: "value-match" });
    const kept = await run(`<input id="f" placeholder="zzhint" value="">`, (ctx) =>
      deriveOn(ctx, "#f", (source) => ({ source, kind: "attr", name: "placeholder" })),
    );
    expect(kept).toEqual({ value: "zzhint", redactions: 0, withheld: false });
  });

  it("drops checked and selected, and withholds option contents", async () => {
    const p = await run(
      `<div id="w"><input id="c" type="checkbox" checked><select name="s"><option value="zzo1" selected>zzopt1</option><option>zzopt2</option></select></div>`,
      (ctx) => snippetOf(ctx, "#w", "outer"),
    );
    expect(p.value).toBe(`<div id="w"><input id="c" type="checkbox"><select name="s">${MASK}${MASK}</select></div>`);
    expect(p.value).not.toMatch(/checked|selected|zzopt|zzo1/);
    expect(p.redactions).toBe(2);
  });

  it("withholds a textarea's content", async () => {
    const p = await run(`<div id="w"><textarea name="t">zzprivate text</textarea></div>`, (ctx) => snippetOf(ctx, "#w", "outer"));
    expect(p.value).toBe(`<div id="w"><textarea name="t">${MASK}</textarea></div>`);
    expect(p.redactions).toBe(1);
  });
});

describe("editable-context: protected context", () => {
  it("replaces an editable descendant whole", async () => {
    const p = await run(
      `<div id="w"><p>zzkeep</p><div contenteditable="true"><b>zzbox</b> text</div><div role="textbox">zzrole</div></div>`,
      (ctx) => snippetOf(ctx, "#w", "outer"),
    );
    expect(p.value).toBe(`<div id="w"><p>zzkeep</p>${MASK}${MASK}</div>`);
    expect(p.redactions).toBe(2);
  });

  it("withholds the whole piece when the source itself is in an editable box", async () => {
    const p = await run(`<div contenteditable><p id="in">zzinside</p></div>`, (ctx) => snippetOf(ctx, "#in", "outer"));
    expect(p).toEqual({ value: MASK, redactions: 1, withheld: true, reason: "protected" });
  });

  it("withholds in a designMode document", async () => {
    const p = await run(`<p id="p">zzdesign</p><script>document.designMode = "on";</script>`, (ctx) => snippetOf(ctx, "#p", "outer"));
    expect(p).toMatchObject({ value: MASK, withheld: true, reason: "protected" });
  });

  const shadow = (editable: boolean): string => `
    <div id="w"><zz-host id="h"><a id="slotted" href="#x">zzslotted link</a></zz-host></div>
    <script>
      const root = document.getElementById("h").attachShadow({ mode: "open" });
      root.innerHTML = '<div ${editable ? 'contenteditable="true"' : ""}><slot></slot></div>';
    </script>`;

  it("withholds a light-DOM child slotted under an editable shadow element", async () => {
    const own = await run(shadow(true), (ctx) => snippetOf(ctx, "#slotted", "outer"));
    expect(own).toMatchObject({ value: MASK, withheld: true, reason: "protected" });
    const host = await run(shadow(true), (ctx) => snippetOf(ctx, "#w", "outer"));
    expect(host.value).toBe(`<div id="w"><zz-host id="h">${MASK}</zz-host></div>`);
    expect(host.redactions).toBe(1);
  });

  it("keeps the slotted child when the shadow element is not editable (control)", async () => {
    const own = await run(shadow(false), (ctx) => snippetOf(ctx, "#slotted", "outer"));
    expect(own).toEqual({ value: `<a id="slotted" href="#x">zzslotted link</a>`, redactions: 0, withheld: false });
    const host = await run(shadow(false), (ctx) => snippetOf(ctx, "#w", "outer"));
    expect(host.value).toBe(`<div id="w"><zz-host id="h"><a id="slotted" href="#x">zzslotted link</a></zz-host></div>`);
  });

  it("walks template content and applies the box and field rules there", async () => {
    const p = await run(
      `<div id="w"><template><p>zztpl plain</p><div contenteditable>zztplbox</div><input value="zztplval"></template></div>`,
      (ctx) => snippetOf(ctx, "#w", "outer"),
    );
    expect(p.value).toBe(`<div id="w"><template><p>zztpl plain</p>${MASK}<input value="${MASK}"></template></div>`);
    expect(p.redactions).toBe(2);
  });

  it("withholds a frame's content when its frame element is in an editable box, and keeps it otherwise", async () => {
    const files = (editable: boolean): Record<string, string> => ({
      "index.html": page(editable ? `<div contenteditable><iframe src="f.html"></iframe></div>` : `<div><iframe src="f.html"></iframe></div>`),
      "f.html": page(`<p id="p">zzframed</p>`),
    });
    const inFrame = async (ctx: CheckContext): Promise<Piece> => {
      const frame = ctx.frames[1]?.frame;
      if (frame === undefined) throw new Error("no child frame");
      const handle = await frame.$("#p");
      if (handle === null) throw new Error("no #p");
      // Q81 rule 3 fails closed without a log.
      return derivePiece({ source: { node: { frame: { frame }, handle } }, kind: "snippet", shape: "outer" }, ctx, sanitiser, { domLog: await startDomEventLog(ctx) });
    };
    const prot = await withTarget(files(true), inFrame, { browser });
    expect(prot).toMatchObject({ value: MASK, withheld: true, reason: "protected-frame" });
    const plain = await withTarget(files(false), inFrame, { browser });
    expect(plain).toEqual({ value: `<p id="p">zzframed</p>`, redactions: 0, withheld: false });
  });
});

describe("editable-context: decoding, escaping, failure", () => {
  it("matches decoded values with ampersand, quote and non-ASCII, then escapes at serialisation", async () => {
    const value = `zz Ä&"é`;
    const p = await run(
      `<div id="w"><input id="f" title="zz-plain &amp; &quot;ok&quot; é"><span data-v="${value.replace(/&/g, "&amp;").replace(/"/g, "&quot;")}">zz ä&amp;"É</span></div>`,
      async (ctx) => {
        await ctx.page.fill("#f", value);
        return snippetOf(ctx, "#w", "outer");
      },
    );
    // The title has no current value: kept, escaped at serialisation. The span's attribute and text match after normalisation.
    expect(p.value).toBe(`<div id="w"><input id="f" title="zz-plain &amp; &quot;ok&quot; é"><span data-v="${MASK}">${MASK}</span></div>`);
    expect(p.redactions).toBe(2);
  });

  it("withholds the whole composite with count 1 on a forced failure", async () => {
    const p = await run(
      `<div id="w"><input value="zzv"><p>zzpartial</p><div contenteditable>zzbox</div></div>`,
      (ctx) => snippetOf(ctx, "#w", "outer", { probe: { record: () => undefined, forceCompositeWalkFailure: { atNode: 3 } } }),
    );
    expect(p).toEqual({ value: MASK, redactions: 1, withheld: true, reason: "evaluation-failed" });
  });

  it("withholds the whole composite with count 1 on a forced walk timeout, and the probe records it in memory", async () => {
    const entries: ProbeEntry[] = [];
    const probe: PrivacyProbe = { record: (e) => entries.push(e), forceCompositeWalkTimeout: { atNode: 4 } };
    const p = await run(
      `<div id="w" data-probe="zzpk-1"><div><input value="zzv"></div><p>zzpartial</p></div>`,
      (ctx) => snippetOf(ctx, "#w", "outer", { probe }),
    );
    expect(p).toEqual({ value: MASK, redactions: 1, withheld: true, reason: "timeout" });
    expect(entries).toEqual([{ pieceKind: "snippet:outer", verdict: "withheld", reason: "timeout", count: 1, probeKey: null }]);
  });

  it("probe reports kind, verdict, count and the resolved node's data-probe key; the nested field is withheld when the walk completes", async () => {
    const entries: ProbeEntry[] = [];
    const p = await run(`<div id="w" data-probe="zzpk-2"><div><input value="zzv"></div><p>zzkept</p></div>`, (ctx) =>
      snippetOf(ctx, "#w", "outer", { probe: { record: (e) => entries.push(e) } }),
    );
    expect(p.value).toBe(`<div id="w" data-probe="zzpk-2"><div><input value="${MASK}"></div><p>zzkept</p></div>`);
    expect(entries).toEqual([{ pieceKind: "snippet:outer", verdict: "plain", count: 1, probeKey: "zzpk-2" }]);
  });

  it("guards startTagAndText: the parent's start tag and one text node", async () => {
    const p = await run(`<p id="p" lang="zz">zztext &amp; more</p>`, (ctx) => snippetOf(ctx, "#p", "startTagAndText"));
    expect(p).toEqual({ value: `<p id="p" lang="zz">zztext &amp; more`, redactions: 0, withheld: false });
    const t = await run(`<textarea id="t" name="zzn">zzsecret</textarea>`, (ctx) => snippetOf(ctx, "#t", "startTagAndText"));
    expect(t.value).toBe(`<textarea id="t" name="zzn">${MASK}`);
  });

  it("withholds an unparsed noscript raw fragment inside a composite", async () => {
    const p = await run(`<div id="w"><noscript><a href="#a">zzns</a></noscript><p>zzafter</p></div>`, (ctx) => snippetOf(ctx, "#w", "outer"));
    expect(p.value).toBe(`<div id="w"><noscript>${MASK}</noscript><p>zzafter</p></div>`);
    expect(p.redactions).toBe(1);
  });

  it("derives a textRange, replacing a protected descendant's text and keeping plain text", async () => {
    const p = await run(`<div id="w">zzab<span contenteditable>zzcd</span>zzef</div>`, (ctx) =>
      deriveOn(ctx, "#w", (source) => ({ source, kind: "snippet", shape: "textRange", start: 2, end: 10 })),
    );
    expect(p).toEqual({ value: `ab${MASK}zz`, redactions: 1, withheld: false });
    const bad = await run(`<div id="w">zz</div>`, (ctx) =>
      deriveOn(ctx, "#w", (source) => ({ source, kind: "snippet", shape: "textRange", start: 0, end: 50 })),
    );
    expect(bad).toMatchObject({ value: MASK, withheld: true, reason: "bad-range" });
  });

  it("resolves a CDP backend node id in its own object group", async () => {
    const [plain, prot] = await run(`<p id="a">zzcdp</p><div contenteditable><p id="b">zzcdpbox</p></div>`, async (ctx) => {
      const frame = ctx.frames[0]?.frame;
      if (frame === undefined) throw new Error("no frame");
      const cdp = await ctx.cdpFor(frame);
      const { root } = (await cdp.send("DOM.getDocument", { depth: 0 })) as { root: { nodeId: number } };
      const idOf = async (sel: string): Promise<number> => {
        const { nodeId } = (await cdp.send("DOM.querySelector", { nodeId: root.nodeId, selector: sel })) as { nodeId: number };
        const { node } = (await cdp.send("DOM.describeNode", { nodeId })) as { node: { backendNodeId: number } };
        return node.backendNodeId;
      };
      const d = (backendNodeId: number): Derivation => ({ source: { node: { frame: { frame }, backendNodeId } }, kind: "snippet", shape: "outer" });
      return [await derivePiece(d(await idOf("#a")), ctx, sanitiser), await derivePiece(d(await idOf("#b")), ctx, sanitiser)];
    });
    expect(plain).toEqual({ value: `<p id="a">zzcdp</p>`, redactions: 0, withheld: false });
    expect(prot).toMatchObject({ value: MASK, withheld: true, reason: "protected" });
  });

  it("withholds an axe target source and a stale frame", async () => {
    const [axe, stale] = await run(`<p id="p">zz</p>`, async (ctx) => {
      const frame = ctx.frames[0]?.frame;
      if (frame === undefined) throw new Error("no frame");
      const a = await derivePiece({ source: { node: { axeTarget: ["#p"] } }, kind: "snippet", shape: "outer" }, ctx, sanitiser);
      const handle = await frame.$("#p");
      if (handle === null) throw new Error("no #p");
      const s = await derivePiece({ source: { node: { frame: { frame }, handle } }, kind: "snippet", shape: "outer" }, { ...ctx, frames: [] }, sanitiser);
      return [a, s];
    });
    // Without the run's DOM event log, the axe identity condition is unavailable (slice 3).
    expect(axe).toMatchObject({ value: MASK, redactions: 1, reason: "axe-identity-unavailable" });
    expect(stale).toMatchObject({ value: MASK, redactions: 1, reason: "stale-frame" });
  });

  it("withholds an accname from a handle source (CDP backend ids only) and an unknown derivation kind", async () => {
    const p = await run(`<p id="p">zz</p>`, (ctx) => deriveOn(ctx, "#p", (source) => ({ source, kind: "accname" })));
    expect(p).toMatchObject({ value: MASK, redactions: 1, withheld: true, reason: "unsupported-source" });
    const u = await run(`<p id="p">zz</p>`, (ctx) => deriveOn(ctx, "#p", (source) => ({ source, kind: "zzraw" }) as unknown as Derivation));
    expect(u).toMatchObject({ value: MASK, redactions: 1, withheld: true, reason: "unsupported-kind" });
  });
});

describe("editable-context: fingerprints and counts", () => {
  it("builds a fingerprint from plain parts and [withheld] parts", async () => {
    const fp = await run(`<p id="a">zzA</p><div contenteditable><p id="b">zzB</p></div>`, async (ctx) => {
      const frame = ctx.frames[0]?.frame;
      if (frame === undefined) throw new Error("no frame");
      const a = await frame.$("#a");
      const b = await frame.$("#b");
      if (a === null || b === null) throw new Error("missing");
      return buildFingerprint(
        "custom/zz",
        { label: "zzlabel", parts: [{ source: { node: { frame: { frame }, handle: a } }, kind: "id" }, { source: { node: { frame: { frame }, handle: b } }, kind: "id" }] },
        ["zzlabel"],
        ctx,
        sanitiser,
      );
    });
    expect(fp).toEqual({ value: `custom/zz:zzlabel:a|${WITHHELD_PART}`, withheldParts: 1 });
  });

  it("attributes withheld fingerprint parts once to evidence[0]", () => {
    const ev = attributeFingerprintWithholding(
      [
        { id: "e001", kind: "dom_node", locator: "#a", snippet: "<p>", note: "zznote", redactions: 2 },
        { id: "e002", kind: "dom_node", locator: "#b", snippet: "<p>", redactions: 0 },
      ],
      3,
      "e003",
    );
    expect(ev[0]).toMatchObject({ redactions: 5, note: `zznote ${fingerprintNote(3)}` });
    expect(ev[1]).toMatchObject({ redactions: 0 });
    expect(attributeFingerprintWithholding([], 2, "e001")).toEqual([{ id: "e001", kind: "text", note: fingerprintNote(2), redactions: 2 }]);
  });
});
