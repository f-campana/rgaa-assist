/**
 * The comparison of a saved run with a row's fixture-authored expectations
 * (design 3.4, 3.4a, 3.5, 4.2). Nothing here reads the engine to decide what
 * is expected: every state comes from the row (`fixtures/*.ts`).
 *
 * Diagnostics name the row's check, the item index, the piece and the
 * expected state. They never carry a value from the saved run: a failing
 * value is exactly what may hold a marker.
 */
import { RunFileSchema } from "../../src/schema/index.ts";
import type { ProbeEntry } from "../../src/engine/editable-context.ts";
import type { AllowedLeak, CheckExpect, ItemExpect, NoteState, Oracle, Part, Reach, Row, TargetExpect } from "./fixtures/types.ts";
import { observationsOf } from "./runner.ts";
import type { RunOutcome } from "./runner.ts";
import type { Hit } from "./search.ts";

export const REDACTED = "[redacted]";
/** The fixed engine notes (design 3.4). Written here from the design, not imported from the engine. */
export const PROTECTED_NOTE = "Element in protected context: fields withheld.";
const unestablished = (code: string): string => `Element whose context could not be established (${code}): fields withheld.`;
const UNESTABLISHED_ANY = /^Element whose context could not be established \([a-z-]+\): fields withheld\.$/;
const fingerprintSentence = (n: number): string => `Redactions include ${n} withheld fingerprint part(s).`;

/** The expectation list that applies to a variant of a row. */
export function expectationsFor(oracle: Oracle, variant: string): readonly CheckExpect[] {
  const p = oracle.perCheck;
  if (p === undefined) return [];
  return Array.isArray(p) ? (p as readonly CheckExpect[]) : ((p as Readonly<Record<string, readonly CheckExpect[]>>)[variant] ?? []);
}

/** Why `value` is not in the state `part`, or null. Never quotes `value`. */
function partProblem(part: Part, value: string | undefined): string | null {
  if (part === "absent") return value === undefined ? null : "present, expected absent";
  if (value === undefined) return "absent, expected present";
  const has = value.includes(REDACTED);
  if (part === "any") return null;
  if (part === "redacted") return value === REDACTED ? null : `not exactly ${REDACTED}`;
  if (part === "masked") return has && value !== REDACTED ? null : has ? `exactly ${REDACTED}, expected masked in place` : `no ${REDACTED} in place, expected masked in place`;
  if (part === "withheld") return has ? null : `no ${REDACTED} (exactly or in place)`;
  if (part === "plain") return has ? `holds ${REDACTED}, expected plain` : null;
  if (has) return `holds ${REDACTED}, expected plain`;
  return value.includes(part.has) ? null : "the expected plain text is missing";
}

/** The note, with the fixed fingerprint sentence taken off item 0 when it is expected there. Null: a problem was added. */
function noteProblem(state: NoteState, note: string | undefined, fingerprintParts: number | "any", first: boolean): string | null {
  let base = note;
  if (first && fingerprintParts !== 0) {
    if (fingerprintParts === "any") {
      base = note;
      // Either the sentence is there or it is not: only the base is judged, after taking any sentence off.
      base = note?.replace(/ ?Redactions include \d+ withheld fingerprint part\(s\)\.$/, "");
      if (base === "") base = undefined;
    } else {
      const s = fingerprintSentence(fingerprintParts);
      if (note === undefined || !note.endsWith(s)) return `the fixed fingerprint sentence for ${fingerprintParts} part(s) is missing`;
      base = note.slice(0, note.length - s.length).replace(/ $/, "");
      if (base === "") base = undefined;
    }
  }
  if (state === "any") return null;
  if (typeof state === "object" && "oneOf" in state) {
    // The fingerprint sentence is already taken off `base`; judge each alternative on it with no further sentence.
    return state.oneOf.some((alt) => noteProblem(alt, base, 0, false) === null) ? null : "not one of the allowed fixed notes";
  }
  if (state === "absent") return base === undefined ? null : "present, expected absent";
  if (base === undefined) return "absent, expected present";
  if (state === "protected") return base === PROTECTED_NOTE ? null : "not the fixed protected-context note";
  if (typeof state === "object") {
    if (state.unestablished === "*") return UNESTABLISHED_ANY.test(base) ? null : "not a fixed could-not-be-established note";
    return base === unestablished(state.unestablished) ? null : `not the fixed could-not-be-established note (${state.unestablished})`;
  }
  const fixed = base === PROTECTED_NOTE || UNESTABLISHED_ANY.test(base);
  if (fixed) return "a fixed engine note, expected a declared template note";
  if (state === "plain") return base.includes(REDACTED) ? `holds ${REDACTED}, expected a plain declared note` : null;
  return base.includes(REDACTED) ? null : `no withheld slot (${REDACTED}) in the note`;
}

