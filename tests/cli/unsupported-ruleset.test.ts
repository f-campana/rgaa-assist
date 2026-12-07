/**
 * Q80 / build review finding 4a: an unsupported `project.ruleset` is refused
 * with a fixed message; the supplied value never reaches the CLI's output.
 * The real CLI is spawned (Node strip-only mode) on a synthetic sample file.
 */
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = join(import.meta.dirname, "..", "..");
const MAIN = join(ROOT, "src", "cli", "main.ts");

function runCheckSample(ruleset: string): { status: number | null; stdout: string; stderr: string } {
  const dir = mkdtempSync(join(tmpdir(), "rgaa-q80-ruleset-"));
  const p = join(dir, "sample.json");
  writeFileSync(p, JSON.stringify({ project: { name: "Fixture", ruleset }, pages: [{ id: "home", url: "http://127.0.0.1:9/", kinds: ["home"] }] }));
  try {
    const r = spawnSync(process.execPath, [MAIN, "check-sample", p], { encoding: "utf8", cwd: ROOT });
    return { status: r.status, stdout: r.stdout, stderr: r.stderr };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

describe("an unsupported ruleset gets a fixed message (Q80, finding 4a)", () => {
  it.each([
    ["an ordinary value", "qx-ruleset-private"],
    ["a token-shaped value", "eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJxeDgwIn0.c3ludGhldGljLXNpZ25hdHVyZS1xeDgw"],
  ])("%s is not echoed on stdout or stderr", (_label, value) => {
    const r = runCheckSample(value);
    expect(r.status).toBe(2);
    expect(r.stdout).not.toContain(value);
    expect(r.stderr).not.toContain(value);
    expect(`${r.stdout}\n${r.stderr}`).toContain("sample: project.ruleset: not supported; supported: rgaa-4.1.2");
  });
});
