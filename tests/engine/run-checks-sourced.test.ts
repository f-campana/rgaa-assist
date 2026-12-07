/**
 * The guard wiring in `run-checks.ts` (M3 privacy design 3.2 to 3.6, build
 * part 4 step A): a sourced test provider, defined here, on local fixture
 * pages. Markers are `zz`-prefixed.
 */
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Browser, ElementHandle, Frame } from "playwright";
import type { CheckContext, CheckProvider, CheckRunResult, DeclaredText, Derivation, SourcedResult } from "../../src/checks/types.ts";
import { launchBrowser, runAudit } from "../../src/engine/index.ts";
import { PROTECTED_NOTE, fingerprintNote, unestablishedNote } from "../../src/engine/editable-context.ts";
import type { ProbeEntry, PrivacyProbe } from "../../src/engine/editable-context.ts";
import { UNSOURCED_MESSAGE, legacyNote, runProvider } from "../../src/engine/run-checks.ts";
import type { RunProvidersInput } from "../../src/engine/run-checks.ts";
import { MASK, createSanitiser } from "../../src/engine/sanitise.ts";
import { serveFixture, withTarget } from "../../src/engine/testing/index.ts";
import { ObservationSchema, RunFileSchema } from "../../src/schema/index.ts";
import type { CheckId, Observation } from "../../src/schema/index.ts";

let browser: Browser;
beforeAll(async () => {
  browser = await launchBrowser();
});
afterAll(async () => {
  await browser.close();
});

const sanitiser = createSanitiser();
const BODY = `<!doctype html><html lang="fr"><title>Fixture</title><body>
  <div id="a" class="x">zzplain</div>
  <div contenteditable="true" id="box"><span id="inbox">zzsecret</span></div>
  <p id="b">zzother</p>
</body></html>`;

const DECLARED: DeclaredText = {
  templates: ["Element {0} examined.", "{0} element(s) examined."],
  fingerprintLabels: ["dup"],
};
const CHECK = "custom/test-guard" as CheckId;

const mainFrame = (ctx: CheckContext): Frame => {
  const f = ctx.frames[0]?.frame;
  if (f === undefined) throw new Error("no frame");
  return f;
};
async function src(ctx: CheckContext, selector: string): Promise<Derivation["source"]> {
  const frame = mainFrame(ctx);
  const handle = await frame.$(selector);
  if (handle === null) throw new Error(`no ${selector}`);
  return { node: { frame: { frame }, handle } };
}

/** A sourced provider: `build` returns the result for its one check. */
function sourcedProvider(build: (ctx: CheckContext) => Promise<CheckRunResult>, declared: DeclaredText = DECLARED): CheckProvider {
  return {
    name: "custom/test-guard",
    checks: [{ id: CHECK, version: "1.0.0", defaultOptions: {}, declared }],
    run: async (ctx) => new Map<CheckId, CheckRunResult>([[CHECK, await build(ctx)]]),
  };
}

async function runOn(p: CheckProvider, extra: Partial<RunProvidersInput> = {}): Promise<Observation> {
  const [o] = await withTarget({ "index.html": BODY }, (_ctx, info) => runProvider(info.target, p, { timeoutMs: 20_000, sanitiser, ...extra }), { browser });
  if (o === undefined) throw new Error("no observation");
  expect(ObservationSchema.safeParse(o).success).toBe(true);
  return o;
}

/** Nothing engine-internal and no protected marker in what would be written. */
function expectClean(o: Observation): void {
  const text = JSON.stringify(o);
  expect(text).not.toMatch(/zzsecret|zzlegacy|"handle"|backendNodeId|axeTarget|"source"|"sourced"|"locatorList"|"slots"|"parts"|probe/i);
}

/** The usual fault: a plain item, a protected item, a fingerprint with one plain and one protected part. */
async function faultResult(ctx: CheckContext): Promise<CheckRunResult> {
  const sourced: SourcedResult = {
    evidence: [
      {
        kind: "dom_node",
        snippet: { source: await src(ctx, "#a"), kind: "snippet", shape: "outer" },
        locator: { source: await src(ctx, "#a"), kind: "locator" },
        note: { template: "Element {0} examined.", slots: [{ source: await src(ctx, "#a"), kind: "id" }] },
      },
      {
        kind: "dom_node",
        snippet: { source: await src(ctx, "#inbox"), kind: "snippet", shape: "outer" },
        locator: { source: await src(ctx, "#inbox"), kind: "locator" },
      },
    ],
    fingerprint: {
      label: "dup",
      parts: [
        { source: await src(ctx, "#a"), kind: "id" },
        { source: await src(ctx, "#inbox"), kind: "snippet", shape: "outer" },
      ],
    },
  };
  return { outcome: "fault", evidence: [], fingerprint: "", sourced };
}

