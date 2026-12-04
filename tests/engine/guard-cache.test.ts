/**
 * The guard's shared reads (`GuardCache`), out-of-process frames, and the CDP
 * assumptions the brief listed as untested (M3 privacy design 3.3): a frame
 * attached after the log starts, and events in a framed document's closed
 * shadow roots. Synthetic pages; markers are `zz`-prefixed.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Browser, Frame } from "playwright";
import type { CheckContext, Derivation } from "../../src/checks/types.ts";
import { launchBrowser } from "../../src/engine/index.ts";
import { GuardCache, derivePiece, readFrameIdentity, startDomEventLog } from "../../src/engine/editable-context.ts";
import type { DomEventLog } from "../../src/engine/editable-context.ts";
import { MASK, createSanitiser } from "../../src/engine/sanitise.ts";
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
const settle = (): Promise<void> => new Promise((r) => setTimeout(r, 150));
const CROSS = "__CROSS_ORIGIN__";

async function outer(frame: Frame, selector: string): Promise<Derivation> {
  const handle = await frame.$(selector);
  if (handle === null) throw new Error(`no ${selector}`);
  return { source: { node: { frame: { frame }, handle } }, kind: "snippet", shape: "outer" };
}

/** A light-DOM link slotted into a closed shadow root whose wrapper becomes editable later (`window.zzMakeEditable`). */
const LATE_EDITABLE = page(`<div id="w"><zz-host id="h"><a id="slotted" href="#x">zzclosed link</a></zz-host></div>
<script>
  const root = document.getElementById("h").attachShadow({ mode: "closed" });
  root.innerHTML = '<div id="wrap"><slot></slot></div>';
  window.zzMakeEditable = () => root.getElementById("wrap").setAttribute("contenteditable", "true");
</script>`);

describe("GuardCache: the closed-slot read is reused only while the log shows no change", () => {
  async function twice(withLog: boolean): Promise<[unknown, unknown]> {
    return withTarget(
      { "index.html": LATE_EDITABLE },
      async (ctx) => {
        const frame = ctx.frames[0]?.frame;
        if (frame === undefined) throw new Error("no frame");
        const log: DomEventLog | undefined = withLog ? await startDomEventLog(ctx) : undefined;
        const cache = new GuardCache(log);
        try {
          await settle();
          const first = await derivePiece(await outer(frame, "#slotted"), ctx, sanitiser, { cache, ...(log === undefined ? {} : { domLog: log }) });
          await frame.evaluate("window.zzMakeEditable()");
          await settle();
          const second = await derivePiece(await outer(frame, "#slotted"), ctx, sanitiser, { cache, ...(log === undefined ? {} : { domLog: log }) });
          return [first, second];
        } finally {
          await cache.dispose();
          await log?.stop();
        }
      },
      { browser },
    );
  }

  it("with a log: a closed wrapper made editable between two pieces withholds the second", async () => {
    const [first, second] = await twice(true);
    expect(first).toMatchObject({ withheld: false });
    expect(second).toMatchObject({ value: MASK, withheld: true, reason: "protected" });
  });

  it("without a log: a document with a closed root fails closed (Q81 rule 3: no generation, unstable-chain)", async () => {
    const [first, second] = await twice(false);
    expect(first).toMatchObject({ value: MASK, withheld: true, reason: "unstable-chain" });
    expect(second).toMatchObject({ value: MASK, withheld: true, reason: "protected" });
  });
});

