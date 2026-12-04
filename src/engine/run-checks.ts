/**
 * Running check providers on one established target and turning their
 * results into observations (spec 8.3, 8.5; `src/checks/types.ts`).
 *
 * The engine imports no check: the caller gives the providers, custom ones
 * first and the axe provider last. Providers run one at a time, in that
 * order, each aborted through `ctx.signal` after the provider timeout.
 *
 * ## The guard wiring (M3 privacy design 3.2 to 3.6, build part 4 step A)
 *
 * For each provider, the engine starts its CDP DOM event log
 * (`startDomEventLog`) before the provider runs and stops it after the last
 * piece of that provider is derived. The guard then has `guardTimeoutMs`
 * (default `GUARD_PROVIDER_TIMEOUT_MS`) for all of that provider's pieces;
 * each piece also keeps its own `GUARD_TIMEOUT_MS`. A piece not finished in
 * time is withheld as `[redacted]` and counted 1. Handles referenced by the
 * provider's sources are disposed here once the guard is done. The pieces of
 * one provider share a `GuardCache` (engine CDP sessions, and each frame's
 * closed-slot read while the log shows no event for that frame), disposed
 * with the log.
 *
 * ### Interface for providers (step B)
 *
 * A result is **sourced** when its `CheckResult.sourced` is set. Then:
 * - `sourced.evidence`: one `SourcedEvidence` per written item, in order
 *   (ids `e001`, … follow that order). `kind` is the schema kind. `snippet`,
 *   `locator` and each `locatorList` member are `Derivation`s on their own
 *   source; `note` is `{ template, slots }` where `template` is one of
 *   `def.declared.templates` (placeholders `{0}`, `{1}`, … one per slot) and
 *   each slot is a finite number, `{ enumeration, value }` declared in
 *   `def.declared.enumerations`, or a non-snippet derivation. An item gives
 *   either `locator` or `locatorList`, never both: the guarded list is
 *   written to the schema's `locator` as a JSON array of strings (withheld
 *   members stay as `[redacted]`, so the list keeps its length), like the axe
 *   adapter's pass list today.
 * - `sourced.fingerprint`: `{ label, parts }`, `label` one of
 *   `def.declared.fingerprintLabels`. Absent: the fingerprint is
 *   `<checkId>:<outcome>` (3.6). Withheld parts are counted once on
 *   `evidence[0]` (3.5).
 * - Sources: `{ node: { frame: FrameKey, handle } }` (an `ElementHandle`;
 *   the engine disposes it, the provider must not), `{ node: { frame,
 *   backendNodeId } }` (required for `accname`/`accvalue`), `{ node: {
 *   axeTarget } }` (axe selectors, accepted only under the identity condition
 *   with this log), or `{ frame: FrameKey }` for `frameUrl`. `FrameKey.frame`
 *   must be a frame of `ctx.frames`.
 * - **Legacy fields are replaced** by setting `evidence: []` and
 *   `fingerprint: ""` (or exactly `<checkId>:<outcome>`). The engine never
 *   reads them on a sourced result: any other non-empty legacy string (each
 *   `locator`, `snippet`, `note` of a legacy item, and the fingerprint) is
 *   withheld, never written, counted 1 each, and the count is attributed to
 *   `evidence[0]` with the fixed sentence `legacyNote(n)`.
 * - An undeclared template, label or enumeration value, or a malformed item,
 *   makes that check's observation `check_error` with a fixed engine message.
 *
 * Nothing engine-internal reaches the run file: written evidence is rebuilt
 * from the guard's strings only, so handles, node ids, sources and
 * derivations are stripped before `ObservationSchema` validation.
 *
 * **Every result must be sourced** (step B, part 5): the M2 path that
 * sanitised a check's raw strings is gone. A non-error result without
 * `sourced` is recorded as `check_error` with the fixed message
 * `UNSOURCED_MESSAGE`; nothing of it (evidence, fingerprint) is read or
 * written. A `CheckFailure` still goes through `checkFailureMessage`.
 */