describe("declared text and failed-source counts", () => {
  it("a derivation with no source counts 1 on every slot, fingerprint part included (3.5)", async () => {
    const o = await runOn(
      sourcedProvider(async () => ({
        outcome: "fault",
        evidence: [],
        fingerprint: "",
        sourced: {
          evidence: [
            {
              kind: "dom_node",
              snippet: { kind: "snippet", shape: "outer" },
              locator: { kind: "locator" },
              note: { template: "Element {0} examined.", slots: [{ kind: "id" }] },
            },
          ],
          fingerprint: { label: "dup", parts: [{ kind: "id" }] },
        },
      } as unknown as CheckRunResult)),
    );
    expect(o.evidence[0]?.redactions).toBe(4);
    expect(o.evidence[0]?.note).toBe(`${unestablishedNote("evaluation-failed")} ${fingerprintNote(1)}`);
    expect(o.fingerprint).toBe(`${CHECK}:dup:[withheld]`);
    expectClean(o);
  });

  it("a template added to the definition after it was registered is undeclared: check_error, nothing written", async () => {
    const declared: DeclaredText = { templates: ["Element {0} examined."], fingerprintLabels: [] };
    const p = sourcedProvider(async (ctx) => {
      (declared.templates as string[]).push("Late {0}.");
      return { outcome: "fault", evidence: [], fingerprint: "", sourced: { evidence: [{ kind: "text", note: { template: "Late {0}.", slots: [{ source: await src(ctx, "#a"), kind: "id" }] } }] } };
    }, declared);
    const o = await runOn(p);
    expect(o.outcome).toBe("error");
    expect(o.error?.kind).toBe("check_error");
    expect(JSON.stringify(o)).not.toContain("zzplain");
  });

  it("an item whose source fails counts its snippet and locator; a note with no derived slot counts 0 (3.5)", async () => {
    const o = await runOn(
      sourcedProvider(async (ctx) => ({
        outcome: "fault",
        evidence: [],
        fingerprint: "",
        sourced: { evidence: [{ kind: "dom_node", snippet: { source: await src(ctx, "#inbox"), kind: "snippet", shape: "outer" }, locator: { source: await src(ctx, "#inbox"), kind: "locator" }, note: { template: "{0} element(s) examined.", slots: [1] } }] },
      })),
    );
    expect(o.evidence[0]).toMatchObject({ snippet: MASK, locator: MASK, note: PROTECTED_NOTE, redactions: 2 });
  });
});

