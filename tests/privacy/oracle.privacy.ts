/**
 * Post-build mode: the oracle comparison (design 4.2, 4.3). Run with
 * `pnpm test:privacy`. These tests fail on today's code by design: they
 * describe what the guard must do. `pnpm test` does not pick this file up
 * (it is not `*.test.ts`).
 *
 * Per row: the capture wrapper saw nothing and no image is in a searched
 * location; leak rows hold no marker in any searched place, raw, escaped or
 * by prefix; protected pieces are saved as exactly `[redacted]` with the
 * expected count; plain pieces carry the exact expected text; differential
 * pairs compare fingerprints. The oracle states all of it from the fixture
 * source (`fixtures/rows.ts`), never from the engine.
 *
 * Diagnostics name the prefix, form, file, byte offset and JSON pointer, and
 * never the surrounding bytes. A failing run's folder is kept, its path
 * printed.
 */
import { describe, expect, it } from "vitest";
import { ROWS } from "./fixtures/rows.ts";
import type { Row } from "./fixtures/types.ts";
import { execute, expectMet, finish, fingerprintsOf, observationsOf } from "./runner.ts";
import type { RunOutcome } from "./runner.ts";
import { describeHit, searchTree } from "./search.ts";
import { PROBE_ROWS } from "./fixtures/probe.ts";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { allProviders } from "../../src/checks/index.ts";
import { runAudit } from "../../src/engine/index.ts";
import type { PrivacyProbe, ProbeEntry } from "../../src/engine/editable-context.ts";
import { serveFixture } from "../../src/engine/testing/index.ts";

const REDACTED = "[redacted]";
const PROTECTED_NOTE_PREFIX = "Element in protected context";
const UNESTABLISHED_NOTE_PREFIX = "Element whose context could not be established";

/** ", check <id>" for a hit whose pointer is inside /observations/N, else "". */
function checkAt(runJson: unknown, pointer: string | undefined): string {
  const m = /^\/observations\/(\d+)\//.exec(pointer ?? "");
  const id = m === null ? undefined : observationsOf(runJson)[Number(m[1])]?.checkId;
  return id === undefined ? "" : `, check ${id}`;
}

/** The check id of the observation a pointer is inside, or "". */
function checkIdAt(runJson: unknown, pointer: string | undefined): string {
  const m = /^\/observations\/(\d+)\//.exec(pointer ?? "");
  return (m === null ? undefined : observationsOf(runJson)[Number(m[1])]?.checkId) ?? "";
}

