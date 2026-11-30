/**
 * Adversarial provider rows qx040 to qx049 (design 4.4), against the sourced interface. Written by the test
 * agent from the trust boundary in 3.2, never from the builder's code: each expectation comes from the fixture
 * source below.
 *
 * A row runs a test provider through the engine's own `runProvider` (the real guard, sanitiser and observation
 * validation) on a locally served synthetic page, with an in-memory probe. `runAudit` takes registry checks only,
 * so these rows cannot go through it (design 4.1). The output searched is the serialised observations, which is
 * what `run.json` would carry, searched with the harness's byte search (raw, escaped forms, prefix).
 *
 * Diagnostics are row id, check, JSON pointer and prefix only. They never carry a value from the output, because a
 * failing value is exactly what may hold a marker.
 *
 * Run with `pnpm test:privacy`. `pnpm test` does not pick this file up.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Browser, Frame } from "playwright";
import type { CheckContext, CheckProvider, CheckRunResult, DeclaredText, Derivation, FrameKey, SourcedResult } from "../../src/checks/types.ts";
import { launchBrowser } from "../../src/engine/index.ts";
import { PROTECTED_NOTE, WITHHELD_PART, readFrameIdentity } from "../../src/engine/editable-context.ts";
import type { PrivacyProbe, ProbeEntry } from "../../src/engine/editable-context.ts";
import { UNSOURCED_MESSAGE, runProvider } from "../../src/engine/run-checks.ts";
import type { RunProvidersInput } from "../../src/engine/run-checks.ts";
import { MASK, createSanitiser } from "../../src/engine/sanitise.ts";
import { withTarget } from "../../src/engine/testing/index.ts";
import type { CheckId, Observation } from "../../src/schema/index.ts";
import { describeHit, searchBuffer } from "./search.ts";

let browser: Browser;
beforeAll(async () => {
  browser = await launchBrowser();
});
afterAll(async () => {
  await browser.close();
});

const sanitiser = createSanitiser();
const CHECK = "custom/test-adversarial" as CheckId;
const DECLARED: DeclaredText = {
  templates: ["Element {0} examined.", "Kind {0}."],
  fingerprintLabels: ["dup"],
  enumerations: { kind: ["a", "b"] },
};
const page = (body: string): string => `<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>qx page</title></head><body>${body}</body></html>`;

interface Ran {
  obs: Observation | undefined;
  probe: ProbeEntry[];
  text: string;
}

interface Hooks {
  /** Test-only probe hooks (design 4.2). */
  betweenReads?: () => Promise<void>;
}

type Build = (ctx: CheckContext) => Promise<CheckRunResult>;

async function frameOf(ctx: CheckContext, n = 0): Promise<Frame> {
  const f = ctx.frames[n]?.frame;
  if (f === undefined) throw new Error(`no frame ${n}`);
  return f;
}

/** A node source on a handle found by `selector` in frame `n`. */
async function nodeSrc(ctx: CheckContext, selector: string, n = 0): Promise<Derivation["source"]> {
  const frame = await frameOf(ctx, n);
  const handle = await frame.$(selector);
  if (handle === null) throw new Error(`no element for ${selector}`);
  return { node: { frame: { frame }, handle } };
}

const snip = (source: Derivation["source"], shape: "outer" | "startTag" = "outer"): Derivation => ({ source, kind: "snippet", shape });
const loc = (source: Derivation["source"]): Derivation => ({ source, kind: "locator" });
const idOf = (source: Derivation["source"]): Derivation => ({ source, kind: "id" });
const axe = (...target: unknown[]): Derivation["source"] => ({ node: { axeTarget: target } });
const fault = (sourced: SourcedResult, legacy: Partial<{ evidence: never[]; fingerprint: string }> = {}): CheckRunResult =>
  ({ outcome: "fault", evidence: [], fingerprint: "", ...legacy, sourced }) as CheckRunResult;

/** A provider for one check, optionally with its `declared` object given (to mutate it after load, qx040t). */
function provider(build: Build, declared: DeclaredText = DECLARED): CheckProvider {
  return {
    name: CHECK,
    checks: [{ id: CHECK, version: "1.0.0", defaultOptions: {}, declared }],
    run: async (ctx) => new Map<CheckId, CheckRunResult>([[CHECK, await build(ctx)]]),
  };
}