describe("sourced results through runProvider", () => {
  it("derives every piece through the guard, withholds protected pieces with counts, and strips references", async () => {
    const o = await runOn(sourcedProvider(faultResult));
    expect(o.outcome).toBe("fault");
    expect(o.evidence.map((e) => e.id)).toEqual(["e001", "e002"]);
    const [plain, prot] = o.evidence;
    expect(plain?.snippet).toBe('<div id="a" class="x">zzplain</div>');
    expect(plain?.locator).toBeTypeOf("string");
    expect(plain?.locator).not.toBe(MASK);
    // Its own note, then the fingerprint attribution (one withheld part).
    expect(plain?.note).toBe(`Element a examined. ${fingerprintNote(1)}`);
    expect(plain?.redactions).toBe(1);
    expect(prot).toEqual({ id: "e002", kind: "dom_node", snippet: MASK, locator: MASK, note: PROTECTED_NOTE, redactions: 2 });
    expect(o.fingerprint).toBe(`${CHECK}:dup:a|[withheld]`);
    expect(Object.keys(plain ?? {}).sort()).toEqual(["id", "kind", "locator", "note", "redactions", "snippet"]);
    expectClean(o);
  });

  it("withholds legacy raw strings on a sourced result, never writing them, and counts each", async () => {
    const o = await runOn(
      sourcedProvider(async (ctx) => {
        const r = await faultResult(ctx);
        return {
          ...r,
          evidence: [{ kind: "dom_node", locator: "#zzlegacy", snippet: "<p>zzlegacy</p>", note: "zzlegacy note" }],
          fingerprint: `${CHECK}:id=zzlegacy`,
        } as CheckRunResult;
      }),
    );
    // 3 legacy evidence strings and 1 legacy fingerprint, plus 1 withheld fingerprint part.
    expect(o.evidence[0]?.note).toBe(`Element a examined. ${fingerprintNote(1)} ${legacyNote(4)}`);
    expect(o.evidence[0]?.redactions).toBe(5);
    expect(o.evidence).toHaveLength(2);
    expectClean(o);
  });

  it("treats `<checkId>:<outcome>` as a replaced fingerprint and writes it when no sourced fingerprint is given", async () => {
    const o = await runOn(
      sourcedProvider(async (ctx) => ({
        outcome: "no_fault",
        evidence: [],
        fingerprint: `${CHECK}:no_fault`,
        sourced: {
          evidence: [
            {
              kind: "scope_examined",
              note: { template: "{0} element(s) examined.", slots: [3] },
              locatorList: [
                { source: await src(ctx, "#a"), kind: "locator" },
                { source: await src(ctx, "#inbox"), kind: "locator" },
                { source: await src(ctx, "#b"), kind: "locator" },
              ],
            },
          ],
        },
      })),
    );
    expect(o.fingerprint).toBe(`${CHECK}:no_fault`);
    const e = o.evidence[0];
    expect(e?.note).toBe("3 element(s) examined.");
    const list = JSON.parse(e?.locator ?? "null") as string[];
    expect(list).toHaveLength(3);
    expect(list[1]).toBe(MASK);
    expect(list[0]).not.toBe(MASK);
    expect(list[2]).not.toBe(MASK);
    expect(e?.redactions).toBe(1);
    expectClean(o);
  });

  it("gives check_error with a fixed message for an undeclared template, label, or a malformed item", async () => {
    const undeclared = await runOn(
      sourcedProvider(async () => ({ outcome: "cannot_tell", evidence: [], fingerprint: "", sourced: { evidence: [{ kind: "text", note: { template: "zzsecret {0}", slots: [1] } }] } })),
    );
    expect(undeclared).toMatchObject({ outcome: "error", evidence: [], error: { kind: "check_error", message: "invalid sourced result: note template not declared" } });
    expectClean(undeclared);

    const label = await runOn(
      sourcedProvider(async (ctx) => ({ outcome: "fault", evidence: [], fingerprint: "", sourced: { fingerprint: { label: "zzsecret", parts: [{ source: await src(ctx, "#a"), kind: "id" }] } } })),
    );
    expect(label.error?.message).toBe(`invalid sourced result: fingerprint label not declared by ${CHECK}`);

    const both = await runOn(
      sourcedProvider(async (ctx) => ({
        outcome: "no_fault",
        evidence: [],
        fingerprint: "",
        sourced: { evidence: [{ kind: "scope_examined", locator: { source: await src(ctx, "#a"), kind: "locator" }, locatorList: [] }] },
      })),
    );
    expect(both.error?.message).toBe("invalid sourced result: malformed sourced evidence");
  });

  it("withholds every piece not derived within the provider's guard budget, counted", async () => {
    const o = await runOn(sourcedProvider(faultResult), { guardTimeoutMs: 0 });
    const [first, second] = o.evidence;
    expect(first).toEqual({ id: "e001", kind: "dom_node", snippet: MASK, locator: MASK, note: `${unestablishedNote("timeout")} ${fingerprintNote(2)}`, redactions: 2 + 1 + 2 });
    expect(second).toEqual({ id: "e002", kind: "dom_node", snippet: MASK, locator: MASK, note: unestablishedNote("timeout"), redactions: 2 });
    expect(o.fingerprint).toBe(`${CHECK}:dup:[withheld]|[withheld]`);
    expectClean(o);
  });

  it("reaches the probe hooks only through privacyProbe: a forced walk failure or timeout withholds the composite", async () => {
    const snippetOnly = sourcedProvider(async (ctx) => ({
      outcome: "fault",
      evidence: [],
      fingerprint: "",
      sourced: { evidence: [{ kind: "dom_node", snippet: { source: await src(ctx, "#a"), kind: "snippet", shape: "outer" }, locator: { source: await src(ctx, "#a"), kind: "locator" } }] },
    }));
    for (const hook of [{ forceCompositeWalkFailure: { atNode: 1 } }, { forceCompositeWalkTimeout: { atNode: 1 } }]) {
      const entries: ProbeEntry[] = [];
      const privacyProbe: PrivacyProbe = { record: (e) => entries.push(e), ...hook };
      const o = await runOn(snippetOnly, { privacyProbe });
      expect(o.evidence[0]?.snippet).toBe(MASK);
      expect(o.evidence[0]?.locator).toBe(MASK);
      expect(o.evidence[0]?.redactions).toBe(2);
      const snip = entries.find((e) => e.pieceKind === "snippet:outer");
      expect(snip).toMatchObject({ verdict: "withheld", count: 1 });
      expect(snip?.reason).toBe("forceCompositeWalkTimeout" in hook ? "timeout" : "evaluation-failed");
      expectClean(o);
    }
    // Without the probe, the same provider keeps the plain composite.
    const plain = await runOn(snippetOnly);
    expect(plain.evidence[0]?.snippet).toBe('<div id="a" class="x">zzplain</div>');
  });

  it("disposes the handles a sourced result references once the guard is done", async () => {
    let kept: ElementHandle | undefined;
    await runOn(
      sourcedProvider(async (ctx) => {
        const s = await src(ctx, "#a");
        kept = (s as unknown as { node: { handle: ElementHandle } }).node.handle;
        return { outcome: "fault", evidence: [], fingerprint: "", sourced: { evidence: [{ kind: "dom_node", snippet: { source: s, kind: "snippet", shape: "startTag" } }] } };
      }),
    );
    await expect(kept?.evaluate(() => 1)).rejects.toThrow();
  });

  it("records an unsourced result as check_error with the fixed message, reading none of its strings", async () => {
    const o = await runOn({
      name: "custom/legacy",
      checks: [{ id: CHECK, version: "1.0.0", defaultOptions: {} }],
      run: async () =>
        new Map<CheckId, CheckRunResult>([[CHECK, { outcome: "fault", evidence: [{ kind: "dom_node", locator: "#a", snippet: '<div id="a">zzplain</div>', note: "seen" }], fingerprint: `${CHECK}:id=a` }]]),
    });
    expect(o).toMatchObject({ outcome: "error", evidence: [], fingerprint: `${CHECK}:error`, error: { kind: "check_error", message: UNSOURCED_MESSAGE } });
    expect(JSON.stringify(o)).not.toContain("zzplain");
  });
});

