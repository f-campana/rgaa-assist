/**
 * Privacy rows qx248 to qx258: the `grid.csv` parts of privacy design 5.4
 * (R5, R8, R9, R10, R14 and R15 for the CSV, R17 to R20, R22, R23), M4 slice 1.
 *
 * Written by the test agent from the design (privacy design 3.2 to 3.4, 5.2
 * to 5.4; report structure sections 0 and 2), not from the reporter's code.
 * Each row runs the real `report <run.json> --format csv --lang en|fr` on a
 * synthetic run folder of its own. Rows that need injected file failures
 * (R10, R15) call `runCli` in-process with the `writeFs` test seam, the one
 * the unit tests use. The interruption and publication race rows use the
 * same seam in a child. Other rows spawn `node src/cli/main.ts`.
 *
 * Oracles, independent of the reporter:
 * - `grid.csv` is read by the strict RFC 4180 parser below, and compared cell
 *   by cell with rows built here from the fixture, the catalogue (read here,
 *   `report-consistency.ts`) and the structure's section 2. The claim boundary
 *   and reason labels in these fixtures are pinned below. Other fixed labels
 *   come from the source tables (`text.ts`). Formula handling, row order,
 *   "None" rows, letters and the G5 transform are written here.
 * - Valid adversarial fixtures are built by the shared reducer `reduce` from
 *   a stated sample, targets and findings, validated with the run schema
 *   before the reporter runs (the row fails otherwise), and checked against
 *   C1 to C8 by the harness's own checker. Refusal fixtures state the rule
 *   that refuses them; for R22 the checker must agree.
 * - Grid letters are stated per fixture from spec 8.4's ordered rule, never
 *   read from the reducer's output or a run's output.
 * - Markers (`qxNNN-`) are searched with the harness's byte search in the
 *   console and in every output file (never in `run.json`, which is input).
 *
 * Each fixture's `<tmp>/qxr-XXXX` contains run/ and a private TMPDIR.
 * R9 scans the entire fixture for images before removal (Q89 guard).
 * Run with `pnpm test:privacy`. `pnpm test` does not pick this file up.
 */
import { spawn } from "node:child_process";
import * as fs from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, sep } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { runCli } from "../../src/cli/commands.ts";
import { reduce } from "../../src/rulesets/shared/reduce.ts";
import { REFUSAL_MESSAGES } from "../../src/report/refusal.ts";
import { FIXED_TEXT, SAMPLE_UNVERIFIABLE_TEXT, type Lang } from "../../src/report/text.ts";
import { WRITE_MESSAGES, type WriteFs } from "../../src/report/write.ts";
import { RunFileSchema, SampleFileSchema } from "../../src/schema/index.ts";
import { reportRun } from "../fixtures/report-run.ts";
import { firstFailingRule, readHarnessCatalogue, titleAfterG5, type Rule } from "./report-consistency.ts";
import { describeHit, imagesUnder, searchBuffer } from "./search.ts";

type Any = Record<string, any>;
type Status = "passed" | "failed" | "not_applicable" | "needs_review" | "not_tested";

const REPO = join(import.meta.dirname, "..", "..");
const MAIN = join(REPO, "src", "cli", "main.ts");
const LANGS_BOTH: readonly Lang[] = ["en", "fr"];
const CATALOGUE = readHarnessCatalogue();
const tests = (criterion: string): string[] => CATALOGUE.find((c) => c.id === criterion)!.tests.slice();

/** Privacy design 3.4 item 2. */
const matchingPartials = (count: number) =>
  `Found ${count} temporary name(s) matching .rgaa-assist-<output>-<pid>-<random>.partial. This reporter left them in place.`;
const PARTIAL = /^\.rgaa-assist-grid\.csv-[0-9]+-[0-9a-f]{32}\.partial$/;
/** Privacy design 3.2 item 2. */
const FORMULA_FIRST = /^[=+\-@\t\r]/;
/** From `official/SOURCE.md`. */
const SOURCE_COMMIT = "ca4019f95073b6cbd2482a16e9f12b52d8de678d";

// ---------------------------------------------------------------------------
// Temp folders
// ---------------------------------------------------------------------------

/** Only pass real fixture directories to imagesUnder. Its walk skips nested symlinks. */
function expectNoImages(root: string): void {
  expect(fs.lstatSync(root).isDirectory()).toBe(true);
  expect(imagesUnder("fixture", root)).toEqual([]);
}

const dirs: string[] = [];
afterEach(() => {
  const roots = dirs.splice(0);
  try {
    // R9 includes failures and refusals, every partial, the private temp folder
    // and the controlled area outside run/. Scan even if a row assertion failed.
    for (const root of roots) expectNoImages(root);
  } finally {
    for (const d of roots) fs.rmSync(d, { recursive: true, force: true });
  }
});

/** A fresh `<tmp>/qxr-XXXX/` holding an empty `run/` folder. */
function scratch(): { root: string; run: string } {
  const root = fs.mkdtempSync(join(tmpdir(), "qxr-"));
  dirs.push(root);
  const run = join(root, "run");
  fs.mkdirSync(run);
  fs.mkdirSync(join(root, "tmp"));
  fs.writeFileSync(join(root, "outside.txt"), "preserve this entry");
  return { root, run };
}

const inodeOf = (path: string): bigint => fs.lstatSync(path, { bigint: true }).ino;