type SavedItem = { kind: string; locator?: string; snippet?: string; note?: string; redactions?: number };

function itemProblems(label: string, want: ItemExpect, got: SavedItem, n: number, fp: number | "any"): string[] {
  const out: string[] = [];
  const at = `${label} item ${n}`;
  if (got.kind !== want.kind) out.push(`${at}: kind ${got.kind}, expected ${want.kind}`);
  const snippet = partProblem(want.snippet ?? "absent", got.snippet);
  if (snippet !== null) out.push(`${at}: snippet ${snippet}`);
  if (want.members !== undefined) {
    let list: unknown;
    try {
      list = JSON.parse(got.locator ?? "null");
    } catch {
      list = undefined;
    }
    if (!Array.isArray(list) || list.some((m) => typeof m !== "string")) out.push(`${at}: locator is not a JSON list of strings`);
    else if (list.length !== want.members.length) out.push(`${at}: locator list has ${list.length} members, expected ${want.members.length}`);
    else want.members.forEach((m, i) => {
      const p = partProblem(m, list[i] as string);
      if (p !== null) out.push(`${at}: locator member ${i} ${p}`);
    });
  } else {
    const locator = partProblem(want.locator ?? "absent", got.locator);
    if (locator !== null) out.push(`${at}: locator ${locator}`);
  }
  const note = noteProblem(want.note ?? "absent", got.note, fp, n === 0);
  if (note !== null) out.push(`${at}: note ${note}`);
  if (want.redactions !== "any" && fp !== "any") {
    const exact = want.redactions + (n === 0 && typeof fp === "number" ? fp : 0);
    if ((got.redactions ?? 0) !== exact) out.push(`${at}: ${got.redactions ?? 0} redactions, expected ${exact}`);
  }
  return out;
}

/** Reach and exact layout of one check: the observation exists, is not an error, and carries every expected item. */
export function checkProblems(variant: string, runJson: unknown, expected: readonly CheckExpect[]): string[] {
  const problems: string[] = [];
  const all = observationsOf(runJson) as unknown as { checkId: string; targetId?: string; outcome: string; fingerprint: string; evidence: SavedItem[]; error?: unknown }[];
  for (const c of expected) {
    const label = `${variant}: ${c.check}${c.target === undefined ? "" : ` on ${c.target}`}`;
    const obs = all.filter((o) => o.checkId === c.check && (c.target === undefined || o.targetId === c.target));
    if (obs.length !== 1) {
      problems.push(`${label}: ${obs.length} observations, expected 1 (not reached)`);
      continue;
    }
    const o = obs[0] as (typeof all)[number];
    if (o.outcome === "error" || o.error !== undefined) {
      problems.push(`${label}: the observation is a check_error (not reached)`);
      continue;
    }
    if (o.outcome !== c.outcome) problems.push(`${label}: outcome ${o.outcome}, expected ${c.outcome}`);
    if (o.evidence.length !== c.items.length) {
      problems.push(`${label}: ${o.evidence.length} evidence items, expected ${c.items.length}`);
    }
    c.items.forEach((want, n) => {
      const got = o.evidence[n];
      if (got === undefined) return;
      problems.push(...itemProblems(label, want, got, n, c.fingerprintParts));
    });
    // The withheld fingerprint parts, as the saved fingerprint shows them (not when it was hashed past 200 characters).
    const shown = (o.fingerprint.match(/\[withheld\]/g) ?? []).length;
    const hashed = /:[0-9a-f]{16}$/.test(o.fingerprint);
    if (c.fingerprintParts !== "any" && !hashed && shown !== c.fingerprintParts) problems.push(`${label}: fingerprint shows ${shown} withheld parts, expected ${c.fingerprintParts}`);
  }
  return problems;
}

