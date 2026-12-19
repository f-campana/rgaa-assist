/** qx064: the baseline path failure and M3 C4 are distinct CLI outcomes. */
import { spawnSync } from "node:child_process";
import { mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const root = join(import.meta.dirname, "..", "..");
const main = join(root, "src/cli/main.ts");
const preload = join(import.meta.dirname, "fixtures/qx064-launch.mjs");

describe("qx064: real CLI child diagnostics", () => {
  it.each([
    ["blocked folder", 4, "The audit output folder could not be prepared.\n"],
    ["internal error", 70, "rgaa-assist: internal error (Error): the tool stopped unexpectedly [E-CLI-01]\n"],
  ] as const)("%s exits %i with only the fixed diagnostic", (scenario, code, diagnostic) => {
    const dir = mkdtempSync(join(tmpdir(), "rgaa-qx064-"));
    try {
      const sample = join(dir, "sample.json");
      writeFileSync(sample, JSON.stringify({
        project: { name: "Fixture", ruleset: "rgaa-4.1.2" },
        pages: [{ id: "home", url: "http://127.0.0.1:9/", kinds: ["home"] }],
      }));
      const blocked = scenario === "blocked folder";
      const blocker = join(dir, "qx064-failpath");
      if (blocked) writeFileSync(blocker, "not a directory");
      const out = join(blocked ? blocker : dir, "out");
      const args = [...(blocked ? [] : ["--import", preload]), main, "audit", sample, "--out", out];
      const child = spawnSync(process.execPath, args, {
        cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "pipe", "pipe"], timeout: 30_000,
      });
      expect(child.status).toBe(code);
      expect(child.output[3]).toBe(blocked ? "" : "marked stack reached");
      expect(child.stdout).toBe("");
      expect(child.stderr).toBe(diagnostic);
      if (!blocked) expect(readdirSync(out)).toEqual([]);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