import type { JSHandle } from "playwright";
import {
  GuardCache,
  UndeclaredTextError,
  attributeFingerprintWithholding,
  buildFingerprint,
  deriveEvidence,
  startDomEventLog,
} from "./editable-context.ts";
import type { DeriveOptions, DomEventLog, PrivacyProbe } from "./editable-context.ts";
import { ObservationSchema } from "../schema/index.ts";
import type { CheckId, Evidence, Observation } from "../schema/index.ts";
import type {
  CheckContext,
  CheckDefinition,
  DeclaredText,
  CheckProvider,
  CheckResult,
  CheckRunResult,
  Derivation,
  NoteSlot,
  SourcedResult,
} from "../checks/types.ts";
import type { Sanitiser } from "./sanitise.ts";
import type { ExaminableTarget } from "./target.ts";
import { PAGE_FAILURE, classifyPageOrBrowser, recognisedBrowserError, zodIssueText } from "./error-class.ts";

/** Default guard budget for all pieces of one provider (3.3). */
export const GUARD_PROVIDER_TIMEOUT_MS = 30_000;

/** Input shared by `runProvider` and `runProviders`. `privacyProbe` is test-only and in memory, never serialised. */
export interface RunProvidersInput {
  runOptions?: RunCheckOptions;
  timeoutMs: number;
  sanitiser: Sanitiser;
  privacyProbe?: PrivacyProbe;
  /** Guard budget per provider for sourced results; default `GUARD_PROVIDER_TIMEOUT_MS`. */
  guardTimeoutMs?: number;
}

/** Options given for a run, by check id. They override the definition's defaults key by key. */
export type RunCheckOptions = Readonly<Record<string, Readonly<Record<string, unknown>>>>;

/** A programming error in a provider or in the engine's inputs: the run must fail loudly. */
export class EngineBugError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "EngineBugError";
  }
}

/**
 * The declared text of each check definition, copied and frozen when the
 * providers are validated (before any page loads, 3.2) or, at the latest,
 * when its provider starts. Later changes to `def.declared` (a template added
 * after load) are never read: such text is undeclared.
 */
const declaredSnapshots = new WeakMap<CheckDefinition, DeclaredText>();

function copyDeclared(d: DeclaredText | undefined): DeclaredText {
  const strings = (v: unknown): readonly string[] => Object.freeze(Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []);
  const enums: Record<string, readonly string[]> = {};
  const src: unknown = d?.enumerations;
  if (typeof src === "object" && src !== null) for (const [k, v] of Object.entries(src)) enums[k] = strings(v);
  return Object.freeze({
    templates: strings(d?.templates),
    fingerprintLabels: strings(d?.fingerprintLabels),
    enumerations: Object.freeze(enums),
    errors: strings(d?.errors),
  });
}

/** Snapshot a definition's declared text once; later calls keep the first copy. */
export function snapshotDeclared(def: CheckDefinition): DeclaredText {
  let snap = declaredSnapshots.get(def);
  if (snap === undefined) {
    snap = copyDeclared(def.declared);
    declaredSnapshots.set(def, snap);
  }
  return snap;
}

/**
 * Check the providers before anything runs: every check id declared once
 * across all providers and, when `registry` is given, present in it.
 */
export function validateProviders(providers: readonly CheckProvider[], registry?: ReadonlySet<string>): void {
  const seen = new Map<string, string>();
  for (const p of providers) {
    for (const def of p.checks) {
      const other = seen.get(def.id);
      if (other !== undefined) throw new EngineBugError(`check ${def.id} is declared by providers ${other} and ${p.name}`);
      seen.set(def.id, p.name);
      if (registry !== undefined && !registry.has(def.id)) {
        throw new EngineBugError(`check ${def.id} of provider ${p.name} is not in the check registry`);
      }
      if (def.version.trim().length === 0) throw new EngineBugError(`check ${def.id} has an empty version`);
      snapshotDeclared(def);
    }
  }
}

