/**
 * Post-build mode: the oracle comparison (design 4.2, 4.3). Run with
 * `pnpm test:privacy`. The original M3 rows now also check both M4 report files. `pnpm test` does not pick this file up
 * (it is not `*.test.ts`).
 *
 * Per row: the capture wrapper saw nothing and no image is in a searched
 * location; leak rows hold no marker in any searched place, raw, escaped or
 * by prefix; the run exits as the spec says and its `run.json` validates
 * against the run schema; every check the row names saved exactly the items
 * its fixture states, with each piece withheld exactly as `[redacted]`, masked
 * in place, or plain, the exact `redactions` of every item (scope items
 * included) and the fingerprint parts counted on item 0 (`expect-check.ts`);
 * plain pieces carry the exact expected text; differential pairs compare
 * fingerprints. The oracle states all of it from the fixture source
 * (`fixtures/*.ts`), never from the engine or from the saved output.
 *
 * Diagnostics name the prefix, form, file, byte offset, JSON pointer, check,
 * item and piece, and never the surrounding bytes. A failing run's folder is
 * kept, its path printed.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { chromium, type Browser, type Page } from "playwright";
import { checkAuditReports, mayAppearInHtml } from "./report-controls.ts";
import { makeReportPage } from "./report-html-oracle.ts";
import { ROWS } from "./fixtures/rows.ts";
import type { Row } from "./fixtures/types.ts";
import { execute, expectMet, finish, fingerprintsOf, observationsOf } from "./runner.ts";
import type { RunOutcome } from "./runner.ts";
import { describeHit, prefixOf, searchTree } from "./search.ts";
import type { Hit } from "./search.ts";
import { PROBE_ROWS } from "./fixtures/probe.ts";
import { leakAllowed, savedRunProblems } from "./expect-check.ts";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { allProviders } from "../../src/checks/index.ts";
import { runAudit } from "../../src/engine/index.ts";
import type { PrivacyProbe, ProbeEntry } from "../../src/engine/editable-context.ts";
import { serveFixture } from "../../src/engine/testing/index.ts";

/** ", check <id>" for a hit whose pointer is inside /observations/N, else "". */
function checkAt(runJson: unknown, pointer: string | undefined): string {
  const m = /^\/observations\/(\d+)\//.exec(pointer ?? "");
  const id = m === null ? undefined : observationsOf(runJson)[Number(m[1])]?.checkId;
  return id === undefined ? "" : `, check ${id}`;
}

/** The scanned root in words, for the image findings. */
function rootName(root: string): string {
  if (root === "run") return "the run folder (run)";
  if (root === "tmp") return "the run's own temp folder (tmp)";
  return `system temp entry ${root.replace(/^systmp\//, "")} (systmp)`;
}

/** Run-file permissions come from individual pointers. HTML placements
 * must independently pass checkAuditReports below, including all H2 checks. */
function allowedIn(row: Row, variant: string, h: Hit): boolean {
  const marker = row.markers[h.marker];
  if (h.file === "run/report.html") return mayAppearInHtml(row, variant, h.marker, h.form);
  if (marker === undefined || h.file !== "run/run.json" || h.pointer === undefined) return false;
  // A cut marker (a prefix hit) is matched by prefix: rows whose markers share a prefix (qx073) would otherwise report the allowed marker's own bytes for the others.
  return (row.oracle.allowIn ?? []).some(
    (a) => (h.form === "prefix" ? prefixOf(a.marker) === h.prefix : a.marker === marker) && (h.pointer as string).startsWith(a.pointerStartsWith),
  );
}

function problemsFor(row: Row, outcomes: RunOutcome[]): string[] {
  const problems: string[] = [];
  const { oracle } = row;
  for (const o of outcomes) {
    for (const c of o.captureCalls) problems.push(`${o.variant}: capture call ${c}`);
    for (const i of o.images) problems.push(`${o.variant}: image under ${rootName(i.root)}: ${i.file} (reason: ${i.reason})`);
  }
  // Every row: the exit code, a run file that validates, the layout of every named check, the probe's reach.
  problems.push(...savedRunProblems(row, outcomes));

  if (oracle.saved.kind === "fingerprints") {
    const [a, b] = outcomes.map((o) => fingerprintsOf(o.runJson, oracle.checks));
    if (a === undefined || b === undefined || a.length === 0 || b.length === 0) {
      problems.push("a variant has no fault fingerprint to compare (not reached)");
    } else {
      const same = JSON.stringify(a) === JSON.stringify(b);
      if (oracle.saved.relation === "identical" && !same) problems.push("fingerprints differ across the pair");
      if (oracle.saved.relation === "differ" && same) problems.push("fingerprints are identical across the pair (the test cannot fail)");
    }
    if (row.role === "pair" && oracle.saved.relation === "identical") {
      for (const o of outcomes) for (const h of o.hits) problems.push(`${o.variant}: ${describeHit(h)}`);
    }
    return problems;
  }

  const expectedAbsent = row.role === "leak" || oracle.saved.kind === "redacted" || oracle.saved.kind === "none";
  for (const o of outcomes) {
    // Allowed leaks name the element and the piece (design line 91); every other occurrence fails.
    if (expectedAbsent) {
      for (const h of o.hits.filter((x) => !leakAllowed(o.runJson, x.pointer, oracle.allowLeak ?? []) && !allowedIn(row, o.variant, x))) {
        problems.push(`${o.variant}: LEAK marker found: ${describeHit(h)}${checkAt(o.runJson, h.pointer)}`);
      }
    }
    const obs = observationsOf(o.runJson).filter((x) => oracle.checks.includes(x.checkId));
    if (oracle.saved.kind === "text") {
      // Each expected piece is matched in that piece of that check only (a marker elsewhere never counts).
      for (const e of oracle.expect ?? []) {
        if (!expectMet(o.runJson, e)) problems.push(`${o.variant}: control lost plain text: ${e.piece} of ${e.check}`);
      }
    }
    for (const token of oracle.forbiddenInSnippets ?? []) {
      const re = new RegExp(`\\b${token}\\b`);
      if (obs.some((x) => x.evidence.some((e) => e.snippet !== undefined && re.test(e.snippet)))) problems.push(`${o.variant}: the name "${token}" is in a saved snippet`);
    }
  }
  return problems;
}

