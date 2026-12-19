/**
 * The CLI commands (spec 11.1), as a function of the arguments and an output
 * sink, so tests call it without a child process.
 *
 * Claim boundary (spec 2): no command prints a rate, a score or a verdict.
 * Every output that is more than a bare count table ends with the "what this
 * is not" sentence.
 */
import { readFileSync, realpathSync, statSync } from "node:fs";
import { dirname } from "node:path";
import { parseArgs } from "node:util";
import { readSample } from "../engine/sample.ts";
import { loadRgaa412, RGAA_412_ID } from "../rulesets/rgaa-4.1.2/index.ts";
import { STATUSES, WHAT_THIS_IS_NOT } from "../schema/index.ts";
import { checkSampleFile, describeWarning, formatSampleCheck } from "../sample-check/index.ts";
import { formatCoverage, summariseCoverage } from "./coverage-summary.ts";
import { defaultReportLanguage, renderGridCsv } from "../report/grid-csv.ts";
import { readRun } from "../report/input.ts";
import { refuse } from "../report/refusal.ts";
import { LANGS, type Lang } from "../report/text.ts";
import { writeOutput, type WriteFs } from "../report/write.ts";

export interface CliIo {
  out(text: string): void;
  err(text: string): void;
}

/** Test seams. */
export interface CliDeps {
  /** Overrides of single file operations of the reporter's writing step (P6). */
  readonly writeFs?: Partial<WriteFs>;
}

export const USAGE = [
  "Usage:",
  "  rgaa-assist check-sample <sample.json>",
  "  rgaa-assist audit <sample.json> --out <dir> [--fail-on failed]",
  "  rgaa-assist coverage [--ruleset rgaa-4.1.2]",
  "  rgaa-assist report <run.json> --format csv [--lang en|fr]   (--format html arrives later in M4)",
  "",
  "Exit codes: 0 completed, 1 --fail-on failed met, 2 invalid input or refusal,",
  "  3 a target was not established, 4 operational report output failure.",
].join("\n");

export { describeWarning };

/** The sample as written, before schema defaults. `readSample` has already parsed this file. */
function rawJsonOf(path: string): unknown {
  return JSON.parse(readFileSync(path, "utf8")) as unknown;
}

type Options = NonNullable<Parameters<typeof parseArgs>[0]>["options"];

function parse(argv: string[], options: Options, io: CliIo) {
  try {
    return parseArgs({ args: argv, options, allowPositionals: true, strict: true });
  } catch (e) {
    io.err(`rgaa-assist: ${(e as Error).message}`);
    io.err(USAGE);
    return undefined;
  }
}

function checkSampleCommand(argv: string[], io: CliIo): number {
  const parsed = parse(argv, {}, io);
  if (parsed === undefined) return 2;
  if (parsed.positionals.length !== 1) {
    io.err("rgaa-assist check-sample: expected one argument, the sample file");
    return 2;
  }
  const path = parsed.positionals[0] as string;
  const read = readSample(path);
  if (!read.ok) {
    io.err("The sample is invalid:");
    for (const m of read.messages) io.err(`  ${m}`);
    return 2;
  }
  const result = checkSampleFile(read.sample, rawJsonOf(path));
  io.out(`Sample ${path} is valid: ${read.sample.pages.length} page(s).`);
  for (const line of formatSampleCheck(result)) io.out(line);
  io.out("");
  io.out(WHAT_THIS_IS_NOT);
  return 0;
}

interface RunSummaryShape {
  targets: { targetId: string; established: boolean }[];
  findings: { status: string }[];
  reduced: { criterionOnSample: { criterion: string; status: string }[] }[];
}

async function auditCommand(argv: string[], io: CliIo): Promise<number> {
  const parsed = parse(argv, { out: { type: "string" }, "fail-on": { type: "string" } }, io);
  if (parsed === undefined) return 2;
  if (parsed.positionals.length !== 1) {
    io.err("rgaa-assist audit: expected one argument, the sample file");
    return 2;
  }
  const values = parsed.values as { out?: string; "fail-on"?: string };
  const outDir = values.out;
  if (typeof outDir !== "string" || outDir.length === 0) {
    io.err("rgaa-assist audit: --out <dir> is required");
    return 2;
  }
  const failOn = values["fail-on"];
  if (failOn !== undefined && failOn !== "failed") {
    io.err(`rgaa-assist audit: --fail-on accepts only "failed", not "${String(failOn)}"`);
    return 2;
  }
  // These modules read provider data at import time. Keep that out of report (B1).
  const { allProviders } = await import("../checks/index.ts");
  const { runAudit } = await import("../engine/index.ts");
  const result = await runAudit({ samplePath: parsed.positionals[0] as string, outDir, providers: allProviders() });
  if (result.exitCode === 2) {
    io.err("The input is invalid:");
    for (const m of result.messages) io.err(`  ${m}`);
    return 2;
  }
  for (const m of result.messages) io.out(m);
  if (result.runFilePath === undefined) return result.exitCode;

  const run = JSON.parse(readFileSync(result.runFilePath, "utf8")) as RunSummaryShape;
  const established = run.targets.filter((t) => t.established).length;
  const findings = new Map<string, number>(STATUSES.map((s) => [s, 0]));
  for (const f of run.findings) findings.set(f.status, (findings.get(f.status) ?? 0) + 1);
  const sample = new Map<string, number>(STATUSES.map((s) => [s, 0]));
  for (const c of run.reduced[0]?.criterionOnSample ?? []) sample.set(c.status, (sample.get(c.status) ?? 0) + 1);
  io.out("");
  io.out(`Run file: ${result.runFilePath}`);
  io.out(`Targets: ${established} established, ${run.targets.length - established} not established.`);
  io.out(`Test findings by status (all targets): ${STATUSES.map((s) => `${s} ${findings.get(s)}`).join(", ")}`);
  io.out(`Criteria on the sample by status: ${STATUSES.map((s) => `${s} ${sample.get(s)}`).join(", ")}`);
  io.out("");
  io.out(WHAT_THIS_IS_NOT);
  if (result.exitCode !== 0) return result.exitCode;
  if (failOn === "failed" && (sample.get("failed") ?? 0) > 0) return 1;
  return 0;
}