/** The effective options of one check: its defaults, overridden key by key by the run's options. */
export function effectiveOptions(def: CheckDefinition, runOptions: RunCheckOptions = {}): Record<string, unknown> {
  return { ...def.defaultOptions, ...(runOptions[def.id] ?? {}) };
}

/** `e001`, `e002`, … so that sorting by id keeps the order returned. */
export function evidenceId(index: number): string {
  return `e${String(index + 1).padStart(3, "0")}`;
}

/** `<targetId>:<checkId>` */
export function observationId(targetId: string, checkId: string): string {
  return `${targetId}:${checkId}`;
}

function nonEmpty(message: string): string {
  return message.trim().length > 0 ? message : "(no message)";
}

function errorObservation(
  base: Pick<Observation, "id" | "checkId" | "checkVersion" | "options" | "targetId">,
  kind: "check_error" | "scope_unreadable",
  message: string,
  sanitiser: Sanitiser,
): Observation {
  return {
    ...base,
    outcome: "error",
    evidence: [],
    fingerprint: `${base.checkId}:error`,
    error: { kind, message: nonEmpty(sanitiser.text(message).value) },
  };
}

/** The fixed engine message for a non-error result without `sourced` (fails closed). */
export const UNSOURCED_MESSAGE = "invalid result: not sourced (every check result must give sources)";

/**
 * The observation of a result that is not sourced: a `CheckFailure` becomes
 * `error` with its kind and `checkFailureMessage`; any other result becomes
 * `check_error` / `UNSOURCED_MESSAGE`, its legacy fields never read.
 * Sourced results go through `toSourcedObservation`.
 */
export function toObservation(
  targetId: string,
  def: CheckDefinition,
  options: Record<string, unknown>,
  result: CheckRunResult,
  sanitiser: Sanitiser,
): Observation {
  const base = {
    id: observationId(targetId, def.id),
    checkId: def.id,
    checkVersion: def.version,
    options,
    targetId,
  };
  if (typeof result === "object" && result !== null && result.outcome === "error") {
    const kind = result.kind === "scope_unreadable" ? "scope_unreadable" : "check_error";
    return errorObservation(base, kind, checkFailureMessage(result, snapshotDeclared(def)), sanitiser);
  }
  return errorObservation(base, "check_error", UNSOURCED_MESSAGE, sanitiser);
}

type ObservationBase = Pick<Observation, "id" | "checkId" | "checkVersion" | "options" | "targetId">;

function validated(base: ObservationBase, candidate: unknown, sanitiser: Sanitiser): Observation {
  const parsed = ObservationSchema.safeParse(candidate);
  if (parsed.success) return parsed.data;
  const issues = parsed.error.issues.map((i) => zodIssueText(i)).join("; ");
  return errorObservation(base, "check_error", `invalid observation: ${issues}`, sanitiser);
}

/* Sourced results (see the interface comment at the top). */

/** A malformed sourced item: a provider bug, recorded as `check_error` with this fixed message. */
class SourcedShapeError extends Error {}

/** The fixed sentence for withheld legacy strings of a sourced result, appended to `evidence[0]`'s note. */
export const legacyNote = (n: number): string => `Redactions include ${n} withheld unsourced string(s).`;

/** True when the result carries sources: its legacy fields are then never read for content. */
export function isSourced(result: CheckRunResult): result is CheckResult & { sourced: SourcedResult } {
  return result.outcome !== "error" && result.sourced !== undefined && result.sourced !== null;
}

/**
 * Legacy raw strings on a sourced result (3.2, 3.5): each non-empty
 * `locator`, `snippet` and `note` of a legacy item, plus a fingerprint other
 * than `""` or `<checkId>:<outcome>`. Each is withheld and counted 1.
 */