describe("sourced results through runAudit", () => {
  it("writes guarded evidence to run.json with no reference, marker or probe trace", async () => {
    const server = await serveFixture({ "index.html": BODY });
    const dir = mkdtempSync(join(tmpdir(), "rgaa-sourced-"));
    try {
      const samplePath = join(dir, "sample.json");
      writeFileSync(samplePath, JSON.stringify({ project: { name: "Sourced", ruleset: "rgaa-4.1.2" }, pages: [{ id: "home", url: server.url("index.html"), kinds: ["home"] }] }));
      const id = "custom/8-2-id-duplicate" as CheckId;
      const provider: CheckProvider = {
        name: "custom/stub-sourced",
        checks: [{ id, version: "0.0.1-stub", defaultOptions: {}, declared: DECLARED }],
        run: async (ctx) => {
          const r = (await faultResult(ctx)) as { sourced: SourcedResult };
          return new Map<CheckId, CheckRunResult>([[id, { outcome: "fault", evidence: [], fingerprint: "", sourced: r.sourced }]]);
        },
      };
      const entries: ProbeEntry[] = [];
      const r = await runAudit({ samplePath, outDir: join(dir, "out"), providers: [provider], timeouts: { settle: 500 }, privacyProbe: { record: (e) => entries.push(e) } });
      expect(r.exitCode).toBe(0);
      const text = readFileSync(r.runFilePath ?? "", "utf8");
      const run = RunFileSchema.parse(JSON.parse(text));
      expect(text).not.toMatch(/zzsecret|"handle"|backendNodeId|axeTarget|"source"|"sourced"|"locatorList"|"slots"|privacyProbe|pieceKind|probeKey/);
      const obs = run.observations.find((o) => o.checkId === id);
      expect(obs?.evidence[1]).toMatchObject({ snippet: MASK, locator: MASK, note: PROTECTED_NOTE });
      expect(obs?.fingerprint).toBe(`${id}:dup:a|[withheld]`);
      expect(entries.length).toBeGreaterThan(0);
    } finally {
      await server.close();
      rmSync(dir, { recursive: true, force: true });
    }
  }, 120_000);
});
