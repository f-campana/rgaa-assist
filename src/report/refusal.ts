/**
 * Reporter refusals (report structure section 0, privacy design 3.3 and 3.4).
 *
 * A refusal is a fixed code and a fixed English message from the table below.
 * The message never quotes `run.json` text, a path, or a parser error: the
 * run file is untrusted, and its ruleset values are part of that. The intended
 * exit code is 2, and nothing is written when the reporter refuses.
 */

export const REFUSAL_EXIT_CODE = 2;

export const REFUSAL_MESSAGES = {
  /** Step 1: the run file could not be read. */
  run_unreadable: "The run file could not be read. Nothing was written.",
  /** Step 1: the run file is not UTF-8 JSON. */
  run_not_json: "The run file is not valid JSON. Nothing was written.",
  /** Step 1: the run file does not match the run schema (R17). */
  run_schema_invalid: "The run file does not match the run schema. Nothing was written.",
  /** Step 2: the bundled criteria catalogue could not be read. */
  catalogue_unreadable: "The bundled RGAA criteria file could not be read. Nothing was written.",
  /** Step 2: the bundled criteria catalogue differs from the recorded sha256. */
  catalogue_changed: "The bundled RGAA criteria file differs from the recorded version. Nothing was written.",
  /** Step 2: Q98, G6 (a): a ruleset id, version or source commit differs from the catalogue's (R18). */
  ruleset_mismatch:
    "The run file names a ruleset id, version or source commit that differs from the bundled RGAA 4.1.2 catalogue. Nothing was written.",
  /** Q70, D1 (a): the run file references files (R5). */
  file_reference:
    "The run file references evidence files, which this version of the reporter does not accept. Nothing was written.",
} as const;

export type RefusalCode = keyof typeof REFUSAL_MESSAGES;

export interface Refusal {
  readonly ok: false;
  readonly code: RefusalCode;
  readonly message: string;
  readonly exitCode: typeof REFUSAL_EXIT_CODE;
}

export function refuse(code: RefusalCode): Refusal {
  return { ok: false, code, message: REFUSAL_MESSAGES[code], exitCode: REFUSAL_EXIT_CODE };
}
