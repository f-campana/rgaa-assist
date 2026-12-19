/**
 * Reporter refusals (report structure section 0, privacy design 3.3 and 3.4).
 *
 * A refusal is a fixed code and a fixed English message from the table below.
 * The message never quotes `run.json` text, a path, or a parser error: the
 * run file is untrusted, and its ruleset values are part of that. The intended
 * exit code is 2, and nothing is written when the reporter refuses.
 */

export const REFUSAL_EXIT_CODE = 2;

const REFUSAL_REASONS = {
  /** Step 1: the run file could not be read. */
  run_unreadable: "The run file could not be read.",
  /** Step 1: the run file is not UTF-8 JSON. */
  run_not_json: "The run file is not valid JSON.",
  /** Step 1: a parsed string or object key contains an unpaired surrogate. */
  run_unicode_invalid: "The run file contains invalid Unicode.",
  /** Step 1: the run file does not match the run schema (R17). */
  run_schema_invalid: "The run file does not match the run schema.",
  /** Step 2: the bundled criteria catalogue could not be read. */
  catalogue_unreadable: "The bundled RGAA criteria file could not be read.",
  /** Step 2: the bundled criteria catalogue differs from the recorded sha256. */
  catalogue_changed: "The bundled RGAA criteria file differs from the recorded version.",
  /** Step 2: Q98, G6 (a): a ruleset id, version or source commit differs from the catalogue's (R18). */
  ruleset_mismatch:
    "The run file names a ruleset id, version or source commit that differs from the bundled RGAA 4.1.2 catalogue.",
  /** Q70, D1 (a): the run file references files (R5). */
  file_reference:
    "The run file references evidence files, which this version of the reporter does not accept.",
  /** Step 2 c: consistency rule C1 (report structure section 0, R22). */
  consistency_c1: "The run file's records are inconsistent (rule C1: catalogue).",
  /** Step 2 c: consistency rule C2 (report structure section 0, R22). */
  consistency_c2: "The run file's records are inconsistent (rule C2: one record per identity).",
  /** Step 2 c: consistency rule C3 (report structure section 0, R22). */
  consistency_c3: "The run file's records are inconsistent (rule C3: a target in its page).",
  /** Step 2 c: consistency rule C4 (report structure section 0, R22). */
  consistency_c4: "The run file's records are inconsistent (rule C4: a test in its criterion).",
  /** Step 2 c: consistency rule C5 (report structure section 0, R22). */
  consistency_c5: "The run file's records are inconsistent (rule C5: an observation on its finding's target).",
  /** Step 2 c: consistency rule C6 (report structure section 0, R22). */
  consistency_c6: "The run file's records are inconsistent (rule C6: pages and process steps).",
  /** Step 2 c: consistency rule C7 (report structure section 0, R22). */
  consistency_c7: "The run file's records are inconsistent (rule C7: the chain matches in both directions).",
  /** Step 2 c: consistency rule C8 (report structure section 0, R22). */
  consistency_c8: "The run file's records are inconsistent (rule C8: states and process membership against the owning page).",
  /** Step 3: Q96 (b): the output name exists as anything (R14). */
  output_exists:
    "The output already exists in the run folder (as a file, a link or a folder). It was left unchanged.",
  /** Step 4: Q96 (b): `evidence/` exists and is not an empty directory (R5). */
  evidence_unusable:
    "The run folder's evidence entry is not an empty folder (it is a file, a link, or a folder that holds entries). It was left unchanged.",
  /** Step 5, item 3: `link()` found the output name taken: another reporter published first (R10, R14). */
  output_exists_at_publish:
    "The output already exists: another reporter published it first. It was left unchanged.",
  /** Step 5, item 2: two fresh temporary names were both taken. */
  partial_name_taken:
    "Two temporary file names in the run folder were already taken.",
} as const;

export type RefusalCode = keyof typeof REFUSAL_REASONS;
export type Scope = "report" | "audit";

// An audit already wrote run.json and may have published the grid. Its
// caller adds the precise scope after all notices for the failed output.
export function failureMessage(reason: string, scope: Scope): string {
  return scope === "audit" ? reason : reason + " This reporter published nothing.";
}

export function refusalMessage(code: RefusalCode, scope: Scope): string {
  const reason = REFUSAL_REASONS[code];
  if (code === "output_exists_at_publish" || code === "partial_name_taken") return failureMessage(reason, scope);
  return scope === "audit" ? reason : reason + " Nothing was written.";
}

export const REFUSAL_MESSAGES = Object.fromEntries(
  (Object.keys(REFUSAL_REASONS) as RefusalCode[]).map(code => [code, refusalMessage(code, "report")]),
) as Readonly<Record<RefusalCode, string>>;

export interface Refusal {
  readonly ok: false;
  readonly code: RefusalCode;
  readonly message: string;
  readonly exitCode: typeof REFUSAL_EXIT_CODE;
}

export function refuse(code: RefusalCode): Refusal {
  return { ok: false, code, message: REFUSAL_MESSAGES[code], exitCode: REFUSAL_EXIT_CODE };
}