function legacyStrings(checkId: string, result: CheckResult): number {
  let n = 0;
  if (Array.isArray(result.evidence)) {
    for (const e of result.evidence as unknown[]) {
      if (typeof e !== "object" || e === null) continue;
      for (const k of ["locator", "snippet", "note"]) {
        const v = (e as Record<string, unknown>)[k];
        if (typeof v === "string" && v !== "") n += 1;
      }
    }
  }
  const fp: unknown = result.fingerprint;
  if (typeof fp === "string" && fp !== "" && fp !== `${checkId}:${result.outcome}`) n += 1;
  return n;
}

function attributeLegacy(evidence: readonly Evidence[], n: number, newId: string): Evidence[] {
  if (n <= 0) return [...evidence];
  const [first, ...rest] = evidence;
  if (first === undefined) return [{ id: newId, kind: "text", note: legacyNote(n), redactions: n }];
  const note = first.note === undefined || first.note === "" ? legacyNote(n) : `${first.note} ${legacyNote(n)}`;
  return [{ ...first, note, redactions: (first.redactions ?? 0) + n }, ...rest];
}

/** Every Playwright handle the result's sources reference, for disposal after the guard (3.3, lifetime). */
function handlesOf(sourced: SourcedResult | undefined, into: Set<JSHandle>): void {
  if (typeof sourced !== "object" || sourced === null) return;
  const add = (d: unknown): void => {
    if (typeof d !== "object" || d === null || !("source" in d)) return;
    const src = (d as Derivation).source as unknown;
    if (typeof src !== "object" || src === null || !("node" in src)) return;
    const node = (src as { node: unknown }).node;
    if (typeof node === "object" && node !== null && "handle" in node) {
      const h = (node as { handle: unknown }).handle;
      if (typeof h === "object" && h !== null && typeof (h as JSHandle).dispose === "function") into.add(h as JSHandle);
    }
  };
  for (const item of Array.isArray(sourced.evidence) ? sourced.evidence : []) {
    add(item?.snippet);
    add(item?.locator);
    for (const m of Array.isArray(item?.locatorList) ? item.locatorList : []) add(m);
    for (const s of Array.isArray(item?.note?.slots) ? (item.note.slots as NoteSlot[]) : []) add(s);
  }
  for (const p of Array.isArray(sourced.fingerprint?.parts) ? sourced.fingerprint.parts : []) add(p);
}

/**
 * Turn a sourced result into a validated observation: every piece derived
 * through the guard (3.4), the fingerprint built from declared labels and
 * guarded parts (3.6), withheld fingerprint parts and legacy strings
 * attributed to `evidence[0]` (3.5). The written evidence holds only the
 * guard's strings, so no reference reaches validation or the run file.
 */
