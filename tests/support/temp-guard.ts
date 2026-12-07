/**
 * Vitest globalSetup: tests must leave nothing behind in the system temp folder (Q89).
 *
 * At setup it records the entries of `os.tmpdir()` whose names start with `rgaa-` or `qx`. At teardown it
 * lists the entries with those prefixes that were not there at the start. If there are any, the run fails:
 * the teardown throws, and `process.exitCode` is set to 1 as well so the exit status is non-zero whatever
 * the runner does with a teardown error. The leaked entries are named and are NOT removed here: a leak
 * is a bug in the test that made it.
 *
 * Run the two suites (`pnpm test` and `pnpm test:privacy`) one at a time. If they ever run at the same
 * time, each would see the other's temporary folders as leaks.
 */
import { readdirSync } from "node:fs";
import { tmpdir } from "node:os";

const PREFIXES = ["rgaa-", "qx"];

function watched(): Set<string> {
  return new Set(readdirSync(tmpdir()).filter((n) => PREFIXES.some((p) => n.startsWith(p))));
}

let before: Set<string> | undefined;

export function setup(): void {
  before = watched();
}

export function teardown(): void {
  if (before === undefined) return;
  const leaked = [...watched()].filter((n) => !before?.has(n)).sort();
  if (leaked.length === 0) return;
  process.exitCode = 1;
  throw new Error(`temp guard: ${leaked.length} temporary entr${leaked.length === 1 ? "y was" : "ies were"} left in ${tmpdir()}:\n${leaked.map((n) => `  ${n}`).join("\n")}`);
}
