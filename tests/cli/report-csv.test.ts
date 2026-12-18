/**
 * `rgaa-assist report <run.json> --format csv [--lang en|fr]` (P6 and P7, CSV
 * parts; privacy design 3.3, 3.4 and 5.4 rows R5 (output state), R9, R10,
 * R13, R14 (CSV) and R15).
 *
 * Most cases call `runCli` in-process with injected file operations (the
 * `writeFs` seam); R13 and the two-reporter race of R14 spawn the real CLI.
 * Each case works in its own `rgaa-` temp folder and removes it. The run file
 * is a reducer-built fixture that passes `checkRun`; the expected `grid.csv`
 * is `renderGridCsv` of that run, as UTF-8.
 */
import { spawn, spawnSync } from "node:child_process";
import * as fs from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { runCli, type CliDeps } from "../../src/cli/commands.ts";
import { renderGridCsv } from "../../src/report/grid-csv.ts";
import { checkRun } from "../../src/report/input.ts";
import type { Lang } from "../../src/report/text.ts";
import type { WriteFs } from "../../src/report/write.ts";
import { ONE, build } from "../fixtures/grid-run.ts";
import { toBytes } from "../fixtures/report-run.ts";

const ROOT = join(import.meta.dirname, "..", "..");
const MAIN = join(ROOT, "src", "cli", "main.ts");

/** The partial-file name of 3.4 item 2, stated here from the design. */
const PARTIAL = /^\.rgaa-assist-grid\.csv-[0-9]+-[0-9a-f]{32}\.partial$/;
/** The fixed name pattern messages show. */
const PATTERN = ".rgaa-assist-grid.csv-<pid>-<random>.partial";
const BOM = [0xef, 0xbb, 0xbf];

const dirs: string[] = [];
afterEach(() => {
  for (const d of dirs.splice(0)) fs.rmSync(d, { recursive: true, force: true });
});

function tempDir(label: string): string {
  const d = fs.mkdtempSync(join(tmpdir(), `rgaa-p6-${label}-`));
  dirs.push(d);
  return d;
}

/** A run folder holding `run.json` from the ONE fixture. */
function runFolder(label: string, reportLanguage?: Lang): { dir: string; runPath: string; bytes: Uint8Array } {
  const dir = tempDir(label);
  const bytes = toBytes(build(ONE, reportLanguage));
  const runPath = join(dir, "run.json");
  fs.writeFileSync(runPath, bytes);
  return { dir, runPath, bytes };
}

function expectedGrid(bytes: Uint8Array, lang: Lang): Buffer {
  const r = checkRun(bytes);
  if (!r.ok) throw new Error(`fixture refused: ${r.code}`);
  return Buffer.from(new TextEncoder().encode(renderGridCsv(r.run, r.catalogue, lang)));
}

async function cli(argv: string[], deps: CliDeps = {}): Promise<{ code: number; out: string; err: string }> {
  const out: string[] = [];
  const err: string[] = [];
  const code = await runCli(argv, { out: (t) => out.push(t), err: (t) => err.push(t) }, deps);
  return { code, out: out.join("\n"), err: err.join("\n") };
}

const report = (runPath: string, ...more: string[]) => ["report", runPath, "--format", "csv", ...more];

/** Every entry under `root` (no follow): type, inode, and content or link target. */
function snapshot(root: string): Record<string, string> {
  const out: Record<string, string> = {};
  const walk = (rel: string) => {
    for (const name of fs.readdirSync(join(root, rel)).sort()) {
      const r = join(rel, name);
      const p = join(root, r);
      const st = fs.lstatSync(p);
      if (st.isSymbolicLink()) out[r] = `link ${st.ino} -> ${fs.readlinkSync(p)}`;
      else if (st.isDirectory()) {
        out[r] = `dir ${st.ino}`;
        walk(r);
      } else out[r] = `file ${st.ino} ${fs.readFileSync(p).toString("hex")}`;
    }
  };
  walk("");
  return out;
}

const partials = (dir: string) => fs.readdirSync(dir).filter((n) => PARTIAL.test(n));
const injected = (code: string) => Object.assign(new Error("injected"), { code });

function expectEmptyEvidence(dir: string): void {
  const st = fs.lstatSync(join(dir, "evidence"));
  expect(st.isSymbolicLink()).toBe(false);
  expect(st.isDirectory()).toBe(true);
  expect(fs.readdirSync(join(dir, "evidence"))).toEqual([]);
}