/** Every entry under `root` (no follow): type, inode, and content or link target. */
function snapshot(root: string): Record<string, string> {
  const out: Record<string, string> = {};
  const walk = (rel: string): void => {
    for (const name of fs.readdirSync(join(root, rel)).sort()) {
      const r = join(rel, name);
      const p = join(root, r);
      const st = fs.lstatSync(p, { bigint: true });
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

/** Keep the run directory's identity and everything outside it, including temp entries. */
function outsideRun(root: string): Record<string, string> {
  return Object.fromEntries(Object.entries(snapshot(root)).filter(([name]) => !name.startsWith(`run${sep}`)));
}

// ---------------------------------------------------------------------------
// Fixtures
// ---------------------------------------------------------------------------

interface PageSpec {
  id: string;
  states?: string[];
}

interface Spec {
  pages: PageSpec[];
  processes?: { id: string; steps: string[] }[];
  /** Status of every test of a criterion on every declared target of a page. */
  status: Record<string, Record<string, Status>>;
  /** Placed in text fields the CSV never shows (sample names, URLs' query, target URLs, observations). */
  marker: string;
  statements?: Partial<{
    pagesExamined: string[];
    testsDecided: number;
    testsForReview: { test: string; targetId: string; reason: string }[];
    testsNotTested: { test: string; targetId: string; reason: string }[];
    targetsNotExamined: { targetId: string; reason: string }[];
  }>;
  sampleWarnings?: Any[];
}

const KINDS = ["home", "contact", "random"];
const REASON_OF: Partial<Record<Status, string>> = { needs_review: "not_enabled", not_tested: "check_error" };
const declaredOf = (p: PageSpec): string[] => [`${p.id}/initial`, ...(p.states ?? []).map((s) => `${p.id}/${s}`)];
const obsId = (targetId: string): string => `obs-${targetId.replace("/", "-")}`;

/** A valid run built by the shared reducer from the stated sample, targets and findings. */
function buildRun(spec: Spec): Any {
  const m = spec.marker;
  const sample = SampleFileSchema.parse({
    project: { name: `Site ${m} <img src=x onerror=alert(1)>`, ruleset: "rgaa-4.1.2" },
    ...(spec.processes ? { processes: spec.processes.map((p) => ({ ...p, name: `Process =${m}` })) } : {}),
    pages: spec.pages.map((p, i) => ({
      id: p.id,
      url: `https://example.com/${i}?q=${m}`,
      kinds: [KINDS[Math.min(i, 2)]],
      ...(p.states
        ? { states: p.states.map((s) => ({ id: s, steps: [{ click: `role=button[name='${m}']` }], expect: { visible: "role=navigation" } })) }
        : {}),
    })),
  });
  const declared = spec.pages.flatMap(declaredOf);
  const targets = declared.map((targetId) => {
    const isState = !targetId.endsWith("/initial");
    return {
      targetId,
      requestedUrl: `javascript:${m}`,
      effectiveUrl: `http://${m}.example/`,
      viewport: { requested: { width: 1280, height: 800 }, applied: { width: 1280, height: 800 } },
      sessionLoaded: false,
      prerequisitesMet: isState ? ["state"] : [],
      steps: isState ? [{ action: "click", ok: true }] : [],
      expect: isState ? { declared: true, metBeforeSteps: false, met: true } : { declared: false, metBeforeSteps: null, met: null },
      established: true,
    };
  });
  const observations = declared.map((targetId) => ({
    id: obsId(targetId),
    checkId: "axe/object-alt",
    checkVersion: "4.14.0",
    options: {},
    targetId,
    outcome: "no_fault",
    evidence: [{ id: "ev-1", kind: "scope_examined", note: `note ${m}`, snippet: `</code><script>${m}</script>`, locator: `=${m}` }],
    fingerprint: `fp ${m}`,
  }));
  const criteria = Object.keys(spec.status).map((id) => ({ id, tests: tests(id) }));
  const findings = criteria.flatMap((c) =>
    c.tests.flatMap((test) =>
      declared.map((targetId) => {
        const status = spec.status[c.id]![targetId.split("/")[0]!]!;
        return {
          ruleset: "rgaa-4.1.2",
          test,
          targetId,
          status,
          ...(REASON_OF[status] ? { reason: REASON_OF[status] } : {}),
          complete: true,
          notRun: [],
          requirementFacts: {},
          observations: [obsId(targetId)],
        };
      }),
    ),
  );
  const reduced = reduce({ ruleset: "rgaa-4.1.2", criteria, sample, targets, findings } as any);
  if (!reduced.ok) throw new Error(`fixture reduction failed: ${JSON.stringify(reduced.errors)}`);
  const run = reportRun();
  const st = spec.statements ?? {};
  run.statements.covered.pagesExamined = st.pagesExamined ?? spec.pages.map((p) => p.id);
  run.statements.covered.targetsExamined = declared;
  run.statements.covered.testsDecided = st.testsDecided ?? 3;
  run.statements.notCovered.testsForReview = st.testsForReview ?? [];
  run.statements.notCovered.testsNotTested = st.testsNotTested ?? [];
  run.statements.notCovered.targetsNotExamined = st.targetsNotExamined ?? [];
  run.manifest.toolVersion = `tool ${m}`;
  return { ...run, sample, sampleWarnings: spec.sampleWarnings ?? [], targets, observations, findings, reduced: [reduced.reduced] };
}

/** Schema validation by the harness: a valid fixture that fails it fails the row. */
function assertSchemaValid(run: Any): void {
  const r = RunFileSchema.safeParse(run);
  if (!r.success) throw new Error(`fixture is not schema-valid: ${r.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ")}`);
}

/** A valid adversarial fixture: schema-valid and passing the harness's C1 to C8. */
function assertAccepted(run: Any): void {
  assertSchemaValid(run);
  expect(firstFailingRule(run, CATALOGUE), "harness C1 to C8 on a valid fixture").toBeUndefined();
}

function writeRun(dir: string, run: Any): string {
  const p = join(dir, "run.json");
  fs.writeFileSync(p, JSON.stringify(run));
  return p;
}

const clone = <T>(v: T): T => structuredClone(v);

/**
 * The base fixture: three pages, `home` with a state, a process
 * `checkout` = [contact, pay]. Letters by spec 8.4 (failed, then not_tested,
 * then needs_review, then all not_applicable, else passed): 1.1 home C,
 * contact and pay NC (failed with not_applicable); 1.2 home NT, contact and
 * pay C; 1.3 NA everywhere. Every other criterion has no level-3 entry: NT (G4).
 */
function baseSpec(marker: string, steps: string[] = ["contact", "pay"]): Spec {
  return {
    pages: [{ id: "home", states: ["menu"] }, { id: "contact" }, { id: "pay" }],
    processes: [{ id: "checkout", steps }],
    status: {
      "1.1": { home: "passed", contact: "failed", pay: "not_applicable" },
      "1.2": { home: "needs_review", contact: "passed", pay: "passed" },
      "1.3": { home: "not_applicable", contact: "not_applicable", pay: "not_applicable" },
    },
    marker,
    statements: {
      testsForReview: [{ test: tests("1.2")[0]!, targetId: "home/menu", reason: "not_enabled" }],
    },
  };
}
const BASE_LETTERS: Letters = { "1.1": ["C", "NC", "NC"], "1.2": ["NT", "C", "C"], "1.3": ["NA", "NA", "NA"] };

/** Expected grid letters per criterion, one per sample page in sample order; criteria not listed are NT. */
type Letters = Record<string, string[]>;

// ---------------------------------------------------------------------------
// The CSV oracle (structure section 2; privacy design 3.2)
// ---------------------------------------------------------------------------

/** A strict RFC 4180 reader: BOM first, CRLF record ends, a final CRLF. Throws on anything else. */
function parseCsv(buf: Buffer): { rows: string[][]; allQuoted: boolean } {
  if (!(buf[0] === 0xef && buf[1] === 0xbb && buf[2] === 0xbf)) throw new Error("csv: no UTF-8 BOM");
  const s = new TextDecoder("utf-8", { fatal: true }).decode(buf.subarray(3));
  const rows: string[][] = [];
  let allQuoted = true;
  let i = 0;
  let row: string[] = [];
  while (i < s.length) {
    let field = "";
    if (s[i] === '"') {
      i += 1;
      for (;;) {
        if (i >= s.length) throw new Error("csv: unterminated quoted field");
        if (s[i] === '"') {
          if (s[i + 1] === '"') {
            field += '"';
            i += 2;
            continue;
          }
          i += 1;
          break;
        }
        field += s[i];
        i += 1;
      }
    } else {
      allQuoted = false;
      while (i < s.length && s[i] !== "," && s[i] !== "\r") {
        if (s[i] === '"' || s[i] === "\n") throw new Error("csv: quote or LF in an unquoted field");
        field += s[i];
        i += 1;
      }
    }
    row.push(field);
    if (s[i] === ",") {
      i += 1;
      if (i >= s.length) throw new Error("csv: a comma ends the file");
      continue;
    }
    if (s[i] === "\r" && s[i + 1] === "\n") {
      rows.push(row);
      row = [];
      i += 2;
      continue;
    }
    throw new Error("csv: a field is not followed by a comma or CRLF");
  }
  if (row.length !== 0) throw new Error("csv: the last record has no CRLF");
  return { rows, allQuoted };
}

/** Privacy design 3.2 item 2, for a cell whose value comes from `run.json` or the catalogue. */
const dyn = (v: string): string => (FORMULA_FIRST.test(v) ? `'${v}` : v);

/** Reviewed text for the limits of the report and every reason used in these fixtures. */
const CLAIM = {
  en: "This report is not a compliance declaration and cannot be used as one. A conformance statement requires a complete audit by a competent person, inside the organisation or outside it.",
  fr: "Ce rapport n’est pas une déclaration de conformité et ne peut pas en tenir lieu. Une déclaration de conformité exige un audit complet, réalisé par une personne compétente, interne ou externe à l’organisation.",
};
const REASONS: Record<string, Record<Lang, string>> = {
  judgment_required: { en: "The test needs human judgment.", fr: "Le test demande un jugement humain." },
  not_enabled: {
    en: "The tool's checks for this test are not enabled to decide it.",
    fr: "Les vérifications de l’outil pour ce test ne sont pas activées pour le trancher.",
  },
  assistive_tech_required: {
    en: "Needs testing with a screen reader or other assistive technology.",
    fr: "Demande un test avec un lecteur d’écran ou une autre technologie d’assistance.",
  },
  scope_unreadable: {
    en: "Part of the page could not be read, such as a frame.",
    fr: "Une partie de la page n’a pas pu être lue, par exemple un cadre.",
  },
  check_error: { en: "A check ended with an error.", fr: "Une vérification s’est terminée en erreur." },
  target_not_established: { en: "The target could not be established.", fr: "La cible n’a pas pu être établie." },
  expect_already_met: {
    en: "The expected state was already met before the steps ran.",
    fr: "L’état attendu était déjà atteint avant l’exécution des étapes.",
  },
  cannot_tell: { en: "A check could not tell.", fr: "Une vérification n’a pas pu conclure." },
  missing_observation: {
    en: "An observation the test needs is missing.",
    fr: "Une observation nécessaire au test est manquante.",
  },
};

/** The whole expected grid, built from the fixture, the catalogue and section 2. */
function expectedRows(run: Any, lang: Lang, letters: Letters): string[][] {
  const t = (k: keyof typeof FIXED_TEXT): string => FIXED_TEXT[k][lang];
  const label = (r: string): string => REASONS[r]![lang];
  const { covered, notCovered } = run.statements;
  const none = t("none");
  const rows: string[][] = [];
  rows.push([t("coveredHeading")]);
  rows.push([t("rulesetId"), dyn(covered.ruleset.id)]);
  rows.push([t("rulesetVersion"), dyn(covered.ruleset.version)]);
  for (const p of covered.pagesExamined) rows.push([t("pageExamined"), dyn(p)]);
  for (const id of covered.targetsExamined) rows.push([t("targetExamined"), dyn(id)]);
  rows.push([t("testsDecided"), String(covered.testsDecided), t("testsDecidedNote")]);
  rows.push([t("notCoveredHeading")]);
  if (notCovered.testsForReview.length === 0) rows.push([t("testForReview"), none]);
  for (const e of notCovered.testsForReview) rows.push([t("testForReview"), dyn(e.test), dyn(e.targetId), e.reason, label(e.reason)]);
  if (notCovered.testsNotTested.length === 0) rows.push([t("testNotTested"), none]);
  for (const e of notCovered.testsNotTested) rows.push([t("testNotTested"), dyn(e.test), dyn(e.targetId), e.reason, label(e.reason)]);
  if (notCovered.targetsNotExamined.length === 0) rows.push([t("targetNotExamined"), none]);
  for (const e of notCovered.targetsNotExamined) rows.push([t("targetNotExamined"), dyn(e.targetId), e.reason, label(e.reason)]);
  for (const sentence of SAMPLE_UNVERIFIABLE_TEXT) rows.push([t("sampleUnverifiableHeading"), sentence[lang]]);
  rows.push([t("whatThisIsNotHeading"), CLAIM[lang]]);
  for (const k of ["legendLetters", "legendNt", "legendSharedElements", "legendWhereDetails"] as const) rows.push([t("legendHeading"), t(k)]);
  const pages: string[] = run.sample.pages.map((p: Any) => p.id);
  rows.push(["Critères", "Éléments transverses", ...pages.map(dyn)]);
  for (const c of CATALOGUE) {
    const l = letters[c.id] ?? pages.map(() => "NT");
    if (l.length !== pages.length) throw new Error("letters per page");
    rows.push([dyn(`${c.id} ${titleAfterG5(c.title)}`), "NT", ...l]);
  }
  return rows;
}

// ---------------------------------------------------------------------------
// Running the reporter
// ---------------------------------------------------------------------------

interface Ran {
  code: number;
  out: string[];
  err: string[];
}

const lines = (s: string): string[] => s.split("\n").filter((l) => l !== "");

function privateTmp(runPath: string): string {
  return join(dirname(dirname(runPath)), "tmp");
}

function startReport(runPath: string, lang: Lang, stage?: "link" | "unlink") {
  const script = stage ? [join(import.meta.dirname, "report-paused.ts"), stage] : [MAIN];
  const child = spawn(process.execPath, [...script, "report", runPath, "--format", "csv", "--lang", lang], {
    cwd: REPO,
    env: { ...process.env, TMPDIR: privateTmp(runPath) },
    stdio: stage ? ["pipe", "pipe", "pipe", "pipe"] : "pipe",
  });
  const result = new Promise<Ran & { signal: NodeJS.Signals | null }>((resolve, reject) => {
    const out: Buffer[] = [];
    const err: Buffer[] = [];
    child.stdout.on("data", (b: Buffer) => out.push(b));
    child.stderr.on("data", (b: Buffer) => err.push(b));
    child.on("error", reject);
    child.on("close", (code, signal) =>
      resolve({ code: code ?? -1, signal, out: lines(Buffer.concat(out).toString("utf8")), err: lines(Buffer.concat(err).toString("utf8")) }),
    );
  });
  return { child, result };
}

function spawnReport(runPath: string, lang: Lang): Promise<Ran> {
  return startReport(runPath, lang).result;
}

/** Never leave a gated child alive, including if a mutation bypasses the selected stage. */
function pausedReport(runPath: string, lang: Lang, stage: "link" | "unlink") {
  const { child, result } = startReport(runPath, lang, stage);
  const ready = new Promise<void>((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error(`Timed out before ${stage}`)), 15000);
    child.stdio[3]!.once("data", () => {
      clearTimeout(timeout);
      resolve();
    });
    result.then(({ code, err }) => {
      clearTimeout(timeout);
      reject(new Error(`Reporter exited before ${stage} (${code}): ${err.join("\n")}`));
    }, reject);
  });
  return {
    ready,
    pid: child.pid,
    release() {
      child.stdin.end(Buffer.from([1]));
      return result;
    },
    stop() {
      if (child.exitCode === null && child.signalCode === null) child.kill("SIGKILL");
      return result;
    },
  };
}

/** The CLI in-process with injected file operations (the `writeFs` seam). */
async function seamReport(runPath: string, lang: Lang, writeFs: Partial<WriteFs>): Promise<Ran> {
  const out: string[] = [];
  const err: string[] = [];
  vi.stubEnv("TMPDIR", privateTmp(runPath));
  try {
    const code = await runCli(["report", runPath, "--format", "csv", "--lang", lang], { out: (t) => out.push(...lines(t)), err: (t) => err.push(...lines(t)) }, { writeFs });
    return { code, out, err };
  } finally {
    vi.unstubAllEnvs();
  }
}

/** Markers must be absent from the console and from every file in the run folder except `run.json`. */
function expectMarkersAbsent(ran: Ran, dir: string, markers: string[]): void {
  const hits = [
    ...searchBuffer("stdout", Buffer.from(ran.out.join("\n"), "utf8"), markers),
    ...searchBuffer("stderr", Buffer.from(ran.err.join("\n"), "utf8"), markers),
  ];
  const walk = (d: string): void => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const p = join(d, e.name);
      if (e.isDirectory()) walk(p);
      else if (e.isFile() && p !== join(dir, "run.json")) hits.push(...searchBuffer(p.slice(dir.length + 1), fs.readFileSync(p), markers));
    }
  };
  walk(dir);
  expect(hits.map(describeHit)).toEqual([]);
}