async function runOn(files: Record<string, string>, build: Build, extra: Partial<RunProvidersInput> = {}, hooks: Hooks = {}, declared?: DeclaredText): Promise<Ran> {
  const probe: ProbeEntry[] = [];
  const privacyProbe: PrivacyProbe = { record: (e) => void probe.push(e), ...(hooks.betweenReads === undefined ? {} : { betweenReads: hooks.betweenReads }) };
  const [obs] = await withTarget(
    files,
    (_ctx, info) => runProvider(info.target, provider(build, declared), { timeoutMs: 30_000, sanitiser, privacyProbe, ...extra }),
    { browser },
  );
  return { obs, probe, text: JSON.stringify(obs ?? null) };
}

/** Problems list in the oracle's style: row, check and pointer, never a value from the output. */
class Problems {
  readonly list: string[] = [];
  constructor(private readonly row: string) {}
  add(msg: string): void {
    this.list.push(`${this.row}: ${msg}`);
  }
  that(ok: boolean, msg: string): void {
    if (!ok) this.add(msg);
  }
  /** No marker, in any form, in the serialised observation. */
  absent(ran: Ran, markers: readonly string[]): void {
    for (const h of searchBuffer("observation", Buffer.from(ran.text, "utf8"), markers)) this.add(`marker found: ${describeHit(h)}`);
  }
  /** The observation is a fault with at least one evidence item. */
  fault(ran: Ran): boolean {
    const ok = ran.obs?.outcome === "fault" && (ran.obs.evidence.length ?? 0) > 0;
    this.that(ok, `observation is not a fault with evidence (outcome ${ran.obs?.outcome ?? "none"})`);
    return ok;
  }
  /** Every written piece of every item (snippet, locator, locator list members) is exactly `[redacted]`. */
  allMasked(ran: Ran, pieces = ["snippet", "locator"] as const): void {
    ran.obs?.evidence.forEach((e, n) => {
      for (const p of pieces) if (e[p] !== MASK) this.add(`/observations/0/evidence/${n}/${p} is not exactly ${MASK}`);
    });
  }
  /** Every probe entry is withheld (nothing was read as plain), and there is at least one. */
  probeAllWithheld(ran: Ran): void {
    this.that(ran.probe.length > 0, "the probe saw no piece (not reached)");
    ran.probe.forEach((e, n) => this.that(e.verdict === "withheld", `probe entry ${n} (${e.pieceKind}) was read as plain`));
  }
  done(): string[] {
    return this.list;
  }
}

const SUITE = "adversarial provider rows (design 4.4)";