let reportBrowser: Browser;
let reportPage: Page;
beforeAll(async () => {
  reportBrowser = await chromium.launch();
  reportPage = await makeReportPage(reportBrowser);
});
afterAll(async () => { await reportBrowser?.close(); });

describe.each(ROWS.map((r) => [r.id, r] as const))("privacy row %s", (_id, row) => {
  it(row.title, async () => {
    const outcomes: RunOutcome[] = [];
    // A row that throws counts as failed: its folders are kept (and named), like a row with problems.
    let failed = true;
    let problems: string[] = [];
    try {
      for (const variant of row.variants) outcomes.push(await execute(row, variant));
      problems = problemsFor(row, outcomes);
      for (const outcome of outcomes) await checkAuditReports(reportPage, row, outcome);
      failed = problems.length > 0;
    } finally {
      for (const o of outcomes) finish(o, failed);
    }
    expect(problems, `row ${row.id}: ${row.oracle.allowed}`).toEqual([]);
  }, 180_000);
});

// PROBE CHECK (design 4.2). `runAudit` takes the in-memory `privacyProbe`; nothing from it is written to disk. Per
// row (fixtures/probe.ts): reach (the probe saw the node with the expected `data-probe` key, with the expected piece
// kinds, verdict and count) and a negative check (on protected rows, no key or marker anywhere in the run folder).
describe("probe check: reach per check and field, positive and negative", () => {
  it.each(PROBE_ROWS.map((r) => [r.id, r] as const))("probe row %s", async (_id, row) => {
    const entries: ProbeEntry[] = [];
    const probe: PrivacyProbe = { record: (e) => void entries.push(e) };
    const server = await serveFixture({ "index.html": row.html });
    const dir = mkdtempSync(join(tmpdir(), "qxp-probe-"));
    const problems: string[] = [];
    try {
      const samplePath = join(dir, "sample.json");
      writeFileSync(
        samplePath,
        JSON.stringify({ project: { name: "Fixture", ruleset: "rgaa-4.1.2" }, pages: [{ id: "home", url: server.url("index.html"), kinds: ["home"] }] }),
      );
      const providers = allProviders().filter((p) => p.checks.some((c) => c.id === row.check));
      if (providers.length === 0) problems.push(`no provider owns ${row.check}`);
      const outDir = join(dir, "out");
      const r = await runAudit({ samplePath, outDir, providers, privacyProbe: probe });
      if (r.exitCode !== 0) problems.push(`audit exit code ${r.exitCode}`);
      for (const e of row.expect) {
        const own = entries.filter((x) => x.probeKey === e.key);
        if (own.length === 0) problems.push(`probe never saw key ${e.key} (not reached)`);
        for (const kind of e.kinds) {
          const ofKind = own.filter((x) => x.pieceKind === kind || x.pieceKind.startsWith(`${kind}:`));
          if (ofKind.length === 0) problems.push(`key ${e.key}: no ${kind} piece seen`);
          if (ofKind.some((x) => x.verdict !== e.verdict)) problems.push(`key ${e.key}: a ${kind} piece has a verdict other than ${e.verdict}`);
          if (e.count !== undefined && ofKind.some((x) => x.count !== e.count)) problems.push(`key ${e.key}: a ${kind} piece has a count other than ${e.count}`);
        }
      }
      // Protected rows: a withheld piece never leaves its key (or any marker) in the run folder.
      for (const h of searchTree("run", outDir, row.absent)) problems.push(`marker found: ${describeHit(h)}`);
    } finally {
      await server.close();
      rmSync(dir, { recursive: true, force: true });
    }
    expect(problems, `probe row ${row.id}`).toEqual([]);
  }, 180_000);
});

// qx218 (Q72 condition 3): the forced failure and the forced timeout during a composite walk are the saved-run rows
// `qx218f` and `qx218t` (fixtures/rows2.ts), run through the main table above with the probe hooks
// `forceCompositeWalkFailure` and `forceCompositeWalkTimeout` (`oracle.hooks`).
