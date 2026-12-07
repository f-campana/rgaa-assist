/**
 * Reading the sample file (spec 7, 7.1).
 *
 * M3 step 4 examines each page as loaded (`initial`) and in each declared
 * state (7.2 to 7.4), with the page's and the states' `expect`. It still
 * refuses, as invalid input, naming the field: `session` and
 * `pages[].authenticated: true` (saved sessions, M3 step 5) and
 * `model.enabled: true` ("supported from M6"). The ruleset must be one the
 * engine can load (`rgaa-4.1.2`).
 */
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { zodIssueText } from "./error-class.ts";
import { INITIAL_STATE_ID, SampleFileSchema } from "../schema/index.ts";
import type { Expect, SampleFile, Size, Step } from "../schema/index.ts";

/** Viewport used when the sample gives none. The schema has no default value, so the engine fixes it here. */
export const DEFAULT_VIEWPORT: Size = { width: 1280, height: 800 };

/** The rulesets M2 can run. */
export const SUPPORTED_RULESETS = ["rgaa-4.1.2"] as const;

export type SampleReadResult =
  | { ok: true; sample: SampleFile; sha256: string }
  | { ok: false; messages: string[] };

/** Parse, validate and check the M2 limits of a sample given as bytes. */
export function parseSample(bytes: Buffer | string): SampleReadResult {
  const buffer = typeof bytes === "string" ? Buffer.from(bytes, "utf8") : bytes;
  const sha256 = createHash("sha256").update(buffer).digest("hex");
  let json: unknown;
  try {
    json = JSON.parse(buffer.toString("utf8")) as unknown;
  } catch {
    return { ok: false, messages: ["sample: not valid JSON"] };
  }
  const parsed = SampleFileSchema.safeParse(json);
  if (!parsed.success) {
    return {
      ok: false,
      messages: parsed.error.issues.map((i) => `sample: ${zodIssueText(i)}`),
    };
  }
  const sample = parsed.data;
  const messages: string[] = [];
  if (!(SUPPORTED_RULESETS as readonly string[]).includes(sample.project.ruleset)) {
    // Fixed text: the supplied value is sample content and is never echoed.
    messages.push(`sample: project.ruleset: not supported; supported: ${SUPPORTED_RULESETS.join(", ")}`);
  }
  if (sample.session !== undefined) {
    messages.push("sample: session: saved sessions are supported from M3");
  }
  if (sample.model.enabled) {
    messages.push("sample: model.enabled: model use is supported from M6");
  }
  sample.pages.forEach((page, i) => {
    if (page.authenticated) messages.push(`sample: pages.${i}.authenticated (${page.id}): authenticated pages are supported from M3`);
  });
  if (messages.length > 0) return { ok: false, messages };
  return { ok: true, sample, sha256 };
}

/** Read a sample file from disk. A file that cannot be read is invalid input. */
export function readSample(path: string): SampleReadResult {
  let bytes: Buffer;
  try {
    bytes = readFileSync(path);
  } catch (e) {
    return { ok: false, messages: [`sample: cannot read ${path}: ${(e as NodeJS.ErrnoException).code ?? "read error"}`] };
  }
  return parseSample(bytes);
}

/**
 * One target to establish (7.4): `<pageId>/initial`, or `<pageId>/<stateId>`
 * for a declared state. Every target starts from a fresh context and the
 * page as loaded; a state replays only its own steps.
 */
export interface TargetSpec {
  targetId: string;
  pageId: string;
  url: string;
  /** The sample's viewport, applied when the context is created. */
  viewport: Size;
  /** The page's own `expect`, checked after loading, before any step (7.3). */
  pageExpect?: Expect;
  /** A declared state: its steps and its `expect`. Absent for `initial`. */
  state?: { steps: readonly Step[]; expect: Expect };
}

/**
 * The targets of a sample: for each page in order, `initial` first, then
 * each declared state in the order written. The order changes nothing: no
 * target inherits anything from another (7.4).
 */
export function targetsOf(sample: SampleFile): TargetSpec[] {
  const viewport = sample.viewport ?? DEFAULT_VIEWPORT;
  return sample.pages.flatMap((page) => {
    const base = {
      pageId: page.id,
      url: page.url,
      viewport,
      ...(page.expect === undefined ? {} : { pageExpect: page.expect }),
    };
    return [
      { targetId: `${page.id}/${INITIAL_STATE_ID}`, ...base },
      ...page.states.map((state) => ({
        targetId: `${page.id}/${state.id}`,
        ...base,
        state: { steps: state.steps, expect: state.expect },
      })),
    ];
  });
}