/** The run file must validate against the run schema (the project's export). Issues are reported by path and code only. */
export function runFileProblems(variant: string, outcome: RunOutcome, oracle: Oracle): string[] {
  const problems: string[] = [];
  const want = oracle.exitCodes?.[variant] ?? oracle.exitCode ?? 0;
  if (want === "nonzero") {
    if (outcome.exitCode === 0) problems.push(`${variant}: exit code 0, expected a failure code`);
  } else if (outcome.exitCode !== want) problems.push(`${variant}: exit code ${outcome.exitCode}, expected ${want}`);
  if (oracle.runFile === "none") {
    if (outcome.runFileWritten) problems.push(`${variant}: a run.json was written, expected none`);
    return problems;
  }
  if (!outcome.runFileWritten) return [...problems, `${variant}: no run.json was written`];
  if (outcome.runJson === undefined) return [...problems, `${variant}: run.json is not valid JSON`];
  const parsed = RunFileSchema.safeParse(outcome.runJson);
  if (!parsed.success) for (const i of parsed.error.issues) problems.push(`${variant}: run.json fails the run schema at /${i.path.map(String).join("/")} (${i.code})`);
  return problems;
}

/** Probe reach: for each stated node, a piece of that kind with that verdict (and count) was seen for its key. */
export function reachProblems(variant: string, entries: readonly ProbeEntry[], reach: readonly Reach[]): string[] {
  const problems: string[] = [];
  for (const r of reach) {
    const own = entries.filter((e) => e.probeKey === r.key);
    if (own.length === 0) {
      problems.push(`${variant}: the probe never saw key ${r.key} (not reached)`);
      continue;
    }
    const ok = own.some((e) => (e.pieceKind === r.kind || e.pieceKind.startsWith(`${r.kind}:`)) && e.verdict === r.verdict && (r.count === undefined || e.count === r.count));
    if (!ok) problems.push(`${variant}: key ${r.key}: no ${r.kind} piece with verdict ${r.verdict}${r.count === undefined ? "" : ` and count ${r.count}`}`);
  }
  return problems;
}

/** Chain stability (qx231), an extra: at least one piece withheld with `unstable-chain`, each counted 1. */
export function unstableChainProblems(variant: string, entries: readonly ProbeEntry[]): string[] {
  const hits = entries.filter((e) => (e.reason as string | undefined) === "unstable-chain");
  if (hits.length === 0) return [`${variant}: no piece withheld with unstable-chain, expected at least 1`];
  return hits.filter((e) => e.verdict !== "withheld" || e.count !== 1).map(() => `${variant}: an unstable-chain piece is not withheld with count 1`);
}

/** The hook ran for a child frame at least once (qx236), so the move the row describes really happened. */
export function hookFiredProblems(variant: string, outcome: RunOutcome): string[] {
  return outcome.hookChildFrameCalls >= 1 ? [] : [`${variant}: the betweenReads hook never fired for a child frame (the move did not happen)`];
}

/** qx236: at least one piece withheld with `protected-frame`, each counted 1. */
export function protectedFrameProblems(variant: string, entries: readonly ProbeEntry[]): string[] {
  const hits = entries.filter((e) => (e.reason as string | undefined) === "protected-frame");
  if (hits.length === 0) return [`${variant}: no piece withheld with protected-frame, expected at least 1`];
  return hits.filter((e) => e.verdict !== "withheld" || e.count !== 1).map(() => `${variant}: a protected-frame piece is not withheld with count 1`);
}

