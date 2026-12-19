/**
 * The reporter's input checks: steps 1 and 2 of privacy design 3.3, before any
 * output-state step. Nothing here writes anything.
 *
 * 1. Read `run.json`, check Unicode, then validate against the run schema (R17).
 * 2. a. Read the bundled catalogue (sha256 checked) and match the run's
 *       ruleset id, version and source commit to it (Q98, G6 a; R18).
 *    b. Refuse file references (Q70, D1 a; R5).
 *    c. Apply C1 to C8 in order (Q99, Q100).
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

/** Returns the first consistency refusal, or undefined when all eight rules pass. */
export type ConsistencyCheck = (run: RunFile, catalogue: Catalogue) => Refusal | undefined;

export interface RunInputOptions {
  /** Where to read the catalogue from (tests). Defaults to the vendored file. */
  readonly catalogue?: CatalogueSource;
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

/** Steps 1 to 2b only. The parsed run still needs C1 to C8 before reporting. */
export function checkRunBeforeConsistency(
  bytes: Uint8Array,
  options: RunInputOptions = {},
): { readonly ok: true; readonly parsedRun: RunFile; readonly catalogue: Catalogue } | Refusal {
  const parsed = parseRun(bytes);
  if (!parsed.ok) return parsed;
  const cat = readCatalogue(options.catalogue);
  if (!cat.ok) return cat;
  if (!rulesetMatches(parsed.run, cat.catalogue)) return refuse("ruleset_mismatch");
  if (hasFileReference(parsed.run)) return refuse("file_reference");
  return { ok: true, parsedRun: parsed.run, catalogue: cat.catalogue };
}

/** All input checks, including C1 to C8, on bytes already read. */
export function checkRun(bytes: Uint8Array, options: RunInputOptions = {}): RunInputResult {
  const input = checkRunBeforeConsistency(bytes, options);
  if (!input.ok) return input;
  const { parsedRun: run, catalogue } = input;
  return checkConsistency(run, catalogue) ?? { ok: true, run, catalogue };
}

/** Read the saved run and apply all input checks. Writes nothing. */
export function readRun(path: string, options: RunInputOptions = {}): RunInputResult {
  let bytes: Uint8Array;
  try {
    bytes = readFileSync(path);
  } catch {
    return refuse("run_unreadable");
  }
  return checkRun(bytes, options);
}