export async function toSourcedObservation(
  target: Pick<ExaminableTarget, "targetId" | "frames" | "cdpFor">,
  def: CheckDefinition,
  options: Record<string, unknown>,
  result: CheckResult & { sourced: SourcedResult },
  sanitiser: Sanitiser,
  guard: DeriveOptions,
): Promise<Observation> {
  const base: ObservationBase = { id: observationId(target.targetId, def.id), checkId: def.id, checkVersion: def.version, options, targetId: target.targetId };
  let evidence: Evidence[] = [];
  let fingerprint: string;
  try {
    const items = result.sourced.evidence ?? [];
    if (!Array.isArray(items)) throw new SourcedShapeError();
    for (const item of items as unknown[]) {
      if (typeof item !== "object" || item === null) throw new SourcedShapeError();
      const sourcedItem = item as NonNullable<SourcedResult["evidence"]>[number];
      if (sourcedItem.locator !== undefined && sourcedItem.locatorList !== undefined) throw new SourcedShapeError();
      if (sourcedItem.locatorList !== undefined && !Array.isArray(sourcedItem.locatorList)) throw new SourcedShapeError();
      const d = await deriveEvidence(sourcedItem, def.declared, target, sanitiser, guard);
      const written: Evidence = { id: evidenceId(evidence.length), kind: d.evidence.kind };
      if (typeof d.evidence.locator === "string") written.locator = d.evidence.locator;
      if (d.locatorList !== undefined) written.locator = JSON.stringify(d.locatorList);
      if (typeof d.evidence.snippet === "string") written.snippet = d.evidence.snippet;
      if (typeof d.evidence.note === "string") written.note = d.evidence.note;
      written.redactions = d.evidence.redactions ?? 0;
      evidence.push(written);
    }
    let withheldParts = 0;
    if (result.sourced.fingerprint !== undefined) {
      const fp = await buildFingerprint(def.id, result.sourced.fingerprint, def.declared?.fingerprintLabels ?? [], target, sanitiser, guard);
      fingerprint = fp.value;
      withheldParts = fp.withheldParts;
    } else fingerprint = `${def.id}:${result.outcome}`;
    evidence = attributeFingerprintWithholding(evidence, withheldParts, evidenceId(evidence.length));
    evidence = attributeLegacy(evidence, legacyStrings(def.id, result), evidenceId(evidence.length));
  } catch (e) {
    const why = e instanceof UndeclaredTextError ? e.message : e instanceof SourcedShapeError ? "malformed sourced evidence" : "the evidence could not be derived";
    return errorObservation(base, "check_error", `invalid sourced result: ${why}`, sanitiser);
  }
  return validated(base, { ...base, outcome: result.outcome, evidence, fingerprint }, sanitiser);
}

/**
 * The one choke point for a check's own error message: kept only when the
 * failure is marked `declared` and the message is byte-identical to one of
 * the constants the definition predeclared in `declared.errors` (the
 * snapshot taken when the providers were validated); otherwise a fixed
 * class message. A runtime flag alone never makes a message safe.
 */
export function checkFailureMessage(result: { message: unknown; declared?: unknown }, declared?: DeclaredText): string {
  if (result.declared === true && typeof result.message === "string" && (declared?.errors ?? []).includes(result.message)) return result.message;
  return recognisedBrowserError(new Error(typeof result.message === "string" ? result.message : "")) ?? PAGE_FAILURE;
}

class ProviderTimeout extends Error {}

/**
 * Run one provider on one target. Every declared check gets exactly one
 * observation. A provider that throws or times out gives `check_error` for
 * each of its checks; a declared check with no result gives `check_error`
 * "no result"; a result for an undeclared check id is a bug (throws).
 */
export async function runProvider(
  target: ExaminableTarget,
  provider: CheckProvider,
  input: RunProvidersInput,
): Promise<Observation[]> {
  const options = new Map<CheckId, Record<string, unknown>>(
    provider.checks.map((def) => [def.id, effectiveOptions(def, input.runOptions)]),
  );
  // Declared text is fixed before the provider runs (3.2): never read from the live definition afterwards.
  for (const def of provider.checks) snapshotDeclared(def);
  const controller = new AbortController();
  const ctx: CheckContext = {
    targetId: target.targetId,
    page: target.page,
    frames: target.frames,
    cdpFor: target.cdpFor,
    options,
    signal: controller.signal,
  };

  // The DOM event log spans the provider's reads and the guard's derivations (3.3).
  let domLog: DomEventLog | undefined;
  try {
    domLog = await startDomEventLog(target, input.privacyProbe);
  } catch {
    domLog = undefined; // axe sources are then withheld ("axe-identity-unavailable")
  }
  const handles = new Set<JSHandle>();
  const cache = new GuardCache(domLog);
  try {
    return await runAndDerive(target, provider, input, ctx, controller, options, domLog, handles, cache);
  } finally {
    await cache.dispose();
    for (const h of handles) await h.dispose().catch(() => undefined);
    await domLog?.stop().catch(() => undefined);
  }
}

