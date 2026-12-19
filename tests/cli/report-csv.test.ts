/**
 * `rgaa-assist report <run.json> --format csv [--lang en|fr]` (P6 and P7, CSV
 * parts; privacy design 3.3, 3.4 and 5.4 rows R5 (output state), R9, R10,
 * R13, R14 (CSV) and R15).
 *
 * Most cases call `runCli` in-process with injected file operations (the
 * `writeFs` seam). B1, B2, R13 and the R14 race spawn the real CLI.
 * Each case works in its own `rgaa-` temp folder and removes it. The run file
 * is a reducer-built fixture. Check its grid against stated values below.
 */
import { spawn, spawnSync } from "node:child_process";
import * as fs from "node:fs";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { runCli, type CliDeps } from "../../src/cli/commands.ts";
import { createRunFolder, writeRunFile } from "../../src/engine/run-file.ts";
import * as csv from "../../src/report/grid-csv.ts";
import * as html from "../../src/report/html.ts";
import { publishReports } from "../../src/report/publish.ts";
import type { Lang } from "../../src/report/text.ts";
import { writeOutput, type WriteFs } from "../../src/report/write.ts";
import { RunFileSchema } from "../../src/schema/run.ts";
import { ONE, build } from "../fixtures/grid-run.ts";
import { toBytes } from "../fixtures/report-run.ts";
import { imagesUnder } from "../privacy/search.ts";

const ROOT = join(import.meta.dirname, "..", "..");
const MAIN = join(ROOT, "src", "cli", "main.ts");

/** The partial-file name of 3.4 item 2, stated here from the design. */
const PARTIAL = /^\.rgaa-assist-grid\.csv-[0-9]+-[0-9a-f]{32}\.partial$/;
/** The fixed name pattern messages show. */
const PATTERN = ".rgaa-assist-grid.csv-<pid>-<random>.partial";
const BOM = [0xef, 0xbb, 0xbf];

const dirs: string[] = [];
afterEach(() => {
  vi.restoreAllMocks();
  try {
    expect(dirs.flatMap((d) => imagesUnder("fixture", d))).toEqual([]);
  } finally {
    for (const d of dirs.splice(0)) fs.rmSync(d, { recursive: true, force: true });
  }
});

function tempDir(label: string): string {
  const d = fs.mkdtempSync(join(tmpdir(), `rgaa-p6-${label}-`));
  dirs.push(d);
  return fs.realpathSync.native(d);
}

/** A run folder holding `run.json` from the ONE fixture. */
function runFolder(label: string, reportLanguage?: Lang): { dir: string; runPath: string } {
  const dir = tempDir(label);
  const bytes = toBytes(build(ONE, reportLanguage));
  const runPath = join(dir, "run.json");
  fs.writeFileSync(runPath, bytes);
  return { dir, runPath };
}

/** The ONE fixture has no embedded newlines. Pin its language, a reason,
 * the page and result order, the row count and the last criterion. */