function problemsFor(row: Row, outcomes: RunOutcome[]): string[] {
  const problems: string[] = [];
  const { oracle } = row;
  for (const o of outcomes) {
    for (const c of o.captureCalls) problems.push(`${o.variant}: capture call ${c}`);
    for (const i of o.images) problems.push(`${o.variant}: image ${i.file} (${i.reason})`);
  }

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
    if (expectedAbsent) for (const h of o.hits.filter((x) => !(oracle.allowLeakIn ?? []).includes(checkIdAt(o.runJson, x.pointer)))) problems.push(`${o.variant}: LEAK marker found: ${describeHit(h)}${checkAt(o.runJson, h.pointer)}`);
    const obs = observationsOf(o.runJson).filter((x) => oracle.checks.includes(x.checkId));
    const items = obs.flatMap((x) => x.evidence.filter((e) => e.kind !== "scope_examined"));

    const pool = oracle.inScope === true ? obs.flatMap((x) => x.evidence).filter((e) => e.kind === "scope_examined") : items;
    if (oracle.saved.kind === "redacted" && oracle.checks.length === 1) {
      // Exact (design 3.5, 4.2): evidence items, and the redactions of every item. The fixed protected note (3.4, 3.5)
      // adds no count; other withheld snippet and locator are exactly [redacted] unless the row names an in-place piece.
      const fixedNote = (n: string | undefined): boolean => n !== undefined && (n.startsWith(PROTECTED_NOTE_PREFIX) || n.startsWith(UNESTABLISHED_NOTE_PREFIX));
      if (oracle.items !== null && pool.length !== oracle.items) problems.push(`${o.variant}: ${obs[0]?.checkId} has ${pool.length} evidence items, expected ${oracle.items}`);
      const want = oracle.saved.count;
      if (want > 0) {
        // Design 3.5 line 195: 1 per withheld piece. An item with no withheld snippet or locator (a scope or text item, kept
        // as required scope evidence, line 172) counts 0; the withheld fingerprint parts are added once to item 0.
        pool.forEach((e, n) => {
          const carries = e.snippet?.includes(REDACTED) === true || e.locator === REDACTED;
          // Scope pool (qx018): other scope items may hold a withheld derived note slot (frameUrl), counted 1 each by design 3.5 line 195, so only the gap item is exact.
          if (oracle.inScope === true && !carries) return;
          const exact = (carries ? want : 0) + (n === 0 ? (oracle.saved.kind === "redacted" ? (oracle.saved.fingerprintCount ?? 0) : 0) : 0);
          if ((e.redactions ?? 0) !== exact) problems.push(`${o.variant}: ${obs[0]?.checkId} item ${n} has ${e.redactions ?? 0} redactions, expected ${exact}`);
        });
      }
      for (const piece of oracle.pieces) {
        if (piece !== "snippet" && piece !== "locator" && piece !== "note") continue;
        const inPlace = piece !== "note" && (oracle.inPlace ?? []).includes(piece);
        const ok = pool.some((e) => (piece === "note" ? e.note === REDACTED || fixedNote(e.note) : inPlace ? e[piece]?.includes(REDACTED) === true : e[piece] === REDACTED));
        if (!ok) problems.push(`${o.variant}: ${obs[0]?.checkId} has no ${piece} withheld (${piece === "note" ? `${REDACTED} or a fixed engine note` : inPlace ? "masked in place" : `exactly ${REDACTED}`})`);
      }
    }
    if (oracle.saved.kind === "text") {
      // Each expected piece is matched in that piece of that check only (a marker elsewhere never counts).
      for (const e of oracle.expect ?? []) {
        if (!expectMet(o.runJson, e)) problems.push(`${o.variant}: control lost plain text: ${e.piece} of ${e.check}`);
      }
      if ((oracle.expect ?? []).length === 0) problems.push(`${o.variant}: the control states no expected piece`);
      if (oracle.items !== null && items.length !== oracle.items) problems.push(`${o.variant}: ${items.length} evidence items, expected ${oracle.items}`);
      const redactions = items.reduce((n, e) => n + (e.redactions ?? 0), 0);
      if (redactions !== 0) problems.push(`${o.variant}: ${redactions} redactions on a control, expected 0`);
    }
    for (const token of oracle.forbiddenInSnippets ?? []) {
      const re = new RegExp(`\\b${token}\\b`);
      if (obs.some((x) => x.evidence.some((e) => e.snippet !== undefined && re.test(e.snippet)))) problems.push(`${o.variant}: the name "${token}" is in a saved snippet`);
    }
  }
  return problems;
}

describe.each(ROWS.map((r) => [r.id, r] as const))("privacy row %s", (_id, row) => {
  it(row.title, async () => {
    const outcomes: RunOutcome[] = [];
    for (const variant of row.variants) outcomes.push(await execute(row, variant));
    const problems = problemsFor(row, outcomes);
    for (const o of outcomes) finish(o, problems.length > 0);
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

// qx218 (Q72 condition 3): a forced failure during a composite walk, a test hook that times out on one descendant,
// must withhold the whole composite and count exactly 1. It needs an engine hook that does not exist yet.
describe("qx218 forced timeout (needs the engine test hook `forceCompositeWalkTimeout`, builder B)", () => {
  it.todo("a timeout on one descendant withholds the whole composite: snippet and fingerprint part `[redacted]`/`[withheld]`, redactions exactly 1, nothing from the abandoned walk counted");
});