describe("report --format csv: a clean run (R9)", () => {
  it.each([
    ["no --lang, no reportLanguage: en", undefined, [], "en"],
    ["no --lang, reportLanguage fr: fr", "fr", [], "fr"],
    ["--lang en over reportLanguage fr", "fr", ["--lang", "en"], "en"],
    ["--lang fr", undefined, ["--lang", "fr"], "fr"],
  ] as const)("%s", async (_label, reportLanguage, extra, lang) => {
    const { dir, runPath, bytes } = runFolder("ok", reportLanguage);
    const r = await cli(report(runPath, ...extra));
    expect(r.code).toBe(0);
    expect(r.err).toBe("");
    const grid = fs.readFileSync(join(dir, "grid.csv"));
    expect([...grid.subarray(0, 3)]).toEqual(BOM);
    expect(grid.equals(expectedGrid(bytes, lang))).toBe(true);
    expect(fs.statSync(join(dir, "grid.csv")).nlink).toBe(1);
    expectEmptyEvidence(dir);
    expect(fs.readdirSync(dir).sort()).toEqual(["evidence", "grid.csv", "run.json"]);
  });

  it("rejects a bad --lang and a missing --format with exit 2, writing nothing", async () => {
    const { dir, runPath } = runFolder("args");
    expect((await cli(report(runPath, "--lang", "de"))).code).toBe(2);
    expect((await cli(["report", runPath])).code).toBe(2);
    expect(fs.readdirSync(dir)).toEqual(["run.json"]);
  });

  it("--format html says it arrives later, exits non-zero and writes nothing", async () => {
    const { dir, runPath } = runFolder("html");
    const r = await cli(["report", runPath, "--format", "html"]);
    expect(r.code).not.toBe(0);
    expect(r.err).toContain("arrives later");
    expect(fs.readdirSync(dir)).toEqual(["run.json"]);
  });

  it("a refused run (steps 1 and 2) writes nothing and exits 2", async () => {
    const dir = tempDir("bad");
    const runPath = join(dir, "run.json");
    fs.writeFileSync(runPath, "{");
    const r = await cli(report(runPath));
    expect(r.code).toBe(2);
    expect(fs.readdirSync(dir)).toEqual(["run.json"]);
  });
});

describe("output state is refused before anything is written (R5 output state, R14 CSV)", () => {
  function evidenceAs(kind: "symlink" | "file" | "non-empty directory", dir: string, outside: string): void {
    const p = join(dir, "evidence");
    if (kind === "symlink") fs.symlinkSync(outside, p);
    else if (kind === "file") fs.writeFileSync(p, "not a folder");
    else {
      fs.mkdirSync(p);
      fs.writeFileSync(join(p, "kept.txt"), "kept");
    }
  }

  it.each(["symlink", "file", "non-empty directory"] as const)("evidence/ as a %s: exit 2, nothing changed", async (kind) => {
    const { dir, runPath } = runFolder("r5");
    const outside = tempDir("r5-outside");
    fs.writeFileSync(join(outside, "elsewhere.txt"), "outside");
    evidenceAs(kind, dir, outside);
    const before = [snapshot(dir), snapshot(outside)];
    const r = await cli(report(runPath));
    expect(r.code).toBe(2);
    expect(r.err).toContain("not an empty folder");
    expect(r.err).toContain("Nothing was written");
    expect([snapshot(dir), snapshot(outside)]).toEqual(before);
  });

  it.each(["file", "symlink", "directory"] as const)("grid.csv existing as a %s: exit 2, entry unchanged", async (kind) => {
    const { dir, runPath } = runFolder("r14");
    const target = join(tempDir("r14-target"), "t.csv");
    fs.writeFileSync(target, "target");
    const p = join(dir, "grid.csv");
    if (kind === "file") fs.writeFileSync(p, "earlier");
    else if (kind === "symlink") fs.symlinkSync(target, p);
    else fs.mkdirSync(p);
    const before = snapshot(dir);
    const r = await cli(report(runPath));
    expect(r.code).toBe(2);
    expect(r.err).toContain("already exists");
    expect(snapshot(dir)).toEqual(before);
    expect(fs.readFileSync(target, "utf8")).toBe("target");
  });
});