/** Is this hit the allowed leak of the design (line 91): the named element's own piece in the named check? Nothing else is. */
export function leakAllowed(runJson: unknown, pointer: string | undefined, allowed: readonly AllowedLeak[]): boolean {
  const m = /^\/observations\/(\d+)\/(?:evidence\/(\d+)\/(snippet|locator)|(fingerprint))(?:\/|$)/.exec(pointer ?? "");
  if (m === null) return false;
  const obs = observationsOf(runJson)[Number(m[1])] as unknown as { checkId: string; fingerprint: string; evidence: SavedItem[] } | undefined;
  if (obs === undefined) return false;
  return allowed.some((a) => {
    if (a.check !== obs.checkId) return false;
    if (m[4] === "fingerprint") return a.piece === "fingerprint" && obs.fingerprint.includes(a.element);
    const piece = m[3] as "snippet" | "locator";
    if (a.piece !== piece) return false;
    const value = obs.evidence[Number(m[2])]?.[piece];
    return value !== undefined && value.startsWith(a.element);
  });
}

/** A list stated for every variant, or per variant name (a variant not named states none). */
function perVariant<T>(v: readonly T[] | Readonly<Record<string, readonly T[]>> | undefined, variant: string): readonly T[] {
  if (v === undefined) return [];
  return Array.isArray(v) ? (v as readonly T[]) : ((v as Readonly<Record<string, readonly T[]>>)[variant] ?? []);
}

const asRecord =(v: unknown): Record<string, unknown> => (typeof v === "object" && v !== null ? (v as Record<string, unknown>) : {});

/** What the run file states about each target (steps, sessions): exact booleans and fixed texts from the fixture. */
export function targetProblems(variant: string, runJson: unknown, expected: readonly TargetExpect[]): string[] {
  const problems: string[] = [];
  const targets = asRecord(runJson)["targets"];
  const list = Array.isArray(targets) ? (targets as Record<string, unknown>[]) : [];
  for (const want of expected) {
    const label = `${variant}: target ${want.targetId}`;
    const t = list.find((x) => x["targetId"] === want.targetId);
    if (t === undefined) {
      problems.push(`${label}: not in the run file (not reached)`);
      continue;
    }
    if (t["established"] !== want.established) problems.push(`${label}: established ${String(t["established"])}, expected ${String(want.established)}`);
    if (want.sessionLoaded !== undefined && t["sessionLoaded"] !== want.sessionLoaded) problems.push(`${label}: sessionLoaded ${String(t["sessionLoaded"])}, expected ${String(want.sessionLoaded)}`);
    if (want.expect !== undefined && JSON.stringify(t["expect"]) !== JSON.stringify(want.expect)) problems.push(`${label}: the expect record is not as stated`);
    if (want.steps !== undefined) {
      const steps = Array.isArray(t["steps"]) ? (t["steps"] as Record<string, unknown>[]) : [];
      if (steps.length !== want.steps.length) problems.push(`${label}: ${steps.length} steps, expected ${want.steps.length}`);
      want.steps.forEach((s, i) => {
        const got = steps[i];
        if (got === undefined) return;
        if (got["action"] !== s.action) problems.push(`${label} step ${i + 1}: action differs from the stated one`);
        if (got["ok"] !== s.ok) problems.push(`${label} step ${i + 1}: ok ${String(got["ok"])}, expected ${String(s.ok)}`);
        const error = got["error"];
        if (s.error !== undefined && error !== s.error) problems.push(`${label} step ${i + 1}: the error text is not the fixed one stated`);
        if (s.errorMatches !== undefined && !(typeof error === "string" && new RegExp(s.errorMatches).test(error))) problems.push(`${label} step ${i + 1}: the error text does not match the fixed pattern stated`);
        if (s.error === undefined && s.errorMatches === undefined && s.ok && error !== undefined) problems.push(`${label} step ${i + 1}: an error on a step that succeeded`);
      });
    }
    if (want.someRedaction === true) {
      const own = observationsOf(runJson).filter((o) => o.targetId === want.targetId);
      const reached = own.some((o) => o.evidence.some((e) => (e.redactions ?? 0) > 0 && JSON.stringify(e).includes(REDACTED)));
      if (!reached) problems.push(`${label}: no evidence item with a withheld piece (the protected content was not reached)`);
    }
    const hasObs = observationsOf(runJson).some((o) => o.targetId === want.targetId);
    if (want.established && !hasObs) problems.push(`${label}: established but no observation (not examined)`);
    if (!want.established && hasObs) problems.push(`${label}: not established but observations exist`);
  }
  return problems;
}

