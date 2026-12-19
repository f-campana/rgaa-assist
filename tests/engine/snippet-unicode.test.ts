import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, it } from "vitest";
import { runCli } from "../../src/cli/commands.ts";
import { serveFixture } from "../../src/engine/testing/index.ts";
import type { RunFile } from "../../src/schema/index.ts";

it("publishes an audit whose duplicate-id evidence crosses the snippet cap at a surrogate pair", async () => {
  // Both start tags are reported. The first emoji straddles the cut, the second just fits.
  const start = '<div id="twice" data-text="';
  const crossing = start.padEnd(999, "p ");
  const fitting = start.padEnd(998, "q ");
  const server = await serveFixture({
    "index.html": `<!doctype html><html lang="fr"><title>Test</title>
      ${crossing}😀"></div>${fitting}😀"></div></html>`,
  });
  try {
    const dir = mkdtempSync(join(tmpdir(), "rgaa-unicode-"));
    try {
      const samplePath = join(dir, "sample.json");
      writeFileSync(samplePath, JSON.stringify({
        project: { name: "Unicode", ruleset: "rgaa-4.1.2" },
        pages: [{ id: "home", url: server.url("index.html"), kinds: ["home"] }],
      }));
      const out = join(dir, "out");
      const errors: string[] = [];
      const code = await runCli(["audit", samplePath, "--out", out], {
        out: () => {}, err: line => errors.push(line),
      });
      const run = JSON.parse(readFileSync(join(out, "run.json"), "utf8")) as RunFile;
      expect(code, errors.join("\n")).toBe(0);
      const duplicate = run.observations.find(o => o.checkId === "custom/8-2-id-duplicate");
      expect(duplicate?.evidence.map(e => e.snippet)).toEqual([
        crossing + "…[truncated]", fitting + "😀…[truncated]",
      ]);
      expect(readFileSync(join(out, "grid.csv"), "utf8")).toContain("Critères");
      const html = readFileSync(join(out, "report.html"), "utf8");
      expect(html).toContain(crossing.slice(start.length) + "…[truncated]");
      expect(html).toContain(fitting.slice(start.length) + "😀…[truncated]");
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  } finally {
    await server.close();
  }
}, 120_000);