/** Records the partial names created and the names unlinked, with optional injected failures. */
function seam(over: Partial<WriteFs> & { failUnlink?: boolean }) {
  const created: string[] = [];
  const unlinked: string[] = [];
  const { failUnlink, ...rest } = over;
  const writeFs: Partial<WriteFs> = {
    openExclusive: (p) => {
      created.push(p);
      return fs.openSync(p, fs.constants.O_CREAT | fs.constants.O_EXCL | fs.constants.O_WRONLY);
    },
    unlink: (p) => {
      unlinked.push(p);
      if (failUnlink) throw injected("EACCES");
      fs.unlinkSync(p);
    },
    ...rest,
  };
  return { created, unlinked, deps: { writeFs } satisfies CliDeps };
}

function placeUnrelated(dir: string): Record<string, string> {
  fs.writeFileSync(join(dir, ".rgaa-assist-x.partial"), "unrelated 1");
  fs.writeFileSync(join(dir, ".notes.partial-archive"), "unrelated 2");
  return { ".rgaa-assist-x.partial": "unrelated 1", ".notes.partial-archive": "unrelated 2" };
}

describe("failures before publishing (R10)", () => {
  const failures: [string, Partial<WriteFs>][] = [
    ["write", { write: () => { throw injected("EIO"); } }],
    ["fsync", { fsync: () => { throw injected("EIO"); } }],
    ["link (not EEXIST)", { link: () => { throw injected("EXDEV"); } }],
  ];

  for (const [at, over] of failures) {
    for (const failUnlink of [false, true]) {
      it(`at ${at}${failUnlink ? ", cleanup unlink failing too" : ""}`, async () => {
        const { dir, runPath } = runFolder("r10");
        const unrelated = placeUnrelated(dir);
        const s = seam({ ...over, failUnlink });
        const r = await cli(report(runPath), s.deps);
        expect(r.code).not.toBe(0);
        expect(r.code).not.toBe(2);
        expect(r.err).toContain("This reporter published nothing");
        expect(r.out).toBe("");
        expect(fs.existsSync(join(dir, "grid.csv"))).toBe(false);
        expect(s.created).toHaveLength(1);
        expect(s.unlinked).toEqual(s.created);
        if (failUnlink) {
          expect(partials(dir)).toEqual([s.created[0]!.slice(dir.length + 1)]);
          expect(r.err).toContain(PATTERN);
        } else {
          expect(partials(dir)).toEqual([]);
          expect(r.err).not.toContain(PATTERN);
        }
        for (const [n, c] of Object.entries(unrelated)) expect(fs.readFileSync(join(dir, n), "utf8")).toBe(c);
        expectEmptyEvidence(dir);
        expect(r.err).toContain("empty evidence folder");
      });
    }
  }

  for (const failUnlink of [false, true]) {
    it(`at link with EEXIST (another reporter first)${failUnlink ? ", cleanup unlink failing too" : ""}`, async () => {
      const { dir, runPath } = runFolder("r10-eexist");
      const unrelated = placeUnrelated(dir);
      let winner: { ino: number; bytes: Buffer } | undefined;
      const s = seam({
        failUnlink,
        link: (a, b) => {
          fs.writeFileSync(b, "the other reporter's output");
          winner = { ino: fs.lstatSync(b).ino, bytes: fs.readFileSync(b) };
          fs.linkSync(a, b);
        },
      });
      const r = await cli(report(runPath), s.deps);
      expect(r.code).toBe(2);
      expect(r.err).toContain("already exists");
      expect(r.err).toContain("This reporter published nothing");
      expect(winner).toBeDefined();
      expect(fs.lstatSync(join(dir, "grid.csv")).ino).toBe(winner!.ino);
      expect(fs.readFileSync(join(dir, "grid.csv")).equals(winner!.bytes)).toBe(true);
      expect(s.unlinked).toEqual(s.created);
      expect(partials(dir)).toEqual(failUnlink ? [s.created[0]!.slice(dir.length + 1)] : []);
      expect(r.err.includes(PATTERN)).toBe(failUnlink);
      for (const [n, c] of Object.entries(unrelated)) expect(fs.readFileSync(join(dir, n), "utf8")).toBe(c);
    });
  }

  it("a stale partial file from a killed run is reported and kept; nothing else is deleted", async () => {
    const { dir, runPath, bytes } = runFolder("r10-kill");
    const unrelated = placeUnrelated(dir);
    const stale = `.rgaa-assist-grid.csv-4242-${"a1".repeat(16)}.partial`;
    fs.writeFileSync(join(dir, stale), "half written");
    const s = seam({});
    const r = await cli(report(runPath), s.deps);
    expect(r.code).toBe(0);
    expect(r.out).toContain("Found 1 temporary file(s)");
    expect(r.out).toContain(".rgaa-assist-<output>-<pid>-<random>.partial");
    expect(fs.readFileSync(join(dir, stale), "utf8")).toBe("half written");
    expect(s.unlinked).toEqual(s.created);
    for (const [n, c] of Object.entries(unrelated)) expect(fs.readFileSync(join(dir, n), "utf8")).toBe(c);
    expect(fs.readFileSync(join(dir, "grid.csv")).equals(expectedGrid(bytes, "en"))).toBe(true);
  });

  it("a taken partial name gets one retry with a fresh name, then a refusal", async () => {
    const one = runFolder("r10-retry");
    let calls = 0;
    const once = await cli(report(one.runPath), {
      writeFs: {
        openExclusive: (p) => {
          if (calls++ === 0) throw injected("EEXIST");
          return fs.openSync(p, "wx");
        },
      },
    });
    expect(once.code).toBe(0);
    expect(fs.readFileSync(join(one.dir, "grid.csv")).equals(expectedGrid(one.bytes, "en"))).toBe(true);

    const two = runFolder("r10-taken");
    const tried: string[] = [];
    const r = await cli(report(two.runPath), {
      writeFs: {
        openExclusive: (p) => {
          tried.push(p);
          throw injected("EEXIST");
        },
      },
    });
    expect(r.code).toBe(2);
    expect(r.err).toContain("This reporter published nothing");
    expect(tried).toHaveLength(2);
    expect(tried[0]).not.toBe(tried[1]);
    expect(fs.existsSync(join(two.dir, "grid.csv"))).toBe(false);
  });
});