/** The sample copy keeps each stated string as written (R2, spec 8.7). */
export function sampleCopyProblems(variant: string, runJson: unknown, strings: readonly string[]): string[] {
  const copy = JSON.stringify(asRecord(runJson)["sample"] ?? null);
  return strings.filter((s) => !copy.includes(JSON.stringify(s).slice(1, -1))).map((_, i) => `${variant}: the sample copy lacks stated string #${i + 1} (it must keep it as written)`);
}

/** The engine's messages or stderr hold each stated fixed text. */
export function textProblems(variant: string, outcome: RunOutcome, texts: readonly string[]): string[] {
  const all = `${outcome.stdout}\n${outcome.stderr}`;
  return texts.filter((t) => !all.includes(t)).map((_, i) => `${variant}: the engine's output lacks stated fixed text #${i + 1}`);
}

/** The engine's messages or stderr hold each stated text as a whole line (surrounding white space ignored): nothing follows the fixed text. */
export function textLineProblems(variant: string, outcome: RunOutcome, lines: readonly string[]): string[] {
  const have = `${outcome.stdout}\n${outcome.stderr}`.split("\n").map((l) => l.trim());
  return lines.filter((t) => !have.includes(t)).map((_, i) => `${variant}: the engine's output has no line equal to stated fixed line #${i + 1}`);
}

/** `sampleWarnings` as `code:page`, for a variant that states them. */
export function warningProblems(variant: string, runJson: unknown, want: Readonly<Record<string, readonly string[]>> | undefined): string[] {
  const expected = want?.[variant];
  if (expected === undefined) return [];
  const warnings = asRecord(runJson)["sampleWarnings"];
  // Only the capture warnings are judged here (4.10); the sample's other warnings are the sample check's own tests.
  const got = Array.isArray(warnings)
    ? warnings.filter((w) => asRecord(w)["code"] === "capture_setting_ignored").map((w) => `${String(asRecord(w)["code"])}:${String(asRecord(w)["page"])}`)
    : [];
  return JSON.stringify(got) === JSON.stringify(expected) ? [] : [`${variant}: sampleWarnings are not the stated ones (${got.length} found, ${expected.length} stated)`];
}

/** The same observations in every variant, with each variant's own origin neutralised. */
export function sameObservationsProblems(outcomes: readonly RunOutcome[]): string[] {
  const shape = (o: RunOutcome): string =>
    JSON.stringify(observationsOf(o.runJson).map((x) => [x.targetId, x.checkId, x.outcome, x.fingerprint, x.evidence])).replace(/http:\/\/(?:127\.0\.0\.1|localhost):\d+/g, "ORIGIN");
  const first = outcomes[0];
  if (first === undefined) return [];
  const base = shape(first);
  if (base === "[]") return ["no observations to compare (not reached)"];
  return outcomes.slice(1).filter((o) => shape(o) !== base).map((o) => `${o.variant}: the observations differ from variant ${first.variant} (the setting must have no effect)`);
}

