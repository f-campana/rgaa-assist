import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { reportRun, toBytes } from "../../tests/fixtures/report-run.ts";
import { OFFICIAL_DIR } from "../rulesets/rgaa-4.1.2/official-data.ts";
import { checkRunBytes, readRunInput, type ConsistencyCheck } from "./input.ts";
import { REFUSAL_MESSAGES, type RefusalCode } from "./refusal.ts";

const MARKER = "QXMARKER7731";
const missingCatalogue = { path: join(OFFICIAL_DIR, "absent-criteres.json") };

function expectRefusal(run: unknown, code: RefusalCode, absent: string[] = []): void {
  const r = checkRunBytes(typeof run === "string" ? new TextEncoder().encode(run) : toBytes(run));
  expect(r).toEqual({ ok: false, code, message: REFUSAL_MESSAGES[code], exitCode: 2 });
  for (const text of absent) expect(r.ok ? "" : r.message).not.toContain(text);
}

describe("reporter input: the fixture", () => {
  it("accepts the valid run fixture and returns the parsed run and catalogue", () => {
    const r = checkRunBytes(toBytes(reportRun()));
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.run.statements.covered.ruleset).toEqual({ id: "rgaa-4.1.2", version: "4.1.2" });
      expect(r.catalogue.criteria).toHaveLength(106);
    }
  });
});

describe("reporter input: saved URLs", () => {
  it("preserves validated URL whitespace alongside schema defaults", () => {
    const run = reportRun();
    const url = "  https://example.invalid/a\nb  ";
    run.sample = {
      project: { name: "Synthetic", ruleset: "rgaa-4.1.2" },
      pages: [{ id: "home", kinds: ["home"], url }],
    };
    const result = checkRunBytes(toBytes(run));
    expect(result.ok && result.run.sample).toMatchObject({
      project: { reportLanguage: "en", regime: "to_confirm" },
      pages: [{ url, authenticated: false, states: [] }],
      documents: [], model: { enabled: false, allowAuthenticated: false },
    });
  });

  it("still rejects a non-HTTP navigation URL containing whitespace", () => {
    const run = reportRun();
    run.sample.pages[0].states = [{
      id: "next", steps: [{ navigate: " java\nscript:" + MARKER }], expect: { visible: "main" },
    }];
    expectRefusal(run, "run_schema_invalid", [MARKER]);
  });
});

describe("reporter input: R17, invalid run files", () => {
  it("refuses text that is not JSON", () => expectRefusal(`{"schemaVersion": 1, ${MARKER}`, "run_not_json", [MARKER]));

  it("refuses bytes that are not UTF-8", () => {
    const r = checkRunBytes(new Uint8Array([0x7b, 0xff, 0x7d]));
    expect(r.ok ? undefined : r.code).toBe("run_not_json");
  });

  it("refuses a missing required field", () => {
    const run = reportRun();
    delete run.statements;
    expectRefusal(run, "run_schema_invalid");
  });

  it("refuses a wrong type", () => {
    const run = reportRun();
    run.statements.covered.testsDecided = "0";
    expectRefusal(run, "run_schema_invalid");
  });

  it("refuses a javascript: sample URL", () => {
    const run = reportRun();
    run.sample.pages[0].url = `javascript:alert('${MARKER}')`;
    expectRefusal(run, "run_schema_invalid", [MARKER, "javascript:"]);
  });

  it("refuses an id breaking its pattern", () => {
    const run = reportRun();
    run.findings[0].test = `1.1.${MARKER}`;
    expectRefusal(run, "run_schema_invalid", [MARKER]);
  });

  it("validates the run before reading the catalogue (step 1 before step 2)", () => {
    const run = reportRun();
    delete run.manifest;
    const r = checkRunBytes(toBytes(run), { catalogue: missingCatalogue });
    expect(r.ok ? undefined : r.code).toBe("run_schema_invalid");
    expect(checkRunBytes(toBytes(reportRun()), { catalogue: missingCatalogue }).ok).toBe(false);
  });

  it("refuses a run file it cannot read, without naming the path", () => {
    const path = join(OFFICIAL_DIR, `${MARKER}-run.json`);
    const r = readRunInput(path);
    expect(r).toEqual({ ok: false, code: "run_unreadable", message: REFUSAL_MESSAGES.run_unreadable, exitCode: 2 });
    expect(r.ok ? "" : r.message).not.toContain(MARKER);
  });
});