async function runAndDerive(
  target: ExaminableTarget,
  provider: CheckProvider,
  input: RunProvidersInput,
  ctx: CheckContext,
  controller: AbortController,
  options: Map<CheckId, Record<string, unknown>>,
  domLog: DomEventLog | undefined,
  handles: Set<JSHandle>,
  cache: GuardCache,
): Promise<Observation[]> {
  const { sanitiser, timeoutMs } = input;
  let timer: NodeJS.Timeout | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      controller.abort(new ProviderTimeout(`provider ${provider.name} timed out after ${timeoutMs} ms`));
      reject(new ProviderTimeout(`provider ${provider.name} timed out after ${timeoutMs} ms`));
    }, timeoutMs);
  });

  let results: ReadonlyMap<CheckId, CheckRunResult> | undefined;
  let failure: string | undefined;
  try {
    const running = Promise.resolve().then(() => provider.run(ctx));
    running.catch(() => undefined); // a late rejection after a timeout is not unhandled
    results = await Promise.race([running, timeout]);
  } catch (e) {
    failure = e instanceof ProviderTimeout ? e.message : `provider ${provider.name} threw: ${classifyPageOrBrowser(e).message}`;
  } finally {
    clearTimeout(timer);
    if (!controller.signal.aborted) controller.abort(new Error("provider finished"));
  }

  if (failure === undefined && !(results instanceof Map)) {
    failure = `provider ${provider.name} returned no map of results`;
  }

  if (failure === undefined && results !== undefined) {
    for (const r of results.values()) if (r !== undefined && r !== null && isSourced(r)) handlesOf(r.sourced, handles);
  }

  const declared = new Set(provider.checks.map((d) => d.id));
  if (failure === undefined && results !== undefined) {
    for (const id of results.keys()) {
      if (!declared.has(id)) throw new EngineBugError(`provider ${provider.name} returned a result for undeclared check ${id}`);
    }
  }

  // The guard budget for this provider's pieces starts when the provider has returned (3.3).
  const guard: DeriveOptions = {
    deadline: Date.now() + (input.guardTimeoutMs ?? GUARD_PROVIDER_TIMEOUT_MS),
    cache,
    ...(domLog === undefined ? {} : { domLog }),
    ...(input.privacyProbe === undefined ? {} : { probe: input.privacyProbe }),
  };
  const out: Observation[] = [];
  for (const def of provider.checks) {
    const opts = options.get(def.id) ?? {};
    const result = failure === undefined ? results?.get(def.id) : undefined;
    if (failure === undefined && result !== undefined && isSourced(result)) {
      out.push(await toSourcedObservation(target, { ...def, declared: snapshotDeclared(def) }, opts, result, sanitiser, guard));
    } else out.push(unsourcedObservation(def, opts, result));
  }
  return out;

  function unsourcedObservation(def: CheckDefinition, opts: Record<string, unknown>, result: CheckRunResult | undefined): Observation {
    if (failure !== undefined) {
      return errorObservation(
        { id: observationId(target.targetId, def.id), checkId: def.id, checkVersion: def.version, options: opts, targetId: target.targetId },
        "check_error",
        failure,
        sanitiser,
      );
    }
    if (result === undefined) {
      return errorObservation(
        { id: observationId(target.targetId, def.id), checkId: def.id, checkVersion: def.version, options: opts, targetId: target.targetId },
        "check_error",
        "no result",
        sanitiser,
      );
    }
    return toObservation(target.targetId, def, opts, result, sanitiser);
  }
}

/** Run every provider, in the order given, on one established target. */
export async function runProviders(
  target: ExaminableTarget,
  providers: readonly CheckProvider[],
  input: RunProvidersInput,
): Promise<Observation[]> {
  const out: Observation[] = [];
  for (const provider of providers) out.push(...(await runProvider(target, provider, input)));
  return out;
}