/**
 * The declared `saved.count` and `saved.fingerprintCount` of a `redacted` row, checked on their own against the saved run (design 3.5):
 * on every observation of the row's checks, item 0 carries `count` redactions of its own plus the `fingerprintCount` withheld
 * fingerprint parts (added once, on item 0), its note ends with the fixed sentence for that many parts (none when 0), and the saved
 * fingerprint shows that many `[withheld]` parts (unless it was hashed). Diagnostics name the variant, check and numbers, never a saved value.
 */
export function savedCountProblems(variant: string, runJson: unknown, row: Row): string[] {
  const saved = row.oracle.saved;
  if (saved.kind !== "redacted") return [];
  const fp = saved.fingerprintCount ?? 0;
  const problems: string[] = [];
  const obs = observationsOf(runJson).filter((o) => row.oracle.checks.includes(o.checkId));
  if (obs.length === 0) return [`${variant}: no observation of the row's checks for the declared saved counts (not reached)`];
  for (const o of obs) {
    const first = o.evidence[0];
    const label = `${variant}: ${o.checkId}${o.targetId === undefined ? "" : ` on ${o.targetId}`}`;
    if (first === undefined) {
      problems.push(`${label}: no evidence item for the declared saved counts`);
      continue;
    }
    const want = saved.count + fp;
    if ((first.redactions ?? 0) !== want) problems.push(`${label}: item 0 has ${first.redactions ?? 0} redactions, saved.count ${saved.count} plus fingerprintCount ${fp} is ${want}`);
    const sentence = /Redactions include (\d+) withheld fingerprint part\(s\)\.$/.exec(first.note ?? "");
    const stated = sentence === null ? 0 : Number(sentence[1]);
    if (stated !== fp) problems.push(`${label}: item 0 note states ${stated} withheld fingerprint parts, saved.fingerprintCount is ${fp}`);
    const shown = (o.fingerprint.match(/\[withheld\]/g) ?? []).length;
    const hashed = /:[0-9a-f]{16}$/.test(o.fingerprint);
    if (!hashed && shown !== fp) problems.push(`${label}: the fingerprint shows ${shown} withheld parts, saved.fingerprintCount is ${fp}`);
  }
  return problems;
}

/** A row's per-variant problems from the saved run: layout of every named check, run file, exit code, reach. */
export function savedRunProblems(row: Row, outcomes: readonly RunOutcome[]): string[] {
  const problems: string[] = [];
  for (const o of outcomes) {
    problems.push(...runFileProblems(o.variant, o, row.oracle));
    const expected = expectationsFor(row.oracle, o.variant);
    for (const c of row.oracle.checks) if (!expected.some((e) => e.check === c)) problems.push(`${o.variant}: the row states no expectation for ${c}`);
    if (o.runJson !== undefined) problems.push(...checkProblems(o.variant, o.runJson, expected));
    if (o.runJson !== undefined && row.oracle.checkSavedCounts === true) problems.push(...savedCountProblems(o.variant, o.runJson, row));
    problems.push(...reachProblems(o.variant, o.probeEntries, row.oracle.reach ?? []));
    if (o.runJson !== undefined) {
      problems.push(...targetProblems(o.variant, o.runJson, perVariant(row.oracle.targets, o.variant)));
      problems.push(...sampleCopyProblems(o.variant, o.runJson, row.oracle.sampleCopyHas ?? []));
      problems.push(...warningProblems(o.variant, o.runJson, row.oracle.warnings));
    }
    problems.push(...textProblems(o.variant, o, perVariant(row.oracle.textHas, o.variant)));
    problems.push(...textLineProblems(o.variant, o, perVariant(row.oracle.textLines, o.variant)));
    if (row.oracle.unstableChain === true) problems.push(...unstableChainProblems(o.variant, o.probeEntries));
    if (row.oracle.hookFiredForChildFrame === true) problems.push(...hookFiredProblems(o.variant, o));
    if (row.oracle.protectedFrameAfterMove === true) problems.push(...protectedFrameProblems(o.variant, o.probeEntries));
  }
  if (row.oracle.sameObservations === true) problems.push(...sameObservationsProblems(outcomes));
  return problems;
}