describe("publishing succeeded, cleanup failed (R15)", () => {
  it("exits 0 with the fixed message naming the leftover pattern; the output equals a clean run's", async () => {
    const clean = runFolder("r15-clean");
    expect((await cli(report(clean.runPath))).code).toBe(0);
    const { dir, runPath } = runFolder("r15");
    const s = seam({ failUnlink: true });
    const r = await cli(report(runPath), s.deps);
    expect(r.code).toBe(0);
    expect(r.out).toContain("could not be removed");
    expect(r.out).toContain(PATTERN);
    expect(fs.readFileSync(join(dir, "grid.csv")).equals(fs.readFileSync(join(clean.dir, "grid.csv")))).toBe(true);
    const left = partials(dir);
    expect(left).toEqual([s.created[0]!.slice(dir.length + 1)]);
    expect(fs.lstatSync(join(dir, left[0]!)).ino).toBe(fs.lstatSync(join(dir, "grid.csv")).ino);
  });
});

describe("the real CLI (R13, R14 race)", () => {
  it("R13: a marker in the run path appears only in the command's own stdout line, never in grid.csv", () => {
    const marker = "qxr13pathmarker";
    const dir = tempDir(marker);
    const runPath = join(dir, `${marker}-run.json`);
    fs.writeFileSync(runPath, toBytes(build(ONE)));
    const r = spawnSync(process.execPath, [MAIN, ...report(runPath)], { encoding: "utf8", cwd: ROOT });
    expect(r.status).toBe(0);
    expect(r.stderr).not.toContain(marker);
    const lines = r.stdout.split("\n").filter((l) => l.includes(marker));
    expect(lines).toEqual([`Run file: ${runPath}`]);
    expect(fs.readFileSync(join(dir, "grid.csv")).includes(marker)).toBe(false);
    expectEmptyEvidence(dir);
  });

  it("R14: two csv reporters started together: exactly one publishes, the other gets 'already exists'", async () => {
    const { dir, runPath, bytes } = runFolder("r14-race");
    const start = () =>
      new Promise<{ code: number | null; err: string }>((resolve) => {
        const c = spawn(process.execPath, [MAIN, ...report(runPath)], { cwd: ROOT });
        let err = "";
        c.stderr.on("data", (d) => (err += String(d)));
        c.on("close", (code) => resolve({ code, err }));
      });
    const results = await Promise.all([start(), start()]);
    const codes = results.map((r) => r.code).sort();
    expect(codes).toEqual([0, 2]);
    const loser = results.find((r) => r.code === 2)!;
    expect(loser.err).toContain("already exists");
    const grid = join(dir, "grid.csv");
    expect(fs.readFileSync(grid).equals(expectedGrid(bytes, "en"))).toBe(true);
    expect(fs.statSync(grid).nlink).toBe(1);
    expect(partials(dir)).toEqual([]);
    expectEmptyEvidence(dir);
  }, 30_000);
});