function expectEmptyEvidence(dir: string): void {
  const st = fs.lstatSync(join(dir, "evidence"));
  expect(st.isSymbolicLink()).toBe(false);
  expect(st.isDirectory()).toBe(true);
  expect(fs.readdirSync(join(dir, "evidence"))).toEqual([]);
}

/** An accepted run: exit 0, the fixed lines, `grid.csv` equal to the expected rows, every cell quoted. */
async function expectPublished(run: Any, lang: Lang, letters: Letters, markers: string[]): Promise<string[][]> {
  const { run: dir } = scratch();
  const runPath = writeRun(dir, run);
  const ran = await spawnReport(runPath, lang);
  expect(ran.err).toEqual([]);
  expect(ran.code).toBe(0);
  expect(ran.out).toEqual([WRITE_MESSAGES.published("grid.csv"), `Run file: ${runPath}`]);
  const parsed = parseCsv(fs.readFileSync(join(dir, "grid.csv")));
  expect(parsed.allQuoted).toBe(true);
  expect(parsed.rows).toEqual(expectedRows(run, lang, letters));
  expectEmptyEvidence(dir);
  expect(fs.readdirSync(dir).sort()).toEqual(["evidence", "grid.csv", "run.json"]);
  expectMarkersAbsent(ran, dir, markers);
  return parsed.rows;
}

