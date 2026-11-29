import { describe, expect, it } from "vitest";
import type { AxeResults, NodeResult, Result } from "axe-core";
import { axeChecks } from "../../../src/checks/axe/index.ts";
import { CHECK_ENUM, declaredFor, fingerprintLabel, ruleCheckIds, violationTemplate } from "../../../src/checks/axe/declared.ts";
import { checkIdsOf, mapRule, testedFrameCount, untestedFramesOf } from "../../../src/checks/axe/map.ts";
import type { CheckResult, CheckRunResult, SourcedEvidence } from "../../../src/checks/types.ts";

type Check = NodeResult["any"][number];
const check = (id: string): Check => ({ id, data: null, relatedNodes: [], impact: "serious", message: "zzmessage from the page" });
const node = (html: string, target: NodeResult["target"] = ["img"], none: Check[] = []): NodeResult => ({ html, target, any: [], all: [], none });
const result = (id: string, nodes: NodeResult[]): Result => ({ id, description: "", help: "", helpUrl: "", tags: [], nodes });
const results = (p: Partial<Pick<AxeResults, "violations" | "incomplete" | "passes" | "inapplicable">>): AxeResults =>
  ({ violations: [], incomplete: [], passes: [], inapplicable: [], ...p }) as unknown as AxeResults;
const OPTS = { passLocatorCap: 3 };

function sourced(r: CheckRunResult): CheckResult & { sourced: { evidence: readonly SourcedEvidence[] } } {
  if (r.outcome === "error") throw new Error(r.message);
  expect(r.evidence).toEqual([]);
  expect(r.fingerprint).toBe("");
  expect(r.sourced?.evidence).toBeDefined();
  return r as CheckResult & { sourced: { evidence: readonly SourcedEvidence[] } };
}
const targets = (items: readonly SourcedEvidence[]): unknown[] =>
  items.map((e) => (e.locator !== undefined && "node" in e.locator.source && "axeTarget" in e.locator.source.node ? e.locator.source.node.axeTarget : null));

describe("declared text", () => {
  it("every check declares the templates, labels and check ids it may use; none reads as page text", () => {
    for (const def of axeChecks) {
      const d = def.declared;
      expect(d?.templates?.length).toBeGreaterThan(0);
      expect(d?.fingerprintLabels).toContain("checks:");
      const rule = def.id.slice("axe/".length);
      expect(d?.enumerations?.[CHECK_ENUM]).toEqual([...ruleCheckIds(rule)]);
      expect(d?.fingerprintLabels).toHaveLength(2 ** ruleCheckIds(rule).length);
    }
    expect(ruleCheckIds("image-alt").length).toBeGreaterThan(0);
    expect(violationTemplate("image-alt", 0)).toBe("Failed axe-core rule image-alt (Images must have alternative text).");
  });
});

describe("mapRule", () => {
  it("says check_error 'rule not reported' when no list holds the rule, as declared text", () => {
    const r = mapRule("image-alt", results({ passes: [result("list", [node("<ul>")])] }), [], 0, OPTS);
    expect(r).toMatchObject({ outcome: "error", kind: "check_error", declared: true });
    expect(r.outcome === "error" && r.message).toContain("rule not reported");
  });

  it("a violation wins over passes, keeps incomplete nodes as extra evidence, and writes nothing of axe's html or messages", () => {
    const id = ruleCheckIds("image-alt")[0]!;
    const r = sourced(
      mapRule(
        "image-alt",
        results({
          violations: [result("image-alt", [node("<img zzhtml>", ["img"], [check(id), check("zz-undeclared")])])],
          incomplete: [result("image-alt", [node("<img src=x>", ["#x"])])],
          passes: [result("image-alt", [node("<img alt=a>", ["#p"])])],
        }),
        [],
        0,
        OPTS,
      ),
    );
    expect(r.outcome).toBe("fault");
    expect(targets(r.sourced.evidence)).toEqual([["img"], ["#x"]]);
    const first = r.sourced.evidence[0]!;
    expect(first.snippet).toMatchObject({ kind: "snippet", shape: "outer", source: { node: { axeTarget: ["img"] } } });
    expect(first.note?.template).toBe(violationTemplate("image-alt", 1));
    expect(first.note?.slots).toEqual([{ enumeration: CHECK_ENUM, value: id }]);
    expect(r.sourced.fingerprint).toEqual({ label: fingerprintLabel([id]), parts: [first.snippet] });
    expect(declaredFor("image-alt").fingerprintLabels).toContain(r.sourced.fingerprint?.label);
    expect(JSON.stringify(r)).not.toMatch(/zz/);
  });

  it("an incomplete node with no violation is cannot_tell, with the default fingerprint", () => {
    const r = sourced(mapRule("image-alt", results({ incomplete: [result("image-alt", [node("<img>")])], passes: [result("image-alt", [node("<img alt=a>")])] }), [], 0, OPTS));
    expect(r.outcome).toBe("cannot_tell");
    expect(r.sourced.fingerprint).toBeUndefined();
  });

  it("no_fault lists capped pass locators, each its own derivation, and counts as note slots", () => {
    const passes = ["#a", "#b", "#c", "#d"].map((t) => node("<img alt=a>", [t]));
    const r = sourced(mapRule("image-alt", results({ passes: [result("image-alt", passes)] }), [], 0, OPTS));
    expect(r.outcome).toBe("no_fault");
    const scope = r.sourced.evidence[0]!;
    expect(scope.kind).toBe("scope_examined");
    expect(scope.locatorList?.map((d) => d.kind)).toEqual(["locator", "locator", "locator"]);
    expect(scope.note?.slots).toEqual([4, 3, 3]);
  });

  it("a gap turns no_fault and inapplicable into cannot_tell, never a fault", () => {
    const gap = [{ kind: "untested" as const, target: ["iframe"] }];
    const pass = sourced(mapRule("image-alt", results({ passes: [result("image-alt", [node("<img alt=a>")])] }), gap, 0, OPTS));
    const none = sourced(mapRule("image-alt", results({ inapplicable: [result("image-alt", [])] }), gap, 0, OPTS));
    const bad = sourced(mapRule("image-alt", results({ violations: [result("image-alt", [node("<img>")])] }), gap, 0, OPTS));
    expect(pass.outcome).toBe("cannot_tell");
    expect(none.outcome).toBe("cannot_tell");
    expect(bad.outcome).toBe("fault");
    for (const r of [pass, none, bad]) {
      const g = r.sourced.evidence.find((e) => e.note?.template.startsWith("Frame not analysed"));
      expect(g?.locator).toMatchObject({ kind: "locator", source: { node: { axeTarget: ["iframe"] } } });
    }
  });

  it("drops undeclared check ids from a node, so the engine never refuses the note", () => {
    const n = node("<img>", ["img"], [check("zz-1"), check(ruleCheckIds("image-alt")[0]!)]);
    expect(checkIdsOf("image-alt", n)).toEqual([ruleCheckIds("image-alt")[0]]);
  });
});

describe("frame-tested as scope probe", () => {
  it("undecided frame nodes are gaps, decided ones count as tested", () => {
    const r = results({
      incomplete: [result("frame-tested", [node("<iframe id=a>", ["#a"])])],
      passes: [result("frame-tested", [node("<iframe id=b>", ["#b"]), node("<iframe id=c>", ["#c"])])],
    });
    expect(untestedFramesOf(r)).toEqual([{ kind: "untested", target: ["#a"] }]);
    expect(testedFrameCount(r)).toBe(2);
  });
});