describe("reporter input: Unicode in parsed JSON", () => {
  const refusal = {
    ok: false,
    code: "run_unicode_invalid",
    message: "The run file contains invalid Unicode. Nothing was written.",
    exitCode: 2,
  };

  it.each([
    ["lone high surrogate", "x\ud800y"],
    ["lone low surrogate", "\udfff"],
    ["reversed pair", "\udc00\ud800"],
    ["lone high surrogate before a pair", "\ud800\ud800\udc00"],
  ])("refuses a %s in escaped page text", (_name, text) => {
    const run = reportRun();
    run.statements.covered.pagesExamined = [MARKER + text];
    const result = checkRunBytes(toBytes(run));
    expect(!result.ok && result).toEqual(refusal);
  });

  it("checks keys in nested options even though the grid never displays them", () => {
    const run = reportRun();
    run.observations[0].options = { nested: [{ [MARKER + "\udfff"]: true }] };
    const result = checkRunBytes(toBytes(run));
    expect(!result.ok && result).toEqual(refusal);
  });

  it("checks Unicode before the schema and catalogue", () => {
    const run = reportRun();
    run[MARKER + "\ud800"] = null;
    expect(checkRunBytes(toBytes(run), { catalogue: missingCatalogue })).toEqual(refusal);
  });

  it("walks deeply nested option values without relying on the call stack", () => {
    const run = reportRun();
    run.observations[0].options = { nested: MARKER };
    const deep = (leaf: string) => {
      const nested = "[".repeat(20_000) + JSON.stringify(leaf) + "]".repeat(20_000);
      return new TextEncoder().encode(JSON.stringify(run).replace(JSON.stringify(MARKER), nested));
    };
    expect(checkRunBytes(deep("ok")).ok).toBe(true);
    const result = checkRunBytes(deep("\ud800"));
    expect(!result.ok && result).toEqual(refusal);
  });

  it("preserves escaped pairs, literal replacement characters and literal escape text in keys and values", () => {
    const run = reportRun();
    const text = "😀\ufffd\\ud800";
    run.statements.covered.pagesExamined = [text];
    run.observations[0].options = { [text]: text };
    const json = JSON.stringify(run).replaceAll("😀", "\\ud83d\\ude00");
    const r = checkRunBytes(new TextEncoder().encode(json));
    expect(r.ok && r.run.statements.covered.pagesExamined).toEqual([text]);
    expect(r.ok && r.run.observations[0]!.options).toEqual({ [text]: text });
  });
});

describe("reporter input: R18, ruleset mismatch", () => {
  const bad = `rgaa-4.1.2-${MARKER}`;
  const cases: [string, (run: Record<string, any>) => void][] = [
    ["statements ruleset id", (r) => (r.statements.covered.ruleset.id = bad)],
    ["statements ruleset version", (r) => (r.statements.covered.ruleset.version = `4.1.2-${MARKER}`)],
    [
      "the id of one manifest.rulesets[] entry",
      (r) => r.manifest.rulesets.push({ ...r.manifest.rulesets[0], id: bad }),
    ],
    [
      "the version of one manifest.rulesets[] entry",
      (r) => r.manifest.rulesets.push({ ...r.manifest.rulesets[0], version: `4.1.2-${MARKER}` }),
    ],
    ["manifest sourceCommit", (r) => (r.manifest.rulesets[0].sourceCommit = `ca4019f-${MARKER}`)],
    ["manifest sourceCommit abbreviated", (r) => (r.manifest.rulesets[0].sourceCommit = "ca4019f")],
    ["reduced[].ruleset", (r) => (r.reduced[0].ruleset = bad)],
    ["findings[].ruleset", (r) => (r.findings[0].ruleset = bad)],
  ];
  for (const [name, mutate] of cases) {
    it(`refuses a mismatch in ${name}, quoting none of it`, () => {
      const run = reportRun();
      mutate(run);
      expectRefusal(run, "ruleset_mismatch", [MARKER, "ca4019f"]);
    });
  }
});

describe("reporter input: R5, file references (Q70, D1 a)", () => {
  for (const file of ["../outside", "/abs", "evidence/link", `http://example.com/${MARKER}`]) {
    it(`refuses evidence[].file set to ${file}`, () => {
      const run = reportRun();
      run.observations[0].evidence[0].file = file;
      expectRefusal(run, "file_reference", [file, MARKER]);
    });
  }

  it("refuses a non-empty evidenceFiles", () => {
    const run = reportRun();
    run.evidenceFiles = [{ path: `evidence/${MARKER}.png`, sha256: "a".repeat(64) }];
    expectRefusal(run, "file_reference", [MARKER]);
  });
});

describe("reporter input: the seam for C1 to C8", () => {
  it("runs the consistency check only on a version-matched run without file references, and returns its refusal", () => {
    const calls: unknown[] = [];
    const consistency: ConsistencyCheck = (run) => {
      calls.push(run);
      return { ok: false, code: "run_schema_invalid", message: "stub", exitCode: 2 };
    };
    const mismatched = reportRun();
    mismatched.findings[0].ruleset = "other";
    expect(checkRunBytes(toBytes(mismatched), { consistency }).ok).toBe(false);
    const withFile = reportRun();
    withFile.evidenceFiles = [{ path: "x", sha256: "a".repeat(64) }];
    expect(checkRunBytes(toBytes(withFile), { consistency }).ok).toBe(false);
    expect(calls).toHaveLength(0);
    const r = checkRunBytes(toBytes(reportRun()), { consistency });
    expect(calls).toHaveLength(1);
    expect(r.ok ? undefined : r.message).toBe("stub");
  });

  it("reads nothing but the run file and criteres.json (source check)", () => {
    const src = readFileSync(join(import.meta.dirname, "catalogue.ts"), "utf8")
      .replace(/\/\*[\s\S]*?\*\//g, "")
      .replace(/\/\/.*$/gm, "");
    expect(src).toContain('"criteres.json"');
    expect(src).not.toMatch(/glossaire|methodologies|loadOfficialData\(|official-data/);
  });
});
