import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Browser } from "playwright";
import type { CheckContext, CheckProvider, CheckRunResult } from "../../src/checks/types.ts";
import { AXE_RULE_IDS, MAIN_BLOCKED_MESSAGE, VERSION_MISMATCH_MESSAGE } from "../../src/checks/axe/index.ts";
import { ruleNotReportedMessage } from "../../src/checks/axe/map.ts";
import { FAMILY_A_ERRORS } from "../../src/checks/custom/family-a/result.ts";
import { TOP_UNREADABLE } from "../../src/checks/custom/family-b/read.ts";
import { DERIVE_FAILED } from "../../src/checks/custom/family-c/result.ts";
import { allProviders } from "../../src/checks/index.ts";
import { launchBrowser } from "../../src/engine/browser.ts";
import { EngineBugError, UNSOURCED_MESSAGE, runProvider, runProviders, validateProviders } from "../../src/engine/run-checks.ts";
import { createSanitiser } from "../../src/engine/sanitise.ts";
import { withTarget } from "../../src/engine/testing/index.ts";
import type { ExaminableTarget } from "../../src/engine/target.ts";
import { ObservationSchema } from "../../src/schema/index.ts";
import type { CheckId } from "../../src/schema/index.ts";

let browser: Browser;
beforeAll(async () => {
  browser = await launchBrowser();
});
afterAll(async () => {
  await browser.close();
});

const PAGE = { "index.html": '<!doctype html><html lang="fr"><title>Page</title><form><input id="nom" value="Jean"></form>' };
const sanitiser = createSanitiser();
const JWT = "eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJwbGFudGVkIn0.c2lnbmF0dXJlLXBsYW50ZWQ";

function provider(name: string, ids: string[], run: (ctx: CheckContext) => Promise<ReadonlyMap<CheckId, CheckRunResult>>): CheckProvider {
  return { name, checks: ids.map((id) => ({ id, version: "1.0.0", defaultOptions: { limit: 5, mode: "a" } })), run };
}

/** A sourced result with no evidence (legacy fields replaced). */
const bare = (outcome: "cannot_tell" | "no_fault" | "fault"): CheckRunResult => ({ outcome, evidence: [], fingerprint: "", sourced: { evidence: [] } });

/** Run one provider on the fixture page, as the engine does. */
async function onPage<T>(fn: (target: ExaminableTarget) => Promise<T>): Promise<T> {
  return withTarget(PAGE, async (_ctx, info) => fn(info.target), { browser });
}

