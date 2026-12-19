/**
 * The reporter's input checks: steps 1 and 2 of privacy design 3.3, before any
 * output-state step. Nothing here writes anything.
 *
 * 1. Read `run.json`, check Unicode, then validate against the run schema (R17).
 * 2. a. Read the bundled catalogue (sha256 checked) and match the run's
 *       ruleset id, version and source commit to it (Q98, G6 a; R18).
 *    b. Refuse file references (Q70, D1 a; R5).
 *    c. The consistency rules C1 to C8 (Q99, Q100), supplied by the caller
 *       through `consistency` (piece P2). They run only on a run that passed
 *       everything above.
 *
 * Every refusal is a fixed code and message (`refusal.ts`), exit 2 intended,
 * and never quotes `run.json` text.
 */
import { readFileSync } from "node:fs";
import { RunFileSchema, type RunFile } from "../schema/run.ts";
import type { SampleFile, SampleFileInput } from "../schema/sample.ts";
import { readCatalogue, type Catalogue, type CatalogueSource } from "./catalogue.ts";
import { checkConsistency } from "./consistency.ts";
import { refuse, type Refusal } from "./refusal.ts";

export interface AcceptedRun {
  readonly ok: true;
  readonly run: RunFile;
  readonly catalogue: Catalogue;
}

export type RunInputResult = AcceptedRun | Refusal;

/**
 * The seam for P2: checks a schema-valid, version-matched run against the
 * catalogue and returns `undefined` when it passes, or the refusal of the
 * first failing rule. Its refusals follow the same rules (fixed message, no
 * `run.json` text).
 */
export type ConsistencyCheck = (run: RunFile, catalogue: Catalogue) => Refusal | undefined;

export interface RunInputOptions {
  /** Where to read the catalogue from (tests). Defaults to the vendored file. */
  readonly catalogue?: CatalogueSource;
  /**
   * C1 to C8 (P2). `checkRunBytes` and `readRunInput` run it only when given;
   * `checkRun` and `readRun` default it to `checkConsistency`.
   */
  readonly consistency?: ConsistencyCheck;
}

// In Unicode mode a valid pair is a single code point outside the surrogate range.
const LONE_SURROGATE = /\p{Surrogate}/u;

/**
 * JSON escapes can introduce unpaired surrogates even in valid UTF-8 bytes.
 * Check every key and value before schema parsing. Options can nest arbitrarily.
 */
function hasInvalidUnicode(data: unknown): boolean {
  const pending = [data];
  while (pending.length > 0) {
    const value = pending.pop();
    if (typeof value === "string") {
      if (LONE_SURROGATE.test(value)) return true;
    } else if (Array.isArray(value)) {
      for (const item of value) pending.push(item);
    } else if (value !== null && typeof value === "object") {
      for (const [key, item] of Object.entries(value)) {
        if (LONE_SURROGATE.test(key)) return true;
        pending.push(item);
      }
    }
  }
  return false;
}

/**
 * z.url validates HTTP(S) but also strips whitespace. S4 displays the
 * saved strings verbatim. Restore only those fields after validation,
 * keeping the schema's defaults for fields omitted from the saved sample.
 */
function restoreSavedUrls(sample: SampleFile, saved: SampleFileInput): void {
  for (const [i, document] of (saved.documents ?? []).entries()) {
    sample.documents[i]!.url = document.url;
  }
  for (const [i, page] of saved.pages.entries()) {
    const parsedPage = sample.pages[i]!;
    parsedPage.url = page.url;
    if (page.expect?.url !== undefined) parsedPage.expect!.url = page.expect.url;
    for (const [j, state] of (page.states ?? []).entries()) {
      const parsedState = parsedPage.states[j]!;
      if (state.expect.url !== undefined) parsedState.expect.url = state.expect.url;
      for (const [k, step] of state.steps.entries()) {
        if ("navigate" in step) parsedState.steps[k] = { navigate: step.navigate };
      }
    }
  }
}

/** Step 1, from bytes: decode, parse and validate. */
export function parseRun(bytes: Uint8Array): { readonly ok: true; readonly run: RunFile } | Refusal {
  let data: unknown;
  try {
    data = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
  } catch {
    return refuse("run_not_json");
  }
  if (hasInvalidUnicode(data)) return refuse("run_unicode_invalid");
  const parsed = RunFileSchema.safeParse(data);
  if (!parsed.success) return refuse("run_schema_invalid");
  restoreSavedUrls(parsed.data.sample, (data as { sample: SampleFileInput }).sample);
  return { ok: true, run: parsed.data };
}

/** Q98, G6 (a): every ruleset id, version and source commit equals the catalogue's. */
export function rulesetMatches(run: RunFile, catalogue: Catalogue): boolean {
  const { id, version } = run.statements.covered.ruleset;
  if (id !== catalogue.rulesetId || version !== catalogue.version) return false;
  for (const r of run.manifest.rulesets) {
    if (r.id !== catalogue.rulesetId || r.version !== catalogue.version || r.sourceCommit !== catalogue.sourceCommit) {
      return false;
    }
  }
  if (run.reduced.some((r) => r.ruleset !== catalogue.rulesetId)) return false;
  if (run.findings.some((f) => f.ruleset !== catalogue.rulesetId)) return false;
  return true;
}

/** Q70, D1 (a): any `evidence[].file`, or a non-empty `evidenceFiles`. */
export function hasFileReference(run: RunFile): boolean {
  if (run.evidenceFiles.length > 0) return true;
  return run.observations.some((o) => o.evidence.some((e) => e.file !== undefined));
}

/** Steps 1 and 2 on run bytes already read. */
export function checkRunBytes(bytes: Uint8Array, options: RunInputOptions = {}): RunInputResult {
  const parsed = parseRun(bytes);
  if (!parsed.ok) return parsed;
  const cat = readCatalogue(options.catalogue);
  if (!cat.ok) return cat;
  if (!rulesetMatches(parsed.run, cat.catalogue)) return refuse("ruleset_mismatch");
  if (hasFileReference(parsed.run)) return refuse("file_reference");
  const inconsistent = options.consistency?.(parsed.run, cat.catalogue);
  if (inconsistent !== undefined) return inconsistent;
  return { ok: true, run: parsed.run, catalogue: cat.catalogue };
}

/** Steps 1 and 2: read `run.json` at `path` and check it. Writes nothing. */
export function readRunInput(path: string, options: RunInputOptions = {}): RunInputResult {
  let bytes: Uint8Array;
  try {
    bytes = readFileSync(path);
  } catch {
    return refuse("run_unreadable");
  }
  return checkRunBytes(bytes, options);
}

/**
 * The reporter's entry points: steps 1 and 2 with C1 to C8 (`checkConsistency`)
 * as the default consistency check. A caller may still pass its own.
 */
export function checkRun(bytes: Uint8Array, options: RunInputOptions = {}): RunInputResult {
  return checkRunBytes(bytes, { consistency: checkConsistency, ...options });
}

/** `readRunInput` with C1 to C8 by default. Writes nothing. */
export function readRun(path: string, options: RunInputOptions = {}): RunInputResult {
  return readRunInput(path, { consistency: checkConsistency, ...options });
}
