/**
 * Synthetic reporter child for R10/R14. Stop at the real publication boundary.
 * Signal the parent on a dedicated pipe, then block until released or killed.
 * Neither stream used by the CLI carries test coordination.
 */
import { readSync, writeSync } from "node:fs";
import { runCli } from "../../src/cli/commands.ts";
import { NODE_WRITE_FS } from "../../src/report/write.ts";

const [stage, ...argv] = process.argv.slice(2);
if (stage !== "mkdir" && stage !== "link" && stage !== "unlink") throw new Error("Expected a publication stage");

function pause(): void {
  writeSync(3, "ready");
  const release = Buffer.alloc(1);
  if (readSync(0, release) !== 1 || release[0] !== 1) throw new Error("No publication permission");
}

process.exitCode = await runCli(
  argv,
  { out: (s) => process.stdout.write(`${s}\n`), err: (s) => process.stderr.write(`${s}\n`) },
  {
    writeFs: {
      mkdir(path) {
        if (stage === "mkdir") pause();
        NODE_WRITE_FS.mkdir(path);
      },
      link(a, b) {
        if (stage === "link") pause();
        NODE_WRITE_FS.link(a, b);
      },
      unlink(path) {
        if (stage === "unlink") pause();
        NODE_WRITE_FS.unlink(path);
      },
    },
  },
);