function expectGrid(grid: Buffer, lang: Lang): void {
  expect([...grid.subarray(0, 3)]).toEqual(BOM);
  const rows = new TextDecoder("utf-8", { fatal: true }).decode(grid).split("\r\n");
  expect(rows.pop()).toBe("");
  expect(rows[0]).toBe(lang === "en" ? '"What was covered"' : '"Ce qui a été couvert"');
  expect(rows).toContain(lang === "en"
    ? '"Test left for review","1.2.1","0/initial","cannot_tell","A check could not tell."'
    : '"Test laissé à une vérification humaine","1.2.1","0/initial","cannot_tell","Une vérification n’a pas pu conclure."');
  const header = rows.indexOf('"Critères","Éléments transverses","0","Za.b_c-","p"');
  expect(header).toBeGreaterThan(0);
  const criteria = rows.slice(header + 1);
  expect(criteria).toHaveLength(106);
  expect(criteria[0]).toBe('"1.1 Chaque image porteuse d’information a-t-elle une alternative textuelle\u00a0?","NT","C","NC","NA"');
  expect(criteria.at(-1)).toMatch(/^"13\.12 .+","NT","NT","NT","NT"$/);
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
    const { dir, runPath } = runFolder("ok", reportLanguage);
    // Force short writes and compare the entire published file to the
    // original bytes passed for writing, separately from the content checks.
    let submitted: Buffer | undefined;
    const r = await cli(report(runPath, ...extra), {
      writeFs: {
        write: (fd, data, offset) => {
          submitted ??= Buffer.from(data);
          return fs.writeSync(fd, data, offset, Math.min(257, data.length - offset));
        },
      },
    });
    expect(r.code).toBe(0);
    expect(r.err).toBe("");
    const grid = fs.readFileSync(join(dir, "grid.csv"));
    expect(grid).toEqual(submitted);
    expectGrid(grid, lang);
    expect(fs.statSync(join(dir, "grid.csv")).nlink).toBe(1);
    expectEmptyEvidence(dir);
    expect(fs.readdirSync(dir).sort()).toEqual(["evidence", "grid.csv", "run.json"]);
  });

  it("distinguishes refusals and operational failures in --help", async () => {
    const r = await cli(["--help"]);
    expect(r.code).toBe(0);
    expect(r.out).toContain("2 invalid input or refusal");
    expect(r.out).toContain("4 operational report output failure");
  });

  it("rejects a bad --lang and a missing --format with exit 2, writing nothing", async () => {
    const { dir, runPath } = runFolder("args");
    expect((await cli(report(runPath, "--lang", "de"))).code).toBe(2);
    expect((await cli(["report", runPath])).code).toBe(2);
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

describe("report --format html", () => {
  it.each([
    [undefined, [], "en"],
    ["fr", [], "fr"],
    ["fr", ["--lang", "en"], "en"],
    [undefined, ["--lang", "fr"], "fr"],
  ] as const)("uses the stored language %s and override %j", async (stored, extra, lang) => {
    const { dir, runPath } = runFolder("html", stored);
    const args = ["report", runPath, "--format", "html", ...extra];
    const r = await cli(args);
    expect(r).toEqual({ code: 0, out: `report.html was written.\nRun file: ${runPath}`, err: "" });
    expect(fs.readdirSync(dir).sort()).toEqual(["evidence", "report.html", "run.json"]);
    expectEmptyEvidence(dir);
    const html = fs.readFileSync(join(dir, "report.html"), "utf8");
    expect(html).toContain(`<html lang="${lang}">`);
    expect(html).toContain(lang === "en" ? "What was covered" : "Ce qui a été couvert");
    expect(html).not.toContain(dir);
    const before = snapshot(dir);
    expect((await cli(args)).code).toBe(2);
    expect(snapshot(dir)).toEqual(before);
  });

  it("rejects inconsistent input before examining outputs or echoing private values", async () => {
    const { dir, runPath } = runFolder("html-bad");
    const run = build(ONE);
    run.reduced = [];
    run.sample.project.name = "private-marker";
    fs.writeFileSync(runPath, toBytes(run));
    const r = await cli(["report", runPath, "--format", "html"]);
    expect(r.code).toBe(2);
    expect(r.err).toContain("rule C2");
    expect(r.err).not.toContain("private-marker");
    expect(r.out).toBe("");
    expect(fs.readdirSync(dir)).toEqual(["run.json"]);
  });
});

describe("audit publication from a saved run", () => {
  it.each(["grid.csv", "report.html"])("keeps the other reporter's %s on a publication race", (entry) => {
    const { dir, runPath } = runFolder("audit-race");
    const result = publishReports(runPath, "audit", {
      link: (source, target) => {
        if (basename(target) === entry) fs.writeFileSync(target, "other reporter");
        fs.linkSync(source, target);
      },
    });
    expect(result.exitCode).toBe(2);
    expect(result.lines.join("\n")).toContain("another reporter published it first");
    expect(result.lines.join("\n")).not.toMatch(/nothing/i);
    expect(fs.readFileSync(join(dir, entry), "utf8")).toBe("other reporter");
    if (entry === "grid.csv") {
      expect(result.lines.at(-1)).toBe("This audit did not publish grid.csv or report.html.");
      expect(fs.readdirSync(dir).sort()).toEqual(["evidence", "grid.csv", "run.json"]);
    } else {
      expect(result.lines[0]).toBe("grid.csv was written.");
      expect(result.lines.at(-1)).toBe("This audit did not publish report.html.");
      expectGrid(fs.readFileSync(join(dir, "grid.csv")), "en");
      expect(fs.readdirSync(dir).sort()).toEqual(["evidence", "grid.csv", "report.html", "run.json"]);
    }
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
        expect(r.code).toBe(4);
        expect(r.err).toContain("This reporter published nothing");
        expect(r.out).toBe("");
        expect(fs.existsSync(join(dir, "grid.csv"))).toBe(false);
        expect(s.created).toHaveLength(1);
        expect(s.unlinked).toEqual(s.created);
        if (failUnlink) {
          expect(partials(dir)).toEqual([basename(s.created[0]!)]);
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
      expect(partials(dir)).toEqual(failUnlink ? [basename(s.created[0]!)] : []);
      expect(r.err.includes(PATTERN)).toBe(failUnlink);
      for (const [n, c] of Object.entries(unrelated)) expect(fs.readFileSync(join(dir, n), "utf8")).toBe(c);
    });
  }

  it("a stale partial file from a killed run is reported and kept; nothing else is deleted", async () => {
    const { dir, runPath } = runFolder("r10-kill");
    const unrelated = placeUnrelated(dir);
    const stale = `.rgaa-assist-grid.csv-4242-${"a1".repeat(16)}.partial`;
    fs.writeFileSync(join(dir, stale), "half written");
    const s = seam({});
    const r = await cli(report(runPath), s.deps);
    expect(r.code).toBe(0);
    expect(r.out).toContain("Found 1 temporary name(s) matching");
    expect(r.out).toContain(".rgaa-assist-<output>-<pid>-<random>.partial");
    expect(fs.readFileSync(join(dir, stale), "utf8")).toBe("half written");
    expect(s.unlinked).toEqual(s.created);
    for (const [n, c] of Object.entries(unrelated)) expect(fs.readFileSync(join(dir, n), "utf8")).toBe(c);
    expectGrid(fs.readFileSync(join(dir, "grid.csv")), "en");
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
    expectGrid(fs.readFileSync(join(one.dir, "grid.csv")), "en");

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
    expect(left).toEqual([basename(s.created[0]!)]);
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
    const { dir, runPath } = runFolder("r14-race");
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
    expectGrid(fs.readFileSync(grid), "en");
    expect(fs.statSync(grid).nlink).toBe(1);
    expect(partials(dir)).toEqual([]);
    expectEmptyEvidence(dir);
  }, 30_000);
});

describe("reporter inputs and run folder (B1, B2)", () => {
  it.each(["csv", "html"])("%s reads only the supplied run and bundled criteria, including CLI startup", (format) => {
    const { runPath } = runFolder("reads");
    const preload = join(import.meta.dirname, "record-data-reads.mjs");
    const r = spawnSync(process.execPath, ["--import", preload, MAIN, "report", runPath, "--format", format], { encoding: "utf8", cwd: ROOT });
    expect(r.status).toBe(0);
    expect(JSON.parse(r.stderr)).toEqual([runPath, join(ROOT, "src/rulesets/rgaa-4.1.2/official/criteres.json")]);
  });

  it.each([
    ["csv", "symlink then .."], ["csv", "final symlink"],
    ["html", "symlink then .."], ["html", "final symlink"],
  ])("%s with %s: reads and publishes beside the actual run file", (format, kind) => {
    const a = tempDir("alias");
    const { dir: b, runPath } = runFolder("actual", "fr");
    fs.writeFileSync(join(a, "run.json"), "{"); // a lexical lookup would read this instead
    let supplied: string;
    if (kind === "final symlink") {
      supplied = join(a, "link.json");
      fs.symlinkSync(runPath, supplied);
    } else {
      fs.mkdirSync(join(b, "sub"));
      fs.symlinkSync(join(b, "sub"), join(a, "jump"));
      supplied = `${a}/jump/../run.json`;
    }
    const before = snapshot(a);
    const r = spawnSync(process.execPath, [MAIN, "report", supplied, "--format", format], { encoding: "utf8", cwd: ROOT });
    expect(r.status).toBe(0);
    expect(r.stdout).toContain(`Run file: ${supplied}`);
    expect(snapshot(a)).toEqual(before);
    if (format === "csv") expectGrid(fs.readFileSync(join(b, "grid.csv")), "fr");
    else expect(fs.readFileSync(join(b, "report.html"), "utf8")).toContain('<html lang="fr">');
    expectEmptyEvidence(b);
    expect(partials(b)).toEqual([]);
  });

  it("refuses invalid paths even when normalization would give a valid run", async () => {
    const { dir, runPath } = runFolder("invalid");
    fs.symlinkSync("absent", join(dir, "broken"));
    const before = snapshot(dir);
    for (const path of ["", dir, `${runPath}/`, `${runPath}/../run.json`, `${dir}/missing/../run.json`, join(dir, "broken")]) {
      const r = await cli(report(path));
      expect(r).toEqual({ code: 2, out: "", err: "The run file could not be read. Nothing was written." });
    }
    expect(snapshot(dir)).toEqual(before);
  });
});

describe("temporary names and output failures", () => {
  it.each(["grid.csv", "evidence"])("reports both matching patterns on %s refusal and leaves them alone", async (entry) => {
    const { dir, runPath } = runFolder("matching");
    const csv = join(dir, `.rgaa-assist-grid.csv-123-${"a".repeat(32)}.partial`);
    fs.writeFileSync(csv, "earlier");
    fs.linkSync(csv, join(dir, entry)); // grid.csv simulates a kill between link and unlink
    fs.writeFileSync(join(dir, `.rgaa-assist-report.html-987-${"b".repeat(32)}.partial`), "in progress");
    placeUnrelated(dir);
    const before = snapshot(dir);
    const r = await cli(report(runPath));
    expect(r.code).toBe(2);
    expect(r.err).toContain("Found 2 temporary name(s) matching .rgaa-assist-<output>-<pid>-<random>.partial.");
    expect(r.err).not.toMatch(/earlier|stale|in progress|123|987/);
    expect(r.err).toContain(entry === "grid.csv" ? "already exists" : "not an empty folder");
    expect(snapshot(dir)).toEqual(before);
  });

  it("never lists the folder when validation fails", async () => {
    const { runPath } = runFolder("order");
    fs.writeFileSync(runPath, "{");
    let listed = false;
    const r = await cli(report(runPath), { writeFs: { readdir: () => { listed = true; return []; } } });
    expect(r.code).toBe(2);
    expect(listed).toBe(false);
  });

  it.each(["lstat", "readdir"])("treats an unreadable evidence folder (%s) as an operational failure", async (method) => {
    const { dir, runPath } = runFolder("access");
    const evidence = join(dir, "evidence");
    fs.mkdirSync(evidence);
    const before = snapshot(dir);
    const r = await cli(report(runPath), {
      writeFs: {
        [method]: (p: string) => {
          if (p === evidence) throw injected("EACCES");
          return method === "lstat" ? fs.lstatSync(p) : fs.readdirSync(p);
        },
      },
    });
    expect(r.code).toBe(4);
    expect(r.err).toContain("This reporter published nothing");
    expect(r.err).not.toContain("not an empty folder");
    expect(snapshot(dir)).toEqual(before);
  });

  it.each(["EIO", "EEXIST"])("reports name generation failure (%s) and the evidence folder left behind", (code) => {
    const { dir } = runFolder("random");
    const result = writeOutput({
      folder: dir, output: "grid.csv", generate: () => Buffer.from("data"),
      randomHex: () => { throw injected(code); },
    });
    expect(result.exitCode).toBe(4);
    expect(result.lines.join("\n")).toContain("This reporter published nothing");
    expect(result.lines.join("\n")).toContain("empty evidence folder");
    expectEmptyEvidence(dir);
    expect(fs.readdirSync(dir).sort()).toEqual(["evidence", "run.json"]);
  });

  it("stops and cleans up on a zero-byte write after a short write", async () => {
    const { dir, runPath } = runFolder("stalled");
    const offsets: number[] = [];
    const s = seam({
      write: (fd, data, offset) => {
        offsets.push(offset);
        if (offsets.length === 1) return fs.writeSync(fd, data, offset, 7);
        if (offsets.length === 2) return 0;
        throw injected("EIO"); // prevent a regression from hanging the suite
      },
    });
    const r = await cli(report(runPath), s.deps);
    expect(r.code).toBe(4);
    expect(offsets).toEqual([0, 7]);
    expect(s.unlinked).toEqual(s.created);
    expect(r.err).toContain("empty evidence folder");
    expect(fs.readdirSync(dir).sort()).toEqual(["evidence", "run.json"]);
  });
});

describe("generation after output checks", () => {
  const notice = "Found 2 temporary name(s) matching .rgaa-assist-<output>-<pid>-<random>.partial. This reporter left them in place.";
  const evidence = "This run created an empty evidence folder in the run folder and left it there.";
  const fail = (): never => { throw new Error("private marker"); };

  function withPartials() {
    const run = runFolder("generation");
    for (const name of ["report.html", "grid.csv"]) {
      fs.writeFileSync(join(run.dir, `.rgaa-assist-${name}-12-${"a".repeat(32)}.partial`), "in use");
    }
    return { ...run, names: fs.readdirSync(run.dir) };
  }

  it.each([
    ["grid.csv", "The output already exists in the run folder (as a file, a link or a folder). It was left unchanged."],
    ["evidence", "The run folder's evidence entry is not an empty folder (it is a file, a link, or a folder that holds entries). It was left unchanged."],
  ] as const)("refuses %s before attempting to render", (name, reason) => {
    const { dir, runPath } = withPartials();
    fs.writeFileSync(join(dir, name), "existing");
    const before = snapshot(dir);
    const render = vi.spyOn(csv, "renderGridCsv").mockImplementation(fail);
    const result = publishReports(runPath, { output: "grid.csv" });
    expect(result).toEqual({ exitCode: 2, lines: [notice, reason + " Nothing was written."] });
    expect(render).not.toHaveBeenCalled();
    expect(snapshot(dir)).toEqual(before);
  });

  it("reports both matching names and its new evidence folder on render failure without opening a partial", () => {
    const { dir, runPath } = withPartials();
    const before = snapshot(dir);
    vi.spyOn(html, "renderReportHtml").mockImplementation(fail);
    const s = seam({});
    const result = publishReports(runPath, { output: "report.html" }, s.deps.writeFs);
    expect(result).toEqual({ exitCode: 4, lines: [notice, "report.html could not be generated. This reporter published nothing.", evidence] });
    expect(s.created).toEqual([]);
    expectEmptyEvidence(dir);
    expect(snapshot(dir)).toEqual({ ...before, evidence: `dir ${fs.statSync(join(dir, "evidence")).ino}` });
  });

  it("keeps an existing empty evidence folder on encode failure without claiming to have created it", () => {
    const { dir, runPath } = withPartials();
    fs.mkdirSync(join(dir, "evidence"));
    const before = snapshot(dir);
    vi.spyOn(TextEncoder.prototype, "encode").mockImplementationOnce(fail);
    expect(publishReports(runPath, { output: "grid.csv" })).toEqual({
      exitCode: 4, lines: [notice, "grid.csv could not be generated. This reporter published nothing."],
    });
    expect(snapshot(dir)).toEqual(before);
  });

  it("scopes an audit generation failure to the reports it did not publish", () => {
    const { dir, runPath, names } = withPartials();
    vi.spyOn(csv, "renderGridCsv").mockImplementation(fail);
    expect(publishReports(runPath, "audit")).toEqual({
      exitCode: 4, lines: [notice, "grid.csv could not be generated.", evidence, "This audit did not publish grid.csv or report.html."],
    });
    expectEmptyEvidence(dir);
    expect(fs.readdirSync(dir).sort()).toEqual([...names, "evidence"].sort());
  });

  it("keeps a completed audit grid and claims no new evidence folder on HTML generation failure", () => {
    const { dir, runPath, names } = withPartials();
    vi.spyOn(html, "renderReportHtml").mockImplementation(fail);
    expect(publishReports(runPath, "audit")).toEqual({
      exitCode: 4, lines: [notice, "grid.csv was written.", notice, "report.html could not be generated.", "This audit did not publish report.html."],
    });
    expectGrid(fs.readFileSync(join(dir, "grid.csv")), "en");
    expectEmptyEvidence(dir);
    expect(fs.readdirSync(dir).sort()).toEqual([...names, "evidence", "grid.csv"].sort());
  });
});

describe("native path bytes (B2)", () => {
  const unreadable = { exitCode: 2, lines: ["The run file could not be read. Nothing was written."] };
  // Simulate a filesystem with an invalid byte in the target name, even on
  // volumes that accept only Unicode. A string lookup would select the sibling.
  function rawTarget(dir: string, suffix: string) {
    const bytes = Buffer.concat([Buffer.from(dir + "/"), Buffer.from([0xff]), Buffer.from(suffix)]);
    vi.spyOn(fs.realpathSync, "native").mockImplementationOnce((_p, options: fs.EncodingOption | fs.BufferEncodingOption) =>
      (typeof options === "object" ? options?.encoding : options) === "buffer" ? bytes : bytes.toString("utf8"));
  }

  it("never reopens a different valid run with U+FFFD in its path", () => {
    const { dir, runPath } = runFolder("bytes");
    const sibling = join(dir, "\uFFFD");
    fs.mkdirSync(sibling);
    fs.copyFileSync(runPath, join(sibling, "run.json"));
    const before = snapshot(dir);
    rawTarget(dir, "/run.json");
    expect(publishReports(runPath, { output: "grid.csv" })).toEqual(unreadable);
    expect(snapshot(dir)).toEqual(before);
  });

  it("rejects unpaired surrogates before the filesystem substitutes U+FFFD", () => {
    const { dir, runPath } = runFolder("surrogate");
    fs.copyFileSync(runPath, join(dir, "\uFFFD"));
    const before = snapshot(dir);
    expect(publishReports(join(dir, "\uD800"), { output: "grid.csv" })).toEqual(unreadable);
    expect(createRunFolder(join(dir, "bad-\uD800"))).toEqual({ exitCode: 4, messages: ["The audit output folder could not be prepared."] });
    expect(snapshot(dir)).toEqual(before);
  });

  it("never returns the lossy sibling as the reserved audit folder", () => {
    const dir = tempDir("bytes");
    const sibling = join(dir, "\uFFFD");
    fs.mkdirSync(sibling);
    const actual = join(dir, "actual");
    rawTarget(dir, "");
    expect(createRunFolder(actual)).toEqual({ exitCode: 4, messages: ["The audit output folder could not be prepared."] });
    expect(fs.readdirSync(sibling)).toEqual([]);
  });

  it("never writes run.json in the lossy sibling", () => {
    const dir = tempDir("bytes");
    const sibling = join(dir, "\uFFFD");
    const actual = join(dir, "actual");
    fs.mkdirSync(sibling);
    fs.mkdirSync(actual);
    const run = RunFileSchema.parse(build(ONE));
    rawTarget(dir, "");
    expect(() => writeRunFile(actual, run)).toThrow();
    expect(fs.readdirSync(sibling)).toEqual([]);
    expect(fs.readdirSync(actual)).toEqual([]);
  });

  it("preserves a literal U+FFFD in a valid symlink target for audits and reports", () => {
    const dir = tempDir("unicode");
    const parent = join(dir, "\uFFFD");
    fs.mkdirSync(parent);
    const link = join(dir, "link");
    fs.symlinkSync(parent, link);
    expect(createRunFolder(join(link, "audit"))).toEqual({ folder: join(parent, "audit") });
    const path = writeRunFile(join(link, "audit"), RunFileSchema.parse(build(ONE)));
    expect(path).toBe(join(parent, "audit", "run.json"));
    expect(publishReports(join(link, "audit", "run.json"), { output: "grid.csv" }).exitCode).toBe(0);
    expectGrid(fs.readFileSync(join(parent, "audit", "grid.csv")), "en");
  });

  it.skipIf(process.platform === "win32")("refuses a real symlink to a non-UTF-8 filename when supported", ({ skip }) => {
    const { dir, runPath } = runFolder("native");
    const raw = Buffer.concat([Buffer.from(dir + "/"), Buffer.from([0xff])]);
    try {
      fs.writeFileSync(raw, "{}", { flag: "wx" });
    } catch (error) {
      if (["EILSEQ", "EINVAL", "EPERM"].includes((error as NodeJS.ErrnoException).code ?? "")) return skip("volume or sandbox refuses non-UTF-8 names");
      throw error;
    }
    try {
      fs.copyFileSync(runPath, join(dir, "\uFFFD"));
      const link = join(dir, "alias");
      fs.symlinkSync(raw, link);
      expect(fs.readlinkSync(link, { encoding: "buffer" })).toEqual(raw);
      expect(fs.readFileSync(link, "utf8")).toBe("{}");
      expect(publishReports(link, { output: "grid.csv" })).toEqual(unreadable);
      expect(fs.existsSync(join(dir, "evidence"))).toBe(false);
      expect(fs.existsSync(join(dir, "grid.csv"))).toBe(false);
    } finally {
      // The shared teardown enumerates names as strings.
      fs.unlinkSync(raw);
    }
  });
});