function coverageCommand(argv: string[], io: CliIo): number {
  const parsed = parse(argv, { ruleset: { type: "string" } }, io);
  if (parsed === undefined) return 2;
  if (parsed.positionals.length !== 0) {
    io.err("rgaa-assist coverage: takes no argument besides --ruleset");
    return 2;
  }
  const ruleset = (parsed.values as { ruleset?: string }).ruleset ?? RGAA_412_ID;
  if (ruleset !== RGAA_412_ID) {
    io.err(`rgaa-assist coverage: --ruleset: not supported; supported: ${RGAA_412_ID}`);
    return 2;
  }
  io.out(formatCoverage(summariseCoverage(loadRgaa412())));
  io.out("");
  io.out(WHAT_THIS_IS_NOT);
  return 0;
}

/**
 * Native resolution follows links before "..", including a final link to
 * a run in another folder. Check the original spelling too: realpath can
 * discard a trailing slash or "file/.." even though opening it would fail.
 */
function resolveRunPath(path: string): string | undefined {
  try {
    return statSync(path).isFile() ? realpathSync.native(path) : undefined;
  } catch {
    return undefined;
  }
}

/** The fixed message for `--format html` until P5 lands. */
export const HTML_ARRIVES_LATER = "rgaa-assist report: --format html arrives later in M4; nothing was written.";

/**
 * `report <run.json> --format csv [--lang en|fr]` (spec 11.1, G2 a; privacy
 * design 3.3 and 3.4). The output folder is the run file's folder. Exit 2 on
 * a refusal, 0 when published (also when only the cleanup failed, R15), 4 on
 * a write failure. The run path appears only in this command's own fixed-form
 * line, never in an output file (R13).
 */
function reportCommand(argv: string[], io: CliIo, deps: CliDeps): number {
  const parsed = parse(argv, { format: { type: "string" }, lang: { type: "string" } }, io);
  if (parsed === undefined) return 2;
  if (parsed.positionals.length !== 1) {
    io.err("rgaa-assist report: expected one argument, the run file");
    return 2;
  }
  const values = parsed.values as { format?: string; lang?: string };
  if (values.format === "html") {
    io.err(HTML_ARRIVES_LATER);
    return 2;
  }
  if (values.format !== "csv") {
    io.err("rgaa-assist report: --format csv is required (--format html arrives later in M4)");
    return 2;
  }
  if (values.lang !== undefined && !(LANGS as readonly string[]).includes(values.lang)) {
    io.err("rgaa-assist report: --lang accepts en or fr");
    return 2;
  }
  const runPath = parsed.positionals[0] as string;
  const resolved = resolveRunPath(runPath);
  if (resolved === undefined) {
    const refusal = refuse("run_unreadable");
    io.err(refusal.message);
    return refusal.exitCode;
  }
  const input = readRun(resolved);
  if (!input.ok) {
    io.err(input.message);
    return input.exitCode;
  }
  const lang: Lang = (values.lang as Lang | undefined) ?? defaultReportLanguage(input.run);
  const content = new TextEncoder().encode(renderGridCsv(input.run, input.catalogue, lang));
  const result = writeOutput({ folder: dirname(resolved), output: "grid.csv", content, fs: deps.writeFs });
  if (result.kind === "published") {
    for (const line of result.lines) io.out(line);
    io.out(`Run file: ${runPath}`);
  } else {
    for (const line of result.lines) io.err(line);
  }
  return result.exitCode;
}

/** Run the CLI on `argv` (without the node and script arguments). Returns the exit code. */
export async function runCli(argv: string[], io: CliIo, deps: CliDeps = {}): Promise<number> {
  const [command, ...rest] = argv;
  switch (command) {
    case "check-sample":
      return checkSampleCommand(rest, io);
    case "audit":
      return auditCommand(rest, io);
    case "coverage":
      return coverageCommand(rest, io);
    case "report":
      return reportCommand(rest, io, deps);
    case undefined:
      io.err(USAGE);
      return 2;
    case "help":
    case "--help":
      io.out(USAGE);
      return 0;
    default:
      io.err(`rgaa-assist: unknown command "${command}"`);
      io.err(USAGE);
      return 2;
  }
}