describe("out-of-process frames", () => {
  const files = {
    "index.html": page(`<iframe title="x" src="${CROSS}/outer.html"></iframe>`),
    "outer.html": page(`<iframe title="i" src="inner.html"></iframe><p id="o">zzouter</p>`),
    "inner.html": page(`<p id="p">zzinner</p><div id="h"></div>
<script>window.zzClosed = document.getElementById("h").attachShadow({ mode: "closed" }); window.zzClosed.innerHTML = "<b>zzc</b>";</script>`),
  };
  const framesOf = (ctx: CheckContext): { cross: Frame; inner: Frame } => {
    const cross = ctx.frames.find((f) => f.parent?.parent === null)?.frame;
    const inner = ctx.frames.find((f) => f.parent !== null && f.parent.parent !== null)?.frame;
    if (cross === undefined || inner === undefined) throw new Error("frames missing");
    return { cross, inner };
  };

  it("the identity of a cross-site frame and of a frame inside it is read", async () => {
    const [a, b] = await withTarget(
      files,
      async (ctx) => {
        const { cross, inner } = framesOf(ctx);
        return [await readFrameIdentity(cross), await readFrameIdentity(inner)];
      },
      { browser },
    );
    expect(a).not.toBeNull();
    expect(b).not.toBeNull();
    expect(b?.frameId).not.toBe(a?.frameId);
  });

  it("a piece inside a frame nested in a cross-site frame is derived", async () => {
    const p = await withTarget(files, async (ctx) => derivePiece(await outer(framesOf(ctx).inner, "#p"), ctx, sanitiser, { domLog: await startDomEventLog(ctx) }), { browser });
    expect(p).toEqual({ value: `<p id="p">zzinner</p>`, redactions: 0, withheld: false });
  });

  it("the log marks a same-process frame nested in a cross-site frame (its session is the cross-site frame's)", async () => {
    const r = await withTarget(
      files,
      async (ctx) => {
        const { cross, inner } = framesOf(ctx);
        const main = ctx.frames[0]?.frame as Frame;
        const log = await startDomEventLog(ctx);
        try {
          await settle();
          const clean = [log.changed(main), log.changed(cross), log.changed(inner)];
          await inner.evaluate(`document.getElementById("p").setAttribute("class", "zzs")`);
          await settle();
          return { clean, after: [log.changed(main), log.changed(cross), log.changed(inner)] };
        } finally {
          await log.stop();
        }
      },
      { browser },
    );
    expect(r.clean).toEqual([false, false, false]);
    expect(r.after).toEqual([false, true, true]);
  });
});

describe("CDP assumptions (brief: untested)", () => {
  async function logged(files: Record<string, string>, frameOf: (ctx: CheckContext) => Frame | undefined, change: (ctx: CheckContext) => Promise<unknown>): Promise<{ before: boolean; after: boolean }> {
    return withTarget(
      files,
      async (ctx) => {
        const frame = frameOf(ctx);
        if (frame === undefined) throw new Error("no frame");
        const log = await startDomEventLog(ctx);
        try {
          await settle();
          const before = log.changed(frame);
          await change(ctx);
          await settle();
          return { before, after: log.changed(frame) };
        } finally {
          await log.stop();
        }
      },
      { browser },
    );
  }

  it("a frame attached after the log starts marks its parent's document", async () => {
    const r = await logged(
      { "index.html": page(`<p>zz</p>`), "f.html": page("<p>zzf</p>") },
      (c) => c.frames[0]?.frame,
      (ctx) => ctx.page.evaluate(`(() => { const i = document.createElement("iframe"); i.src = "f.html"; i.title = "late"; document.body.appendChild(i); return new Promise((r) => i.onload = r); })()`),
    );
    expect(r).toEqual({ before: false, after: true });
  });

  it("a frame attached after the log starts, inside a cross-site frame, marks that frame", async () => {
    const r = await logged(
      { "index.html": page(`<iframe title="x" src="${CROSS}/outer.html"></iframe>`), "outer.html": page(`<p>zz</p>`), "f.html": page("<p>zzf</p>") },
      (c) => c.frames[1]?.frame,
      async (ctx) => {
        const f = ctx.frames[1]?.frame as Frame;
        await f.evaluate(`(() => { const i = document.createElement("iframe"); i.src = "f.html"; i.title = "late"; document.body.appendChild(i); return new Promise((r) => i.onload = r); })()`);
      },
    );
    expect(r).toEqual({ before: false, after: true });
  });

  for (const [label, origin] of [["same-origin", ""], ["cross-site", CROSS]] as const) {
    it(`a change inside a closed shadow root of a ${label} framed document marks that frame`, async () => {
      const r = await logged(
        {
          "index.html": page(`<iframe title="x" src="${origin}/f.html"></iframe>`),
          "f.html": page(`<div id="h"></div><script>window.zzClosed = document.getElementById("h").attachShadow({ mode: "closed" }); window.zzClosed.innerHTML = "<b id='b'>zzc</b>";</script>`),
        },
        (c) => c.frames[1]?.frame,
        async (ctx) => {
          const f = ctx.frames[1]?.frame as Frame;
          await f.evaluate(`window.zzClosed.getElementById("b").setAttribute("class", "zzchanged")`);
        },
      );
      expect(r).toEqual({ before: false, after: true });
    });
  }
});