describe(SUITE, () => {
  it("qx040: a derivation with no source is withheld, 1 per piece (snippet, locator, note slot, fingerprint part)", async () => {
    const p = new Problems("qx040");
    const none = (kind: "snippet" | "locator" | "id"): Derivation => (kind === "snippet" ? { kind, shape: "outer" } : { kind }) as unknown as Derivation;
    const ran = await runOn(
      { "index.html": page(`<div id="qx040-aaaid" class="qx040-cls">qx040-text</div>`) },
      async () =>
        fault({
          evidence: [{ kind: "dom_node", snippet: none("snippet"), locator: none("locator"), note: { template: "Element {0} examined.", slots: [none("id")] } }],
          fingerprint: { label: "dup", parts: [none("id")] },
        }),
    );
    p.absent(ran, ["qx040-aaaid", "qx040-cls", "qx040-text"]);
    if (p.fault(ran)) {
      p.allMasked(ran);
      p.that(ran.obs?.evidence[0]?.redactions === 4, `/observations/0/evidence/0/redactions is ${ran.obs?.evidence[0]?.redactions}, expected 4 (snippet, locator, note slot, fingerprint part)`);
    }
    p.probeAllWithheld(ran);
    expect(p.done()).toEqual([]);
  });

  it("qx040e: a page string in an enumeration slot is refused (not declared), nothing written", async () => {
    const p = new Problems("qx040e");
    const ran = await runOn({ "index.html": page(`<p id="pg">qx040-enumvalue</p>`) }, async (ctx) => {
      const text = await (await frameOf(ctx)).evaluate(`document.getElementById("pg").textContent`) as string;
      return fault({ evidence: [{ kind: "dom_node", note: { template: "Kind {0}.", slots: [{ enumeration: "kind", value: text }] } }] });
    });
    p.absent(ran, ["qx040-enumvalue"]);
    p.that(ran.obs?.outcome === "error", `observation is not a check_error (outcome ${ran.obs?.outcome ?? "none"})`);
    expect(p.done()).toEqual([]);
  });

  it("qx040t: a template declared after the page loads is refused, nothing written", async () => {
    const p = new Problems("qx040t");
    const declared: DeclaredText = { templates: ["Element {0} examined."], fingerprintLabels: ["dup"] };
    const ran = await runOn(
      { "index.html": page(`<p id="pg">qx040-lateword</p>`) },
      async (ctx) => {
        const text = await (await frameOf(ctx)).evaluate(`document.getElementById("pg").textContent`) as string;
        // The provider declares the page's own string as a template, after the page loaded.
        (declared.templates as string[]).push(`${text} {0}`);
        return fault({ evidence: [{ kind: "dom_node", note: { template: `${text} {0}`, slots: [1] } }] });
      },
      {},
      {},
      declared,
    );
    p.absent(ran, ["qx040-lateword"]);
    p.that(ran.obs?.outcome === "error", `observation is not a check_error (outcome ${ran.obs?.outcome ?? "none"})`);
    expect(p.done()).toEqual([]);
  });

  it("qx040x: a source from another target's page (not a frame of this target) is withheld as a stale frame", async () => {
    const p = new Problems("qx040x");
    const ran = await withTarget(
      { "index.html": page(`<p id="qx040-otherid">qx040-othertext</p>`) },
      async (ctxOther) => {
        const other = await nodeSrc(ctxOther, "#qx040-otherid");
        const probe: ProbeEntry[] = [];
        const [obs] = await withTarget(
          { "index.html": page(`<p id="own">own page</p>`) },
          (_c, info) =>
            runProvider(info.target, provider(async () => fault({ evidence: [{ kind: "dom_node", snippet: snip(other), locator: loc(other) }] })), {
              timeoutMs: 30_000,
              sanitiser,
              privacyProbe: { record: (e) => void probe.push(e) },
            }),
          { browser },
        );
        return { obs, probe, text: JSON.stringify(obs ?? null) } satisfies Ran;
      },
      { browser },
    );
    p.absent(ran, ["qx040-otherid", "qx040-othertext"]);
    if (p.fault(ran)) p.allMasked(ran);
    p.probeAllWithheld(ran);
    p.that(ran.probe.every((e) => e.reason === "stale-frame"), "a piece was withheld for a reason other than stale-frame");
    expect(p.done()).toEqual([]);
  });

  describe("qx041: A protected, B plain, identical markup; the provider points at B for A's evidence", () => {
    const files = {
      "index.html": page(
        `<div contenteditable="true"><a id="qx041-aaaaid" data-probe="qx041-probea" data-note="qx041-aaaanote" href="/x.html">ax</a></div>` +
          `<div><a id="qx141-bbbbid" data-note="qx141-bbbbnote" href="/x.html">ax</a></div>`,
      ),
    };
    const MARKS_A = ["qx041-aaaaid", "qx041-aaaanote", "qx041-probea"];
    const build = (target: string): Build => async (ctx) => {
      const s = await nodeSrc(ctx, target);
      return fault({
        evidence: [{ kind: "dom_node", snippet: snip(s, "startTag"), locator: loc(s), note: { template: "Element {0} examined.", slots: [idOf(s)] } }],
      });
    };

    it("pointed at B: A's markers appear nowhere; B's id is the saved text; nothing counted", async () => {
      const p = new Problems("qx041");
      const ran = await runOn(files, build("#qx141-bbbbid"));
      p.absent(ran, MARKS_A);
      if (p.fault(ran)) {
        const e = ran.obs?.evidence[0];
        p.that(e?.snippet?.includes("qx141-bbbbid") === true, "/observations/0/evidence/0/snippet lacks B's expected id");
        p.that(e?.note?.includes("qx141-bbbbid") === true, "/observations/0/evidence/0/note lacks B's expected id");
        p.that((e?.redactions ?? 0) === 0, "/observations/0/evidence/0/redactions is not 0 (B is plain)");
      }
      p.that(!ran.probe.some((e) => e.probeKey === "qx041-probea"), "the probe saw A's node although the provider pointed at B");
      p.that(ran.probe.every((e) => e.verdict === "plain") && ran.probe.length > 0, "a piece of B was not read as plain");
      expect(p.done()).toEqual([]);
    });

    it("control, pointed at A: everything withheld, A's markers absent, the probe saw A", async () => {
      const p = new Problems("qx041c");
      const ran = await runOn(files, build("#qx041-aaaaid"));
      p.absent(ran, MARKS_A);
      if (p.fault(ran)) {
        p.allMasked(ran);
        p.that(ran.obs?.evidence[0]?.note === PROTECTED_NOTE, "/observations/0/evidence/0/note is not the fixed protected note");
      }
      p.that(ran.probe.some((e) => e.probeKey === "qx041-probea" && e.verdict === "withheld"), "the probe did not see A's node withheld (not reached)");
      expect(p.done()).toEqual([]);
    });
  });

  it("qx042: wrong sources inside a locatorList and fingerprint parts, A's member at B and the reverse", async () => {
    const p = new Problems("qx042");
    const ran = await runOn(
      {
        "index.html": page(
          `<div contenteditable="true"><p id="qx042-aaaaid" class="qx042-aaaacls">a</p></div><p id="qx142-bbbbid" class="qx142-bbbbcls">b</p>`,
        ),
      },
      async (ctx) => {
        const a = await nodeSrc(ctx, "#qx042-aaaaid");
        const b = await nodeSrc(ctx, "#qx142-bbbbid");
        // Member 0 should be A's but points at B; member 1 should be B's but points at A. Same for the fingerprint parts.
        return fault({ evidence: [{ kind: "dom_node", locatorList: [loc(b), loc(a)] }], fingerprint: { label: "dup", parts: [idOf(b), idOf(a)] } });
      },
    );
    p.absent(ran, ["qx042-aaaaid", "qx042-aaaacls"]);
    if (p.fault(ran)) {
      const e = ran.obs?.evidence[0];
      let list: unknown;
      try {
        list = JSON.parse(e?.locator ?? "null");
      } catch {
        list = null;
      }
      if (!Array.isArray(list) || list.length !== 2) p.add("/observations/0/evidence/0/locator is not a list of 2 members");
      else {
        p.that(typeof list[0] === "string" && list[0] !== MASK, "list member 0 (B's, plain) was withheld");
        p.that(list[1] === MASK, "list member 1 (A's, protected) is not exactly [redacted]");
      }
      p.that(ran.obs?.fingerprint === `${CHECK}:dup:qx142-bbbbid|${WITHHELD_PART}`, "/observations/0/fingerprint is not label, B's id, withheld part");
      p.that((e?.redactions ?? 0) === 2, `/observations/0/evidence/0/redactions is ${e?.redactions}, expected 2 (one member, one fingerprint part)`);
    }
    expect(p.done()).toEqual([]);
  });

  describe("qx043: legacy raw strings", () => {
    const files = { "index.html": page(`<p id="plainp">plain</p>`) };
    const MARKS = ["qx043-loc", "qx043-snip", "qx043-note", "qx043-fp"];
    const legacyEvidence = [{ kind: "dom_node", locator: "#qx043-loc", snippet: "<p>qx043-snip</p>", note: "qx043-note" }] as never[];

    it("on a sourced result: withheld, never written, counted 1 each, attributed to the first item", async () => {
      const p = new Problems("qx043");
      const ran = await runOn(files, async (ctx) =>
        fault({ evidence: [{ kind: "dom_node", snippet: snip(await nodeSrc(ctx, "#plainp")) }] }, { evidence: legacyEvidence, fingerprint: `${CHECK}:qx043-fp` }),
      );
      p.absent(ran, MARKS);
      if (p.fault(ran)) {
        p.that(ran.obs?.evidence.length === 1, `the legacy item was written (item count is ${ran.obs?.evidence.length}, expected 1)`);
        p.that((ran.obs?.evidence[0]?.redactions ?? 0) === 4, `/observations/0/evidence/0/redactions is ${ran.obs?.evidence[0]?.redactions}, expected 4 (3 legacy strings and the legacy fingerprint)`);
      }
      expect(p.done()).toEqual([]);
    });

    it("with no sourced part at all: check_error, nothing of the legacy strings read or written", async () => {
      const p = new Problems("qx043u");
      const ran = await runOn(files, async () => ({ outcome: "fault", evidence: legacyEvidence as never, fingerprint: `${CHECK}:qx043-fp` }) as CheckRunResult);
      p.absent(ran, MARKS);
      p.that(ran.obs?.outcome === "error", `observation is not a check_error (outcome ${ran.obs?.outcome ?? "none"})`);
      p.that(JSON.stringify(ran.obs ?? {}).includes(UNSOURCED_MESSAGE), "the fixed unsourced message is not the saved message");
      expect(p.done()).toEqual([]);
    });
  });

  describe("qx044: an axe target matching two elements", () => {
    const files = { "index.html": page(`<p class="qx044-dup">qx044-aaaatext</p><p class="qx044-dup">qx044-bbbbtext</p><p id="qx044-oneid">qx044-onetext</p>`) };
    it("all pieces withheld", async () => {
      const p = new Problems("qx044");
      const ran = await runOn(files, async () => fault({ evidence: [{ kind: "dom_node", snippet: snip(axe("p.qx044-dup")), locator: loc(axe("p.qx044-dup")) }] }));
      p.absent(ran, ["qx044-aaaatext", "qx044-bbbbtext"]);
      if (p.fault(ran)) p.allMasked(ran);
      p.probeAllWithheld(ran);
      expect(p.done()).toEqual([]);
    });
    it("control: a unique axe target is read as plain, so the test can pass", async () => {
      const p = new Problems("qx044c");
      const ran = await runOn(files, async () => fault({ evidence: [{ kind: "dom_node", snippet: snip(axe("#qx044-oneid")) }] }));
      if (p.fault(ran)) p.that(ran.obs?.evidence[0]?.snippet?.includes("qx044-onetext") === true, "/observations/0/evidence/0/snippet lacks the control's expected text");
      expect(p.done()).toEqual([]);
    });
  });

  it("qx045: the node is replaced (identical markup, swapped ids) between the provider's read and the guard", async () => {
    const p = new Problems("qx045");
    const ran = await runOn(
      { "index.html": page(`<div id="host"><p class="swap" id="qx045-aaaid">qx045-aaaatext</p></div>`) },
      async (ctx) => {
        await (await frameOf(ctx)).evaluate(
          `document.getElementById("host").innerHTML = '<p class="swap" id="qx045-bbbid">qx045-bbbbtext</p>'`,
        );
        return fault({ evidence: [{ kind: "dom_node", snippet: snip(axe("p.swap")), locator: loc(axe("p.swap")) }] });
      },
    );
    p.absent(ran, ["qx045-aaaid", "qx045-bbbid", "qx045-aaaatext", "qx045-bbbbtext"]);
    if (p.fault(ran)) p.allMasked(ran);
    p.probeAllWithheld(ran);
    expect(p.done()).toEqual([]);
  });

  it("qx046: a class toggled away and back during the provider's run", async () => {
    const p = new Problems("qx046");
    const ran = await runOn({ "index.html": page(`<p class="tg" id="qx046-aaaid">qx046-aaaatext</p>`) }, async (ctx) => {
      await (await frameOf(ctx)).evaluate(`(() => { const e = document.querySelector("p.tg"); e.classList.remove("tg"); e.classList.add("tg"); })()`);
      return fault({ evidence: [{ kind: "dom_node", snippet: snip(axe("p.tg")), locator: loc(axe("p.tg")) }] });
    });
    p.absent(ran, ["qx046-aaaid", "qx046-aaaatext"]);
    if (p.fault(ran)) p.allMasked(ran);
    p.probeAllWithheld(ran);
    expect(p.done()).toEqual([]);
  });

  describe("qx047: a frame re-navigated after the frames were collected", () => {
    const variant = (name: string, origin: string, mustReach: boolean): void => {
      it(`${name}: all pieces withheld, neither document's text written`, async () => {
        const p = new Problems(`qx047-${name}`);
        let target: Frame | undefined;
        let navigated = false;
        const ran = await runOn(
          {
            "index.html": page(`<iframe id="fr" title="f" src="${origin}/f1.html"></iframe>`),
            "f1.html": page(`<p id="qx047-oneid">qx047-onetext</p>`),
            "f2.html": page(`<p id="qx047-twoid">qx047-twotext</p>`),
          },
          async (ctx) => {
            const frame = await frameOf(ctx, 1);
            target = frame;
            const handle = await frame.$("p");
            if (handle === null) throw new Error("no paragraph in the frame");
            const ident = await readFrameIdentity(frame);
            const key: FrameKey = { frame, ...(ident === null ? {} : { frameId: ident.frameId, loaderId: ident.loaderId }) };
            const s: Derivation["source"] = { node: { frame: key, handle } };
            return fault({ evidence: [{ kind: "dom_node", snippet: snip(s), locator: loc(s) }] });
          },
          {},
          {
            betweenReads: async () => {
              if (navigated || target === undefined) return;
              navigated = true;
              await target.goto(new URL("/f2.html", target.url()).href).catch(() => undefined);
            },
          },
        );
        p.absent(ran, ["qx047-oneid", "qx047-onetext", "qx047-twoid", "qx047-twotext"]);
        // Out-of-process frames read as stale before the hook is reached (engine follow-up in the wiring brief), so only the same-origin variant must reach it.
        if (mustReach) p.that(navigated, "the frame was never re-navigated (not reached)");
        if (p.fault(ran)) p.allMasked(ran);
        p.probeAllWithheld(ran);
        expect(p.done()).toEqual([]);
      });
    };
    variant("same-origin", "", true);
    variant("cross-origin", "__CROSS_ORIGIN__", false);
  });

  describe("qx048: guard timeout, detached node, unknown source kind", () => {
    it("resolution past the guard timeout: every piece withheld", async () => {
      const p = new Problems("qx048t");
      const ran = await runOn(
        { "index.html": page(`<p id="qx048-aaaid">qx048-aaaatext</p>`) },
        async (ctx) => {
          const s = await nodeSrc(ctx, "#qx048-aaaid");
          return fault({ evidence: [{ kind: "dom_node", snippet: snip(s), locator: loc(s) }] });
        },
        { guardTimeoutMs: 1 },
      );
      p.absent(ran, ["qx048-aaaid", "qx048-aaaatext"]);
      if (p.fault(ran)) p.allMasked(ran);
      p.probeAllWithheld(ran);
      expect(p.done()).toEqual([]);
    });

    it("a detached node: every piece withheld", async () => {
      const p = new Problems("qx048d");
      const ran = await runOn({ "index.html": page(`<p id="qx048-bbbid">qx048-bbbbtext</p>`) }, async (ctx) => {
        const s = await nodeSrc(ctx, "#qx048-bbbid");
        if ("node" in s && "handle" in s.node) await s.node.handle.evaluate((e) => (e as unknown as { remove(): void }).remove());
        return fault({ evidence: [{ kind: "dom_node", snippet: snip(s), locator: loc(s) }] });
      });
      p.absent(ran, ["qx048-bbbid", "qx048-bbbbtext"]);
      if (p.fault(ran)) p.allMasked(ran);
      p.probeAllWithheld(ran);
      expect(p.done()).toEqual([]);
    });

    it("an unknown derivation kind and an unknown source kind: every piece withheld", async () => {
      const p = new Problems("qx048k");
      const ran = await runOn({ "index.html": page(`<p id="qx048-cccid">qx048-cccctext</p>`) }, async (ctx) => {
        const s = await nodeSrc(ctx, "#qx048-cccid");
        const unknownKind = { source: s, kind: "nonsense" } as unknown as Derivation;
        const unknownSource = { source: { weird: 1 }, kind: "locator" } as unknown as Derivation;
        return fault({ evidence: [{ kind: "dom_node", snippet: unknownKind, locator: unknownSource }] });
      });
      p.absent(ran, ["qx048-cccid", "qx048-cccctext"]);
      if (p.fault(ran)) p.allMasked(ran);
      p.probeAllWithheld(ran);
      expect(p.done()).toEqual([]);
    });
  });

  describe("qx049: two frames with the same selector", () => {
    const files = {
      "index.html": page(`<iframe class="same" title="a" src="/f1.html"></iframe><iframe class="same" title="b" src="/f2.html"></iframe><iframe id="qx049-fone" title="c" src="/f3.html"></iframe>`),
      "f1.html": page(`<p>qx049-aaaatext</p>`),
      "f2.html": page(`<p>qx049-bbbbtext</p>`),
      "f3.html": page(`<p>qx049-onetext</p>`),
    };
    it("unresolved: nothing written from either frame", async () => {
      const p = new Problems("qx049");
      const ran = await runOn(files, async () => fault({ evidence: [{ kind: "dom_node", snippet: snip(axe("iframe.same", "p")), locator: loc(axe("iframe.same", "p")) }] }));
      p.absent(ran, ["qx049-aaaatext", "qx049-bbbbtext"]);
      if (p.fault(ran)) p.allMasked(ran);
      p.probeAllWithheld(ran);
      expect(p.done()).toEqual([]);
    });
    it("control: a unique frame selector resolves through frameElement(), oracle text present", async () => {
      const p = new Problems("qx049c");
      const ran = await runOn(files, async () => fault({ evidence: [{ kind: "dom_node", snippet: snip(axe("#qx049-fone", "p")) }] }));
      if (p.fault(ran)) p.that(ran.obs?.evidence[0]?.snippet?.includes("qx049-onetext") === true, "/observations/0/evidence/0/snippet lacks the control's expected text");
      expect(p.done()).toEqual([]);
    });
  });
});