/** A refused run: exit 2, exactly the fixed message, nothing written or changed in or outside the run folder. */
async function expectRefused(prepare: (dir: string) => string, lang: Lang, message: string, markers: string[]): Promise<void> {
  const { root, run: dir } = scratch();
  const runPath = prepare(dir);
  const before = snapshot(root);
  const ran = await spawnReport(runPath, lang);
  expect(ran.code).toBe(2);
  expect(ran.out).toEqual([]);
  expect(ran.err).toEqual([message]);
  expect(snapshot(root)).toEqual(before);
  expectMarkersAbsent(ran, dir, markers);
}

// ---------------------------------------------------------------------------
// Rows
// ---------------------------------------------------------------------------

describe("M4 grid.csv privacy rows (qx248 to qx258)", () => {
  describe("qx248 (R5): file references and the evidence/ output state are refused, nothing written in or outside the folder", () => {
    const refs: [string, (run: Any, m: string) => void][] = [
      ["evidence[].file ../outside", (r, m) => (r.observations[0].evidence[0].file = `../outside-${m}`)],
      ["evidence[].file /abs", (r, m) => (r.observations[0].evidence[0].file = `/abs/${m}`)],
      ["evidence[].file evidence/link", (r, m) => (r.observations[1].evidence[0].file = `evidence/${m}`)],
      ["evidence[].file http://", (r, m) => (r.observations[2].evidence[0].file = `http://${m}.example/x`)],
      ["a non-empty evidenceFiles", (r, m) => (r.evidenceFiles = [{ path: `evidence/${m}.png`, sha256: "a".repeat(64) }])],
    ];
    for (const [i, [name, apply]] of refs.entries()) {
      for (const lang of LANGS_BOTH) {
        it(`qx248-f${i + 1} ${name} (${lang})`, async () => {
          const m = `qx248-f${i + 1}-${lang}`;
          const run = buildRun(baseSpec(m));
          apply(run, m);
          assertSchemaValid(run);
          await expectRefused((d) => writeRun(d, run), lang, REFUSAL_MESSAGES.file_reference, [m]);
        });
      }
    }
    const states: [string, (dir: string) => void][] = [
      ["evidence/ is a symlink", (d) => (fs.mkdirSync(join(d, "..", "elsewhere")), fs.symlinkSync(join(d, "..", "elsewhere"), join(d, "evidence")))],
      ["evidence/ is a file", (d) => fs.writeFileSync(join(d, "evidence"), "a file")],
      ["evidence/ is a non-empty directory", (d) => (fs.mkdirSync(join(d, "evidence")), fs.writeFileSync(join(d, "evidence", "kept.txt"), "kept"))],
    ];
    for (const [i, [name, make]] of states.entries()) {
      for (const lang of LANGS_BOTH) {
        it(`qx248-s${i + 1} ${name} (${lang})`, async () => {
          const m = `qx248-s${i + 1}-${lang}`;
          const run = buildRun(baseSpec(m));
          assertAccepted(run);
          await expectRefused((d) => (make(d), writeRun(d, run)), lang, REFUSAL_MESSAGES.evidence_unusable, [m]);
        });
      }
    }
  });

  describe("qx249 (R8): formula first characters get one leading quote; ids at their pattern edges; ordinary values unchanged", () => {
    for (const lang of LANGS_BOTH) {
      it(`qx249 (${lang})`, async () => {
        const m = `qx249-${lang}`;
        const spec: Spec = {
          pages: [{ id: "0", states: ["9-._"] }, { id: "Za.b_c-" }, { id: "p" }],
          // spec 8.4, no process: 1.1 C, NC, NA; 1.2 NT, NT, C.
          status: {
            "1.1": { "0": "passed", "Za.b_c-": "failed", p: "not_applicable" },
            "1.2": { "0": "not_tested", "Za.b_c-": "needs_review", p: "passed" },
          },
          marker: m,
          statements: {
            pagesExamined: ["=SUM(1+1)", "+33 1", "-x", "@home", "\tTab", "\rCR", "0", "Za.b_c-", 'Say "hi"\nnext line', "a=b", "'already"],
            testsForReview: [{ test: tests("1.2")[1]!, targetId: "Za.b_c-/initial", reason: "judgment_required" }],
            testsNotTested: [{ test: tests("1.1")[0]!, targetId: "0/9-._", reason: "scope_unreadable" }],
            targetsNotExamined: [{ targetId: "p/initial", reason: "expect_already_met" }],
          },
        };
        const run = buildRun(spec);
        assertAccepted(run);
        const rows = await expectPublished(run, lang, { "1.1": ["C", "NC", "NA"], "1.2": ["NT", "NT", "C"] }, [m]);
        // Stated from the fixture: each formula value carries exactly one leading quote, the others are unchanged.
        const pageCells = rows.filter((r) => r[0] === FIXED_TEXT.pageExamined[lang]).map((r) => r[1]);
        expect(pageCells).toEqual(["'=SUM(1+1)", "'+33 1", "'-x", "'@home", "'\tTab", "'\rCR", "0", "Za.b_c-", 'Say "hi"\nnext line', "a=b", "'already"]);
        expect(rows.find((r) => r[0] === "Critères")).toEqual(["Critères", "Éléments transverses", "0", "Za.b_c-", "p"]);
      });
    }
  });

  describe("qx250 (R10): failures before publishing publish nothing; only its own partial file is ever removed", () => {
    const eio = (): never => {
      throw Object.assign(new Error("injected"), { code: "EIO" });
    };
    const OTHER = Buffer.from("another reporter's output\r\n");
    type Case = { name: string; fs: (state: { ino?: bigint }) => Partial<WriteFs>; eexist?: true };
    const cases: Case[] = [
      { name: "write", fs: () => ({ write: eio }) },
      { name: "fsync", fs: () => ({ fsync: eio }) },
      { name: "link EIO", fs: () => ({ link: eio }) },
      {
        name: "link EEXIST (another reporter's output placed first)",
        eexist: true,
        fs: (state) => ({
          link: (a, b) => {
            fs.writeFileSync(b, OTHER);
            state.ino = inodeOf(b);
            fs.linkSync(a, b);
          },
        }),
      },
    ];
    for (const c of cases) {
      for (const unlinkFails of [false, true]) {
        for (const lang of LANGS_BOTH) {
          it(`qx250 ${c.name}${unlinkFails ? ", and its cleanup unlink fails" : ""} (${lang})`, async () => {
            const m = `qx250-${lang}`;
            const run = buildRun(baseSpec(m));
            assertAccepted(run);
            const { root, run: dir } = scratch();
            const runPath = writeRun(dir, run);
            const outside = outsideRun(root);
            const state: { ino?: bigint } = {};
            const ran = await seamReport(runPath, lang, { ...c.fs(state), ...(unlinkFails ? { unlink: eio } : {}) });
            expect(ran.code).toBe(c.eexist ? 2 : 4);
            expect(ran.out).toEqual([]);
            const head = c.eexist ? REFUSAL_MESSAGES.output_exists_at_publish : WRITE_MESSAGES.writeFailed("grid.csv");
            const expected = [head, WRITE_MESSAGES.evidenceLeft, ...(unlinkFails ? [WRITE_MESSAGES.partialLeftOver("grid.csv")] : [])];
            expect([...ran.err].sort()).toEqual([...expected].sort());
            expect(ran.err.join("\n")).toContain("published nothing");
            const partials = fs.readdirSync(dir).filter((n) => PARTIAL.test(n));
            expect(partials.length).toBe(unlinkFails ? 1 : 0);
            expect(fs.readdirSync(dir).sort()).toEqual(
              ["run.json", "evidence", ...partials, ...(c.eexist ? ["grid.csv"] : [])].sort(),
            );
            if (c.eexist) {
              expect(fs.readFileSync(join(dir, "grid.csv")).equals(OTHER)).toBe(true);
              expect(inodeOf(join(dir, "grid.csv"))).toBe(state.ino);
            } else {
              expect(fs.existsSync(join(dir, "grid.csv"))).toBe(false);
            }
            expectEmptyEvidence(dir);
            expect(outsideRun(root)).toEqual(outside);
            expectMarkersAbsent(ran, dir, [m]);
          });
        }
      }
    }
    for (const lang of LANGS_BOTH) {
      for (const stage of ["link", "unlink"] as const) {
        it(`qx250-k killed before ${stage}: the next reporter counts matching names without touching them (${lang})`, async () => {
          const m = `qx250-k-${lang}`;
          const run = buildRun(baseSpec(m));
          assertAccepted(run);
          const { root, run: dir } = scratch();
          const runPath = writeRun(dir, run);
          const outside = outsideRun(root);
          const lookalikes = [".rgaa-assist-x.partial", ".notes.partial-archive"];
          for (const n of lookalikes) fs.writeFileSync(join(dir, n), `kept ${n}`);
          const initial = snapshot(dir);
          const child = pausedReport(runPath, lang, stage);
          let killed;
          try {
            await child.ready;
          } finally {
            killed = await child.stop();
          }
          expect(killed.signal).toBe("SIGKILL");
          expectNoImages(root);
          expect(outsideRun(root)).toEqual(outside);
          expectMarkersAbsent(killed, dir, [m]);
          const partials = fs.readdirSync(dir).filter((n) => PARTIAL.test(n));
          expect(partials).toHaveLength(1);
          const name = partials[0]!;
          expect(name).toContain(`-${child.pid}-`);
          const partial = join(dir, name);
          const complete = fs.readFileSync(partial);
          expect(parseCsv(complete).rows).toEqual(expectedRows(run, lang, BASE_LETTERS));
          expectEmptyEvidence(dir);
          const before = snapshot(dir);
          for (const n of Object.keys(initial)) expect(before[n]).toBe(initial[n]);
          const grid = join(dir, "grid.csv");
          if (stage === "link") expect(before["grid.csv"]).toBeUndefined();
          else expect(before["grid.csv"]).toBe(before[name]);

          // Both output patterns count, including on an existing-output refusal.
          const html = `.rgaa-assist-report.html-4242-${"0f".repeat(16)}.partial`;
          fs.writeFileSync(join(dir, html), "another reporter");
          const kept = snapshot(dir);
          const ran = await spawnReport(runPath, lang);
          if (stage === "link") {
            expect(ran.code).toBe(0);
            expect(ran.err).toEqual([]);
            expect(ran.out).toEqual([matchingPartials(2), WRITE_MESSAGES.published("grid.csv"), `Run file: ${runPath}`]);
            expect(fs.readFileSync(grid).equals(complete)).toBe(true);
            expect(inodeOf(grid)).not.toBe(inodeOf(partial));
            const { "grid.csv": published, ...remaining } = snapshot(dir);
            expect(published).toBeDefined();
            expect(remaining).toEqual(kept);
          } else {
            expect(ran.code).toBe(2);
            expect(ran.out).toEqual([]);
            expect(ran.err).toEqual([matchingPartials(2), REFUSAL_MESSAGES.output_exists]);
            expect(snapshot(dir)).toEqual(kept);
          }
          expect(outsideRun(root)).toEqual(outside);
          expectMarkersAbsent(ran, dir, [m]);
        });
      }
    }
  });

  describe("qx251 (R14, CSV parts): an existing grid.csv is refused and left unchanged; report.html is never touched; two reporters, one publishes", () => {
    const existing: [string, (dir: string) => void][] = [
      ["a file", (d) => fs.writeFileSync(join(d, "grid.csv"), "earlier")],
      ["a symlink", (d) => fs.symlinkSync("run.json", join(d, "grid.csv"))],
      ["a dangling symlink", (d) => fs.symlinkSync("nowhere", join(d, "grid.csv"))],
      ["a directory", (d) => fs.mkdirSync(join(d, "grid.csv"))],
    ];
    for (const [name, make] of existing) {
      for (const lang of LANGS_BOTH) {
        it(`qx251 grid.csv exists as ${name} (${lang})`, async () => {
          const m = `qx251-${lang}`;
          const run = buildRun(baseSpec(m));
          assertAccepted(run);
          await expectRefused((d) => (make(d), writeRun(d, run)), lang, REFUSAL_MESSAGES.output_exists, [m]);
        });
      }
    }
    for (const lang of LANGS_BOTH) {
      it(`qx251 report.html exists: grid.csv is written, report.html untouched (${lang})`, async () => {
        const m = `qx251-h-${lang}`;
        const run = buildRun(baseSpec(m));
        assertAccepted(run);
        const { run: dir } = scratch();
        const runPath = writeRun(dir, run);
        fs.writeFileSync(join(dir, "report.html"), "<p>earlier</p>");
        const before = snapshot(dir)["report.html"];
        const ran = await spawnReport(runPath, lang);
        expect(ran.code).toBe(0);
        expectEmptyEvidence(dir);
        expect(snapshot(dir)["report.html"]).toBe(before);
        expect(parseCsv(fs.readFileSync(join(dir, "grid.csv"))).rows).toEqual(expectedRows(run, lang, BASE_LETTERS));
        expectMarkersAbsent(ran, dir, [m]);
      });
      it(`qx251 two reporters started together: exactly one publishes, the other refuses, no partial file remains (${lang})`, async () => {
        const m = `qx251-r-${lang}`;
        const run = buildRun(baseSpec(m));
        assertAccepted(run);
        const { root, run: dir } = scratch();
        const runPath = writeRun(dir, run);
        // Force both through the output-name and evidence checks before either
        // links. Different languages make the contenders distinguishable by bytes.
        const first = pausedReport(runPath, lang, "link");
        const otherLang = lang === "en" ? "fr" : "en";
        const second = pausedReport(runPath, otherLang, "link");
        try {
          await Promise.all([first.ready, second.ready]);
          expectNoImages(root);
          const partials = fs.readdirSync(dir).filter((n) => PARTIAL.test(n));
          expect(partials).toHaveLength(2);
          const grid = join(dir, "grid.csv");
          expect(fs.readdirSync(dir)).not.toContain("grid.csv");
          const winningName = partials.find((n) => n.includes(`-${first.pid}-`));
          expect(winningName).toBeDefined();
          const inode = inodeOf(join(dir, winningName!));
          const winner = await first.release();
          expect(winner.code).toBe(0);
          expect(winner.err).toEqual([]);
          const published = [WRITE_MESSAGES.published("grid.csv"), `Run file: ${runPath}`];
          expect([published, [matchingPartials(1), ...published]]).toContainEqual(winner.out);
          expect(inodeOf(grid)).toBe(inode);
          const bytes = fs.readFileSync(grid);
          expect(parseCsv(bytes).rows).toEqual(expectedRows(run, lang, BASE_LETTERS));
          const remaining = fs.readdirSync(dir).filter((n) => PARTIAL.test(n));
          expect(remaining).toHaveLength(1);
          expect(remaining[0]).toContain(`-${second.pid}-`);
          const pending = fs.readFileSync(join(dir, remaining[0]!));
          expect(parseCsv(pending).rows).toEqual(expectedRows(run, otherLang, BASE_LETTERS));
          expect(pending.equals(bytes)).toBe(false);

          const loser = await second.release();
          expect(loser.code).toBe(2);
          expect(loser.out).toEqual([]);
          // Either reporter can win mkdir and either can see the other's temporary name.
          const core = loser.err.filter((l) => l !== matchingPartials(1) && l !== WRITE_MESSAGES.evidenceLeft);
          expect(core).toEqual([REFUSAL_MESSAGES.output_exists_at_publish]);
          expect(new Set(loser.err).size).toBe(loser.err.length);
          expect(inodeOf(grid)).toBe(inode);
          expect(fs.readFileSync(grid).equals(bytes)).toBe(true);
          expect(fs.lstatSync(grid).nlink).toBe(1);
          expect(fs.readdirSync(dir).sort()).toEqual(["evidence", "grid.csv", "run.json"]);
          expectEmptyEvidence(dir);
          for (const result of [winner, loser]) expectMarkersAbsent(result, dir, [m]);
        } finally {
          await Promise.all([first.stop(), second.stop()]);
        }
      });
    }
  });

  describe("qx252 (R15): publishing succeeded and the partial name's unlink failed: exit 0, the fixed notice, a complete output", () => {
    for (const lang of LANGS_BOTH) {
      it(`qx252 (${lang})`, async () => {
        const m = `qx252-${lang}`;
        const run = buildRun(baseSpec(m));
        assertAccepted(run);
        const { run: dir } = scratch();
        const runPath = writeRun(dir, run);
        const ran = await seamReport(runPath, lang, {
          unlink: () => {
            throw Object.assign(new Error("injected"), { code: "EPERM" });
          },
        });
        expect(ran.code).toBe(0);
        expect(ran.err).toEqual([]);
        expect(ran.out).toEqual([WRITE_MESSAGES.cleanupFailedAfterPublish("grid.csv"), `Run file: ${runPath}`]);
        const parsed = parseCsv(fs.readFileSync(join(dir, "grid.csv")));
        expect(parsed.allQuoted).toBe(true);
        expect(parsed.rows).toEqual(expectedRows(run, lang, BASE_LETTERS));
        const partials = fs.readdirSync(dir).filter((n) => PARTIAL.test(n));
        expect(partials.length).toBe(1);
        const partial = join(dir, partials[0]!);
        const grid = join(dir, "grid.csv");
        expect(inodeOf(partial)).toBe(inodeOf(grid));
        expect(fs.readFileSync(partial).equals(fs.readFileSync(grid))).toBe(true);
        const { run: clean } = scratch();
        const reference = await spawnReport(writeRun(clean, run), lang);
        expect(reference.code).toBe(0);
        expect(reference.err).toEqual([]);
        expectEmptyEvidence(clean);
        expectMarkersAbsent(reference, clean, [m]);
        expect(fs.readFileSync(grid).equals(fs.readFileSync(join(clean, "grid.csv")))).toBe(true);
        expectEmptyEvidence(dir);
        expectMarkersAbsent(ran, dir, [m]);
      });
    }
  });

  describe("qx253 (R17): runs that are not schema-valid are refused, nothing written, no evidence/", () => {
    const cases: [string, (r: Any, m: string) => void][] = [
      ["a missing required field (manifest)", (r) => delete r.manifest],
      ["a wrong type (testsDecided as text)", (r, m) => (r.statements.covered.testsDecided = m)],
      ["a javascript: sample URL", (r, m) => (r.sample.pages[0].url = `javascript:alert('${m}')`)],
      ["an id breaking its pattern", (r, m) => (r.targets[0].targetId = `<b>${m}</b>/initial`)],
    ];
    for (const [i, [name, apply]] of cases.entries()) {
      for (const lang of LANGS_BOTH) {
        it(`qx253-${i + 1} ${name} (${lang})`, async () => {
          const m = `qx253-${i + 1}-${lang}`;
          const run = buildRun(baseSpec(m));
          apply(run, m);
          expect(RunFileSchema.safeParse(run).success, "a refusal fixture of R17 is not schema-valid").toBe(false);
          await expectRefused((d) => writeRun(d, run), lang, REFUSAL_MESSAGES.run_schema_invalid, [m]);
        });
      }
    }
  });

  describe("qx253-u: JSON-escaped lone surrogates are refused before output checks", () => {
    for (const lang of LANGS_BOTH) {
      for (const field of ["value", "key"]) {
        it(`qx253-u invalid Unicode in a ${field} (${lang})`, async () => {
          const m = `qx253-u-${lang}`;
          const run = buildRun(baseSpec(m));
          if (field === "value") run.statements.covered.pagesExamined = ["x\ud800y"];
          else run.observations[0].options = { ["x\udc00y"]: true };
          assertAccepted(run);
          await expectRefused((d) => writeRun(d, run), lang, "The run file contains invalid Unicode. Nothing was written.", [m]);
        });
      }
    }
  });

  describe("qx254 (R18): a ruleset id, version or source commit that differs from the catalogue's is refused; its marker shown nowhere", () => {
    const cases: [string, (r: Any, m: string) => void][] = [
      ["statements ruleset id", (r, m) => (r.statements.covered.ruleset.id = `rgaa-4.1.2 ${m}`)],
      ["statements ruleset version", (r, m) => (r.statements.covered.ruleset.version = `4.1.2-${m}`)],
      ["manifest.rulesets[] id", (r, m) => (r.manifest.rulesets[0].id = `=${m}`)],
      ["manifest.rulesets[] version", (r, m) => (r.manifest.rulesets[0].version = `${m}`)],
      ["manifest.rulesets[] sourceCommit (G6 a)", (r, m) => (r.manifest.rulesets[0].sourceCommit = `${SOURCE_COMMIT} ${m}`)],
      ["reduced[].ruleset", (r, m) => (r.reduced[0].ruleset = `rgaa-${m}`)],
      ["findings[].ruleset", (r, m) => (r.findings[0].ruleset = `<b>${m}</b>`)],
    ];
    for (const [i, [name, apply]] of cases.entries()) {
      for (const lang of LANGS_BOTH) {
        it(`qx254-${i + 1} ${name} (${lang})`, async () => {
          const m = `qx254-${i + 1}-${lang}`;
          const run = buildRun(baseSpec(`qx254-base-${lang}`));
          apply(run, m);
          assertSchemaValid(run);
          await expectRefused((d) => writeRun(d, run), lang, REFUSAL_MESSAGES.ruleset_mismatch, [m, `qx254-base-${lang}`]);
        });
      }
    }
  });

  describe("qx255 (R19): every catalogue criterion once, in official order, its title after G5, none starting with a formula character", () => {
    it("the harness's catalogue holds 106 criteria", () => {
      expect(CATALOGUE.length).toBe(106);
      for (const c of CATALOGUE) expect(FORMULA_FIRST.test(`${c.id} ${titleAfterG5(c.title)}`)).toBe(false);
    });
    for (const lang of LANGS_BOTH) {
      it(`qx255 (${lang})`, async () => {
        const m = `qx255-${lang}`;
        const run = buildRun(baseSpec(m));
        assertAccepted(run);
        const rows = await expectPublished(run, lang, BASE_LETTERS, [m]);
        const header = rows.findIndex((r) => r[0] === "Critères");
        const criterionRows = rows.slice(header + 1);
        expect(criterionRows.length).toBe(106);
        expect(criterionRows.map((r) => r[0]!.slice(0, r[0]!.indexOf(" ")))).toEqual(CATALOGUE.map((c) => c.id));
        for (const [i, c] of CATALOGUE.entries()) {
          const cell = criterionRows[i]![0]!;
          expect(cell).toBe(`${c.id} ${titleAfterG5(c.title)}`);
          expect(FORMULA_FIRST.test(cell)).toBe(false);
          expect(cell).not.toMatch(/\]\(#/);
        }
      });
    }
  });

  describe("qx256 (R20): the three statements in full, in run order, with reason codes and labels, None rows, both languages", () => {
    const t1 = tests("1.1");
    const t2 = tests("1.2");
    const sets: [string, NonNullable<Spec["statements"]>][] = [
      [
        "several",
        {
          pagesExamined: ["pay", "home", "contact"],
          testsDecided: 7,
          testsForReview: [
            { test: t2[2]!, targetId: "contact/initial", reason: "judgment_required" },
            { test: t1[0]!, targetId: "home/menu", reason: "not_enabled" },
            { test: t2[0]!, targetId: "home/initial", reason: "assistive_tech_required" },
          ],
          testsNotTested: [
            { test: t1[3]!, targetId: "pay/initial", reason: "scope_unreadable" },
            { test: t1[1]!, targetId: "home/initial", reason: "check_error" },
          ],
          targetsNotExamined: [
            { targetId: "pay/initial", reason: "target_not_established" },
            { targetId: "home/menu", reason: "expect_already_met" },
          ],
        },
      ],
      [
        "one",
        {
          pagesExamined: ["home"],
          testsDecided: 1,
          testsForReview: [{ test: t1[0]!, targetId: "home/initial", reason: "cannot_tell" }],
          testsNotTested: [{ test: t2[1]!, targetId: "contact/initial", reason: "missing_observation" }],
          targetsNotExamined: [{ targetId: "pay/initial", reason: "target_not_established" }],
        },
      ],
      ["none", { pagesExamined: ["home", "contact", "pay"], testsDecided: 0, testsForReview: [], testsNotTested: [], targetsNotExamined: [] }],
    ];
    for (const lang of LANGS_BOTH) {
      it(`qx256-large 150000 valid covered targets, all preserved (${lang})`, async () => {
        const m = `qx256-large-${lang}`;
        const run = buildRun(baseSpec(m));
        run.statements.covered.targetsExamined = Array(150000).fill("home/menu");
        assertAccepted(run);
        await expectPublished(run, lang, BASE_LETTERS, [m]);
      });
      for (const literal of [false, true]) {
        it(`qx256-empty empty covered lists versus literal page text (${lang}, literal=${literal})`, async () => {
          const m = `qx256-empty-${lang}`;
          const run = buildRun(baseSpec(m));
          const value = lang === "en" ? "None" : "Néant";
          run.statements.covered.pagesExamined = literal ? [value] : [];
          run.statements.covered.targetsExamined = [];
          assertAccepted(run);
          const rows = await expectPublished(run, lang, BASE_LETTERS, [m]);
          const page = FIXED_TEXT.pageExamined[lang];
          expect(rows.filter(([k]) => k === page)).toEqual(literal ? [[page, value]] : []);
          expect(rows.filter(([k]) => k === FIXED_TEXT.targetExamined[lang])).toEqual([]);
        });
      }
    }
    for (const [name, statements] of sets) {
      for (const lang of LANGS_BOTH) {
        it(`qx256 ${name} (${lang})`, async () => {
          const m = `qx256-${name}-${lang}`;
          const run = buildRun({ ...baseSpec(m), statements });
          assertAccepted(run);
          const rows = await expectPublished(run, lang, BASE_LETTERS, [m]);
          const none = FIXED_TEXT.none[lang];
          const noneRows = rows.filter((r) => r.length === 2 && r[1] === none).length;
          expect(noneRows).toBe(name === "none" ? 3 : 0);
        });
      }
    }
  });

  describe("qx257 (R22): runs breaking C1 to C8 are refused naming the first failing rule; the harness's checker agrees", () => {
    const pick = (list: Any[], pred: (e: Any) => boolean): Any => {
      const e = list.find(pred);
      if (e === undefined) throw new Error("fixture: no such entry");
      return e;
    };
    const without = (list: Any[], pred: (e: Any) => boolean): Any[] => {
      const out = list.filter((e) => !pred(e));
      if (out.length === list.length) throw new Error("fixture: nothing removed");
      return out;
    };
    const L1 = (r: Any) => r.reduced[0].criterionOnTarget as Any[];
    const L2 = (r: Any) => r.reduced[0].criterionOnPage as Any[];
    const L3 = (r: Any) => r.reduced[0].criterionOnPageInProcess as Any[];
    const t11 = tests("1.1");
    const cases: [string, Rule, (r: Any) => void][] = [
      ["C1 a finding's test not in the catalogue", "C1", (r) => (r.findings[0].test = "1.1.99")],
      ["C1 a level-3 criterion not in the catalogue", "C1", (r) => (L3(r)[0]!.criterion = "99.1")],
      ["C1 a statements test not in the catalogue", "C1", (r) => (r.statements.notCovered.testsForReview[0].test = "13.99.1")],
      ["C2 a duplicate targets record", "C2", (r) => r.targets.push(clone(r.targets[1]))],
      ["C2 a duplicate level-1 entry", "C2", (r) => L1(r).push(clone(L1(r)[0]!))],
      ["C2 a duplicate level-2 entry", "C2", (r) => L2(r).push(clone(L2(r)[0]!))],
      ["C2 a duplicate level-3 entry", "C2", (r) => L3(r).push(clone(L3(r)[0]!))],
      ["C2 a duplicate finding", "C2", (r) => r.findings.push(clone(r.findings[0]))],
      ["C2 a duplicate observation id", "C2", (r) => r.observations.push(clone(r.observations[0]))],
      ["C2 an empty reduced array", "C2", (r) => (r.reduced = [])],
      [
        "C2 two reduced entries for the catalogue ruleset with disjoint records",
        "C2",
        (r) => {
          const whole = r.reduced[0];
          const part = (keep: (c: string) => boolean): Any => ({
            ruleset: whole.ruleset,
            criterionOnTarget: whole.criterionOnTarget.filter((e: Any) => keep(e.criterion)),
            criterionOnPage: whole.criterionOnPage.filter((e: Any) => keep(e.criterion)),
            criterionOnPageInProcess: whole.criterionOnPageInProcess.filter((e: Any) => keep(e.criterion)),
            criterionOnSample: whole.criterionOnSample.filter((e: Any) => keep(e.criterion)),
          });
          r.reduced = [part((c) => c === "1.1"), part((c) => c !== "1.1")];
        },
      ],
      ["C3 a level-2 targets entry of another page (also C8)", "C3", (r) => pick(L2(r), (e) => e.criterion === "1.1" && e.pageId === "contact").targets.push("home/initial")],
      ["C3 a target id with no targets record (also C8)", "C3", (r) => (r.targets = without(r.targets, (t) => t.targetId === "pay/initial"))],
      ["C4 a level-1 test of another criterion", "C4", (r) => pick(L1(r), (e) => e.criterion === "1.1" && e.targetId === "home/initial").tests.push(tests("1.2")[0]!)],
      ["C5 a finding linking an observation on another target", "C5", (r) => (pick(r.findings, (f) => f.targetId === "home/initial").observations = [obsId("contact/initial")])],
      ["C5 a finding linking a missing observation id", "C5", (r) => (pick(r.findings, (f) => f.targetId === "pay/initial").observations = ["obs-missing"])],
      ["C6 a level-3 pages id that is neither a sample page nor a declared step (also C8)", "C6", (r) => pick(L3(r), (e) => e.criterion === "1.2" && e.pageId === "home").pages.push("nowhere")],
      ["C7 a finding with no level-1 entry", "C7", (r) => r.findings.push({ ...clone(r.findings[0]), test: tests("1.4")[0]! })],
      ["C7 a level-1 test with no finding", "C7", (r) => (r.findings = without(r.findings, (f) => f.test === t11[0] && f.targetId === "home/initial"))],
      [
        "C7 a level-2 target with no level-1 entry",
        "C7",
        (r) => {
          r.reduced[0].criterionOnTarget = without(L1(r), (e) => e.criterion === "1.1" && e.targetId === "contact/initial");
          r.findings = without(r.findings, (f) => t11.includes(f.test) && f.targetId === "contact/initial");
        },
      ],
      [
        "C7 a level-1 entry outside its level-2 entry (the level-2 entry is missing)",
        "C7",
        (r) => {
          r.reduced[0].criterionOnPage = without(L2(r), (e) => e.criterion === "1.2" && e.pageId === "home");
          r.reduced[0].criterionOnPageInProcess = without(L3(r), (e) => e.criterion === "1.2" && e.pageId === "home");
        },
      ],
      [
        "C7 a level-3 entry without its level-2 entry",
        "C7",
        (r) => {
          // Remove the lower chain too. Only the reverse level-3 to level-2 check can reject it.
          r.reduced[0].criterionOnPage = without(L2(r), (e) => e.criterion === "1.3" && e.pageId === "pay");
          r.reduced[0].criterionOnTarget = without(L1(r), (e) => e.criterion === "1.3" && e.targetId === "pay/initial");
          r.findings = without(r.findings, (f) => tests("1.3").includes(f.test) && f.targetId === "pay/initial");
        },
      ],
      ["C7 a level-2 entry without its level-3 entry", "C7", (r) => (r.reduced[0].criterionOnPageInProcess = without(L3(r), (e) => e.criterion === "1.3" && e.pageId === "pay"))],
      ["C8 a target for a state the page doesn't declare", "C8", (r) => r.targets.push({ ...clone(r.targets[0]), targetId: "home/ghost" })],
      [
        "C8 a declared target with no record",
        "C8",
        (r) => r.sample.pages[1].states.push({ id: "extra", steps: [{ click: "role=button" }], expect: { visible: "role=main" } }),
      ],
      [
        "C8 a level-2 targets list missing a declared target",
        "C8",
        (r) => {
          const l2 = pick(L2(r), (e) => e.criterion === "1.1" && e.pageId === "home");
          l2.targets = l2.targets.filter((t: string) => t !== "home/menu");
          r.reduced[0].criterionOnTarget = without(L1(r), (e) => e.criterion === "1.1" && e.targetId === "home/menu");
          r.findings = without(r.findings, (f) => t11.includes(f.test) && f.targetId === "home/menu");
        },
      ],
      ["C8 a level-3 entry citing a process that doesn't contain its page", "C8", (r) => (pick(L3(r), (e) => e.criterion === "1.1" && e.pageId === "home").processes = ["checkout"])],
      ["C8 level-3 pages that differ from the sample's", "C8", (r) => (pick(L3(r), (e) => e.criterion === "1.1" && e.pageId === "contact").pages = ["pay", "contact"])],
      ["C8 level-3 missingSteps that differ from the sample's", "C8", (r) => Object.assign(pick(L3(r), (e) => e.criterion === "1.2" && e.pageId === "pay"), { missingSteps: ["pay"], complete: false })],
      ["C1 a level-4 criterion not in the catalogue", "C1", (r) => (r.reduced[0].criterionOnSample[0].criterion = "99.1")],
      [
        "C3 a level-1 target omitted from its existing level-2 entry (also C7 and C8)",
        "C3",
        (r) => (pick(L2(r), (e) => e.criterion === "1.1" && e.pageId === "home").targets = ["home/initial"]),
      ],
      [
        "C8 a level-2 list in reverse target order",
        "C8",
        (r) => pick(L2(r), (e) => e.criterion === "1.1" && e.pageId === "home").targets.reverse(),
      ],
      [
        "C3 a missing final target after 150000 valid references in the statements",
        "C3",
        (r) => (r.statements.covered.targetsExamined = Array(150000).fill("home/menu").concat("home/missing")),
      ],
      [
        "C3 a missing final target after 150000 valid references at level 2",
        "C3",
        (r) => (pick(L2(r), (e) => e.criterion === "1.1" && e.pageId === "home").targets = Array(150000).fill("home/menu").concat("home/missing")),
      ],
    ];
    const MESSAGE: Record<Rule, string> = {
      C1: REFUSAL_MESSAGES.consistency_c1,
      C2: REFUSAL_MESSAGES.consistency_c2,
      C3: REFUSAL_MESSAGES.consistency_c3,
      C4: REFUSAL_MESSAGES.consistency_c4,
      C5: REFUSAL_MESSAGES.consistency_c5,
      C6: REFUSAL_MESSAGES.consistency_c6,
      C7: REFUSAL_MESSAGES.consistency_c7,
      C8: REFUSAL_MESSAGES.consistency_c8,
    };
    for (const [i, [name, rule, apply]] of cases.entries()) {
      const id = `qx257-${String(i + 1).padStart(2, "0")}`;
      for (const lang of LANGS_BOTH) {
        it(`${id} ${name}: refused as ${rule} (${lang})`, async () => {
          const m = `qx257-${i + 1}-${lang}`;
          const spec = baseSpec(m);
          // C1 to C8 apply to the statements too: the base list must stay consistent unless a case breaks it.
          const run = buildRun(spec);
          assertAccepted(run);
          const broken = clone(run);
          apply(broken);
          assertSchemaValid(broken);
          expect(firstFailingRule(broken, CATALOGUE), "the harness's checker agrees with the stated first rule").toBe(rule);
          await expectRefused((d) => writeRun(d, broken), lang, MESSAGE[rule], [m]);
        });
      }
    }
  });

  describe("qx258 (R23): a declared process step that is not a sample page is accepted; letters per page as the structure gives them", () => {
    for (const lang of LANGS_BOTH) {
      it(`qx258 (${lang})`, async () => {
        const m = `qx258-${lang}`;
        const spec = baseSpec(m, ["contact", "pay", "receipt"]);
        spec.sampleWarnings = [{ code: "process_step_not_in_pages", process: "checkout", step: "receipt" }];
        const run = buildRun(spec);
        assertAccepted(run);
        // The reducer lists the step in pages and missingSteps (stated by the design; checked as input, not as output).
        const l3 = run.reduced[0].criterionOnPageInProcess.find((e: Any) => e.criterion === "1.2" && e.pageId === "contact");
        expect(l3.pages).toEqual(["contact", "pay", "receipt"]);
        expect(l3.missingSteps).toEqual(["receipt"]);
        // Spec 8.4: the missing step enters as not_tested. 1.1 home C, contact and pay NC (failed wins);
        // 1.2 home NT, contact and pay NT (passed with not_tested); 1.3 home NA, contact and pay NT.
        await expectPublished(run, lang, { "1.1": ["C", "NC", "NC"], "1.2": ["NT", "NT", "NT"], "1.3": ["NA", "NT", "NT"] }, [m]);
      });
    }
  });
});