describe("running providers", () => {
  it("records an unsourced result as check_error with the fixed message, with effective options, reading none of its strings", async () => {
    const p = provider("custom/test", ["custom/test-a", "custom/test-b"], async (ctx) => {
      const snippet = await ctx.page.locator("#nom").evaluate((el) => el.outerHTML);
      return new Map<CheckId, CheckRunResult>([
        [
          "custom/test-a",
          {
            outcome: "fault",
            evidence: [
              { kind: "dom_node", locator: "#nom", snippet, note: `see ${ctx.page.url()}?token=planted` },
              { kind: "text", note: `state ${JWT}` },
            ],
            fingerprint: "custom/test-a:id=nom",
          },
        ],
        ["custom/test-b", { outcome: "no_fault", evidence: [{ kind: "scope_examined", note: "1 element examined" }], fingerprint: "custom/test-b:no_fault" }],
      ]);
    });
    const obs = await onPage((t) => runProvider(t, p, { timeoutMs: 5_000, sanitiser, runOptions: { "custom/test-a": { limit: 9 } } }));
    expect(obs.map((o) => o.id)).toEqual(["fixture/initial:custom/test-a", "fixture/initial:custom/test-b"]);
    for (const o of obs) {
      expect(ObservationSchema.safeParse(o).success).toBe(true);
      expect(o).toMatchObject({ outcome: "error", evidence: [], fingerprint: `${o.checkId}:error`, error: { kind: "check_error", message: UNSOURCED_MESSAGE } });
    }
    const [a, b] = obs;
    expect(a?.options).toEqual({ limit: 9, mode: "a" });
    expect(b?.options).toEqual({ limit: 5, mode: "a" });
    expect(a?.checkVersion).toBe("1.0.0");
    const text = JSON.stringify(obs);
    for (const planted of ["Jean", "planted", JWT, "id=nom", "1 element examined"]) expect(text).not.toContain(planted);
  });

  it("records a CheckFailure as an error observation with its kind and a sanitised message", async () => {
    const p = provider("custom/fail", ["custom/fail-a", "custom/fail-b"], async () =>
      new Map<CheckId, CheckRunResult>([
        ["custom/fail-a", { outcome: "error", kind: "scope_unreadable", message: "frame https://x.test/?k=planted could not be read" }],
        ["custom/fail-b", { outcome: "error", kind: "check_error", message: "" }],
      ]),
    );
    const [a, b] = await onPage((t) => runProvider(t, p, { timeoutMs: 5_000, sanitiser }));
    expect(a).toMatchObject({
      outcome: "error",
      evidence: [],
      fingerprint: "custom/fail-a:error",
      error: { kind: "scope_unreadable", message: "the evaluation in the page failed" },
    });
    expect(b?.error).toEqual({ kind: "check_error", message: "the evaluation in the page failed" });
  });

  it("keeps a declared check message predeclared on the definition, sanitised", async () => {
    const p: CheckProvider = {
      name: "custom/declared",
      checks: [{ id: "custom/declared-a", version: "1.0.0", defaultOptions: {}, declared: { errors: ["rule not reported: custom/declared-a"] } }],
      run: async () =>
        new Map<CheckId, CheckRunResult>([
          ["custom/declared-a", { outcome: "error", kind: "check_error", message: "rule not reported: custom/declared-a", declared: true }],
        ]),
    };
    validateProviders([p]);
    const [a] = await onPage((t) => runProvider(t, p, { timeoutMs: 5_000, sanitiser }));
    expect(a?.error).toEqual({ kind: "check_error", message: "rule not reported: custom/declared-a" });
  });

  // Q80, finding 4b: the `declared` flag alone never makes a runtime message safe.
  it("replaces a declared-flagged message that is not byte-identical to a predeclared constant with the fixed message", async () => {
    const CONSTANT = "reading the top-level document failed";
    const PAGE_TEXT_MARKER = "qx80-declared-marker";
    const ids = ["custom/adv-page", "custom/adv-suffix", "custom/adv-late", "custom/adv-none", "custom/adv-ok"];
    const p: CheckProvider = {
      name: "custom/adversarial",
      checks: ids.map((id) => ({ id, version: "1.0.0", defaultOptions: {}, declared: { errors: id === "custom/adv-none" ? [] : [CONSTANT] } })),
      async run(ctx) {
        // A page-derived string, flagged declared.
        const fromPage = await ctx.page.evaluate<string>(`(() => { document.title = ${JSON.stringify(PAGE_TEXT_MARKER)} + " " + location.href + "?token=planted"; return document.title; })()`);
        // Text added to the definition after validation is never read.
        (p.checks[2]!.declared!.errors as string[]).push(fromPage);
        return new Map<CheckId, CheckRunResult>([
          ["custom/adv-page", { outcome: "error", kind: "check_error", message: fromPage, declared: true }],
          ["custom/adv-suffix", { outcome: "error", kind: "scope_unreadable", message: `${CONSTANT} ${fromPage}`, declared: true }],
          ["custom/adv-late", { outcome: "error", kind: "check_error", message: fromPage, declared: true }],
          ["custom/adv-none", { outcome: "error", kind: "check_error", message: CONSTANT, declared: true }],
          ["custom/adv-ok", { outcome: "error", kind: "check_error", message: CONSTANT, declared: true }],
        ]);
      },
    };
    validateProviders([p]);
    const obs = await onPage((t) => runProvider(t, p, { timeoutMs: 5_000, sanitiser }));
    expect(obs.map((o) => [o.checkId, o.error])).toEqual([
      ["custom/adv-page", { kind: "check_error", message: "the evaluation in the page failed" }],
      ["custom/adv-suffix", { kind: "scope_unreadable", message: "the evaluation in the page failed" }],
      ["custom/adv-late", { kind: "check_error", message: "the evaluation in the page failed" }],
      ["custom/adv-none", { kind: "check_error", message: "the evaluation in the page failed" }],
      ["custom/adv-ok", { kind: "check_error", message: CONSTANT }],
    ]);
    const text = JSON.stringify(obs);
    for (const planted of [PAGE_TEXT_MARKER, "planted"]) expect(text).not.toContain(planted);
  });

  it("every shipped check predeclares the failure messages it flags declared", () => {
    const byId = new Map(allProviders().flatMap((p) => p.checks.map((d) => [d.id, d.declared?.errors ?? []] as const)));
    for (const [id, errors] of byId) expect(errors.length, id).toBeGreaterThan(0);
    for (const rule of AXE_RULE_IDS) {
      expect(byId.get(`axe/${rule}`)).toEqual([MAIN_BLOCKED_MESSAGE, VERSION_MISMATCH_MESSAGE, ruleNotReportedMessage(rule)]);
    }
    for (const id of ["custom/8-2-id-duplicate", "custom/8-3-default-lang-present", "custom/8-4-default-lang-code-valid", "custom/8-5-page-title-present"]) {
      expect(byId.get(id)).toEqual(FAMILY_A_ERRORS);
    }
    for (const id of ["custom/10-1-presentation-elements", "custom/10-1-presentation-attributes"]) expect(byId.get(id)).toEqual(Object.values(TOP_UNREADABLE));
    for (const id of ["custom/2-1-frame-title-attribute", "custom/6-2-link-content-name", "custom/11-1-field-label-mechanism", "custom/11-8-optgroup-label-attribute"]) {
      expect(byId.get(id)).toEqual([DERIVE_FAILED]);
    }
  });

  it("gives the fixed message when a provider throws a page-derived error flagged declared", async () => {
    const MARK = "qx80-thrown-marker";
    const p: CheckProvider = {
      name: "custom/adv-throw",
      checks: [{ id: "custom/adv-throw-a", version: "1.0.0", defaultOptions: {}, declared: { errors: [MARK] } }],
      async run(ctx) {
        const fromPage = await ctx.page.evaluate<string>(`${JSON.stringify(MARK)} + " " + document.title`);
        throw Object.assign(new Error(fromPage), { declared: true, outcome: "error", kind: "check_error" });
      },
    };
    validateProviders([p]);
    const [a] = await onPage((t) => runProvider(t, p, { timeoutMs: 5_000, sanitiser }));
    expect(a?.error).toEqual({ kind: "check_error", message: "provider custom/adv-throw threw: the evaluation in the page failed" });
    expect(JSON.stringify(a)).not.toContain(MARK);
  });

  it("does not let a page-thrown message from a patched method reach error.message", async () => {
    const p = provider("custom/patched", ["custom/patched-a", "custom/patched-b"], async (ctx) => {
      await ctx.page.evaluate(() => {
        const proto = (globalThis as unknown as { Element: { prototype: { getAttribute: () => never } } }).Element.prototype;
        proto.getAttribute = () => {
          throw new Error("zzMARKER-patched https://x.test/?k=zzMARKER");
        };
      });
      let message = "";
      try {
        await ctx.page.locator("#nom").evaluate((el) => el.getAttribute("id"));
      } catch (e) {
        message = e instanceof Error ? e.message : String(e);
      }
      expect(message).toContain("zzMARKER");
      return new Map<CheckId, CheckRunResult>([
        ["custom/patched-a", { outcome: "error", kind: "check_error", message }],
        ["custom/patched-b", { outcome: "error", kind: "scope_unreadable", message: `could not read: ${message}` }],
      ]);
    });
    const obs = await onPage((t) => runProvider(t, p, { timeoutMs: 5_000, sanitiser }));
    expect(obs).toHaveLength(2);
    for (const o of obs) {
      expect(o.error?.message).toBe("the evaluation in the page failed");
      expect(JSON.stringify(o)).not.toContain("zzMARKER");
    }
  });

  it("gives check_error for each check of a provider that throws", async () => {
    const p = provider("custom/throws", ["custom/t-a", "custom/t-b"], async () => {
      throw new Error("boom at https://x.test/#secret");
    });
    const obs = await onPage((t) => runProvider(t, p, { timeoutMs: 5_000, sanitiser }));
    expect(obs).toHaveLength(2);
    for (const o of obs) {
      expect(o.outcome).toBe("error");
      expect(o.error).toEqual({ kind: "check_error", message: "provider custom/throws threw: the evaluation in the page failed" });
      expect(ObservationSchema.safeParse(o).success).toBe(true);
    }
  });

  it("aborts a provider on its timeout through ctx.signal and gives check_error", async () => {
    let aborted = false;
    const p = provider("custom/slow", ["custom/slow-a"], (ctx) => {
      ctx.signal.addEventListener("abort", () => {
        aborted = true;
      });
      return new Promise(() => undefined); // never resolves
    });
    const [o] = await onPage((t) => runProvider(t, p, { timeoutMs: 300, sanitiser }));
    expect(aborted).toBe(true);
    expect(o?.error).toEqual({ kind: "check_error", message: "provider custom/slow timed out after 300 ms" });
  });

  it("gives check_error 'no result' for a declared check the provider omits", async () => {
    const p = provider("custom/partial", ["custom/p-a", "custom/p-b"], async () =>
      new Map<CheckId, CheckRunResult>([["custom/p-a", bare("cannot_tell")]]),
    );
    const [a, b] = await onPage((t) => runProvider(t, p, { timeoutMs: 5_000, sanitiser }));
    expect(a?.outcome).toBe("cannot_tell");
    expect(b?.error).toEqual({ kind: "check_error", message: "no result" });
  });

  it("turns an invalid result into check_error with the validation message, and an unsourced one with the fixed message", async () => {
    const p = provider("custom/bad", ["custom/b-a", "custom/b-b", "custom/b-c"], async () =>
      new Map<CheckId, CheckRunResult>([
        // no_fault without scope_examined evidence
        ["custom/b-a", bare("no_fault")],
        // an evidence key the schema does not know, without sources
        ["custom/b-b", { outcome: "fault", evidence: [{ kind: "dom_node", locator: "#a", confidence: 0.9 } as never], fingerprint: "f" }],
        // an outcome that does not exist
        ["custom/b-c", { ...bare("fault"), outcome: "passed" as never }],
      ]),
    );
    const obs = await onPage((t) => runProvider(t, p, { timeoutMs: 5_000, sanitiser }));
    for (const o of obs) {
      expect(o.outcome).toBe("error");
      expect(o.error?.kind).toBe("check_error");
      expect(ObservationSchema.safeParse(o).success).toBe(true);
    }
    expect(obs[0]?.error?.message).toMatch(/^invalid observation: /);
    expect(obs[1]?.error?.message).toBe(UNSOURCED_MESSAGE);
    expect(obs[2]?.error?.message).toMatch(/^invalid observation: /);
  });

  it("refuses a result for an undeclared check id as a bug", async () => {
    const p = provider("custom/rogue", ["custom/r-a"], async () =>
      new Map<CheckId, CheckRunResult>([["custom/r-other", { outcome: "cannot_tell", evidence: [], fingerprint: "x" }]]),
    );
    await expect(onPage((t) => runProvider(t, p, { timeoutMs: 5_000, sanitiser }))).rejects.toThrow(EngineBugError);
  });

  it("runs providers one at a time in the order given", async () => {
    const log: string[] = [];
    const mk = (name: string, id: string): CheckProvider =>
      provider(name, [id], async () => {
        log.push(`start ${name}`);
        await new Promise((r) => setTimeout(r, 30));
        log.push(`end ${name}`);
        return new Map<CheckId, CheckRunResult>([[id, bare("cannot_tell")]]);
      });
    const obs = await onPage((t) =>
      runProviders(t, [mk("custom/first", "custom/o-1"), mk("axe", "axe/o-2")], { timeoutMs: 5_000, sanitiser }),
    );
    expect(log).toEqual(["start custom/first", "end custom/first", "start axe", "end axe"]);
    expect(obs.map((o) => o.checkId)).toEqual(["custom/o-1", "axe/o-2"]);
  });

  it("refuses providers that declare the same check, or a check outside the registry", () => {
    const a = provider("a", ["custom/same"], async () => new Map());
    const b = provider("b", ["custom/same"], async () => new Map());
    expect(() => validateProviders([a, b])).toThrow(EngineBugError);
    expect(() => validateProviders([a], new Set(["custom/other"]))).toThrow(/not in the check registry/);
    expect(() => validateProviders([a], new Set(["custom/same"]))).not.toThrow();
  });
});
