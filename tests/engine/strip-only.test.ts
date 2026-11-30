import { spawnSync } from "node:child_process";
import { join } from "node:path";
import { expect, it } from "vitest";

const ROOT = join(import.meta.dirname, "..", "..");

// Vitest transpiles, so it cannot see syntax Node's strip-only mode rejects.
// Load the real entry points under plain Node (both mains are import-guarded).
it("entry points load under Node strip-only type stripping", () => {
  const code = `await import(${JSON.stringify(join(ROOT, "src/cli/main.ts"))}); await import(${JSON.stringify(join(ROOT, "src/evaluation/main.ts"))});`;
  const r = spawnSync(process.execPath, ["--input-type=module", "-e", code], { encoding: "utf8", cwd: ROOT });
  expect(r.stderr).not.toContain("ERR_UNSUPPORTED_TYPESCRIPT_SYNTAX");
  expect(r.status).toBe(0);
}, 60_000);
