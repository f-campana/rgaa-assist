/**
 * Engine cases of spec 10.2, derivation group, through the real engine.
 *
 * The rules themselves are held by tests/contract/derive.test.ts, on built
 * observations (see the pointers in each case). What this file adds is the
 * seam: observations and the target record come out of `examineFixture` (the
 * engine's own code path, stub providers on a served page), and go into
 * `deriveFindings` with an in-memory entry. Nothing is enabled on disk and
 * the coverage map is never read.
 *
 * Here `not_tested` is often the expected result, so returning it is the case passing.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Browser } from "playwright";
import type { CheckContext, CheckProvider, CheckRunResult } from "../../../src/checks/types.ts";
import { scopeItem, sourced, textItem } from "../../../src/checks/custom/sourced.ts";
import { launchBrowser } from "../../../src/engine/browser.ts";
import { examineFixture } from "../../../src/engine/testing/index.ts";
import { deriveFindings } from "../../../src/rulesets/shared/index.ts";
import type { CheckId, Finding, Observation } from "../../../src/schema/index.ts";
import { FindingSchema } from "../../../src/schema/index.ts";
import { RULESET, entry } from "../../contract/helpers.ts";
import type { EntrySpec } from "../../contract/helpers.ts";

let browser: Browser;
beforeAll(async () => {
  browser = await launchBrowser();
});
afterAll(async () => {
  await browser.close();
});

const PAGE = { "index.html": "<!doctype html><html lang=fr><title>Page</title><p>synthetic</p>" };
const SCOPE = "1 element examined";
const FOUND = "a fault was found";
const NO_FAULT = sourced("no_fault", [scopeItem(SCOPE)]);
const FAULT = sourced("fault", [textItem(FOUND)]);

type Run = (ctx: CheckContext) => Promise<ReadonlyMap<CheckId, CheckRunResult>>;
function provider(name: string, ids: string[], run: Run): CheckProvider {
  return { name, checks: ids.map((id) => ({ id, version: "1.0.0", defaultOptions: {}, declared: { templates: [SCOPE, FOUND] } })), run };
}
/** A provider whose checks answer as given; `"throw"` makes the whole provider crash. */
function answering(name: string, answers: Record<string, CheckRunResult | "throw">): CheckProvider {
  return provider(name, Object.keys(answers), async () => {
    if (Object.values(answers).includes("throw")) throw new Error("boom");
    return new Map(Object.entries(answers) as [CheckId, CheckRunResult][]);
  });
}

async function derive(spec: EntrySpec, providers: CheckProvider[], drop: string[] = []): Promise<Finding> {
  const { execution, observations } = await examineFixture(providers, PAGE, { browser });
  const kept: Observation[] = observations.filter((o) => !drop.includes(o.checkId));
  const e = entry(spec);
  const r = deriveFindings({ ruleset: RULESET, target: execution, observations: kept, entries: [{ entry: e, level: e.enabled }] });
  if (!r.ok) throw new Error(`rejected: ${JSON.stringify(r.rejections)}`);
  expect(r.findings).toHaveLength(1);
  return FindingSchema.parse(r.findings[0]);
}

const RES2: EntrySpec = {
  links: [
    { check: "custom/res-a", kind: "resolving" },
    { check: "custom/res-b", kind: "resolving" },
  ],
};

describe("engine cases 10.2: derivation, through the engine", () => {
  // Held on built observations: tests/contract/derive.test.ts, "missing_observation: a linked check has no observation".
  it("a missing observation: not_tested, missing_observation, the check named in notRun", async () => {
    const p = answering("custom/p", { "custom/res-a": NO_FAULT, "custom/res-b": NO_FAULT });
    const f = await derive(RES2, [p], ["custom/res-b"]);
    expect(f).toMatchObject({ status: "not_tested", reason: "missing_observation", complete: false, notRun: ["custom/res-b"] });
  });

  // Held on built observations: tests/contract/derive.test.ts, "scope_unreadable: a linked check could not read part of the scope".
  it("an unreadable frame: a check reporting scope_unreadable gives not_tested, scope_unreadable", async () => {
    const unreadable: CheckRunResult = { outcome: "error", kind: "scope_unreadable", message: "frame could not be read" };
    const p = answering("custom/p", { "custom/res-a": NO_FAULT, "custom/res-b": unreadable });
    const f = await derive(RES2, [p]);
    expect(f).toMatchObject({ status: "not_tested", reason: "scope_unreadable", complete: false, notRun: ["custom/res-b"] });
  });

  // Held on built observations: tests/contract/derive.test.ts, "A failure fault. A resolving check reports no_fault ...".
  it("two checks that disagree: needs_review, checks_disagree", async () => {
    const spec: EntrySpec = {
      links: [
        { check: "custom/fail", kind: "failure_partial" },
        { check: "custom/res-a", kind: "resolving" },
      ],
    };
    const p = answering("custom/p", { "custom/fail": FAULT, "custom/res-a": NO_FAULT });
    const f = await derive(spec, [p]);
    expect(f).toMatchObject({ status: "needs_review", reason: "checks_disagree", complete: true });
  });

  it("a disagreement together with a crashed check: not_tested, and the dispute stays recorded", async () => {
    const spec: EntrySpec = {
      links: [
        { check: "custom/fail", kind: "failure_partial" },
        { check: "custom/res-a", kind: "resolving" },
        { check: "custom/res-b", kind: "resolving" },
      ],
    };
    const ok = answering("custom/p", { "custom/fail": FAULT, "custom/res-a": NO_FAULT });
    const crashing = answering("custom/q", { "custom/res-b": "throw" });
    const f = await derive(spec, [ok, crashing]);
    expect(f).toMatchObject({ status: "not_tested", reason: "check_error", complete: false, notRun: ["custom/res-b"] });
    expect(f.requirementFacts).toEqual({ r1: ["error", "dispute"] });
  });

  // Held on built targets: tests/contract/derive.test.ts, "prerequisite_unmet: a prerequisite in needs is not met on this target".
  it("an unmet prerequisite: an entry needing state on the initial target gives needs_review, prerequisite_unmet", async () => {
    const p = answering("custom/p", { "custom/res-a": NO_FAULT });
    const f = await derive({ needs: ["state"], links: [{ check: "custom/res-a", kind: "resolving" }] }, [p]);
    expect(f).toMatchObject({ status: "needs_review", reason: "prerequisite_unmet" });
  });
});
