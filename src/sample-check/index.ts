/**
 * The sample check (spec 7.5, Q10), as a module outside the engine.
 *
 * It reads a sample that already passed the schema and returns warnings. It
 * never blocks a run and never echoes sample values: every message is fixed
 * text, built from ids the schema already restricts (`LocalIdSchema`) or from
 * counts. A page's `url`, a locator, a step value and a document address are
 * never printed.
 *
 * Rules of 7.5 checked from the file and the schema alone (the five warnings
 * of `checkSample`, run through `src/rulesets/shared/check-sample.ts`):
 * 1. a fixed page kind that is neither present nor listed in `absentKinds`;
 * 2. a declared service with no page;
 * 3. a declared process with a step that is not in `pages`;
 * 4. a `process_step` page that belongs to no declared process;
 * 5. fewer random pages than 10% of the other pages, rounded up (pages are
 *    counted, not states; a page is random only when `random` is its only kind).
 *
 * Rules of 7.5 that cannot be checked, and why (listed in every output, see
 * `CANNOT_CHECK`):
 * - whether the declared services and processes are all the site has: the
 *   file holds only what its author declared, and the tool reads nothing
 *   else about the site;
 * - whether pages marked `distinct_template` represent the site's variety:
 *   the mark is a claim by the author and the tool does not compare templates;
 * - whether pages marked `random` were chosen at random: the file does not
 *   record how pages were chosen, and a choice cannot be audited afterwards;
 * - anything about the listed `documents`: they are listed for the human and
 *   never examined (Q28).
 *
 * Q70 and Q80 item 4, the screenshot notice: v1 takes no screenshot on any
 * target, with or without the saved session. `capture.screenshots` and
 * `capture.mask` stay in the schema but have no effect. The check tells the
 * author so when either is written in the file. Presence is read from the
 * raw JSON, because the schema fills in `screenshots: false` and `mask: []`
 * and the parsed sample can no longer tell a written setting from the default.
 * An explicit `capture.screenshots` (true or false) or `capture.mask` is a
 * setting that does nothing in v1; leaving them unset is the same outcome
 * and is the intended state.
 */
import { checkSample } from "../rulesets/shared/check-sample.ts";
import { SAMPLE_UNVERIFIABLE } from "../schema/index.ts";
import type { SampleFile, SampleWarning } from "../schema/index.ts";

/** A 7.5 rule the check cannot verify, with the reason. `statement` is one of `SAMPLE_UNVERIFIABLE`. */
export interface CannotCheck {
  statement: (typeof SAMPLE_UNVERIFIABLE)[number];
  reason: string;
}

export const CANNOT_CHECK: readonly CannotCheck[] = [
  { statement: SAMPLE_UNVERIFIABLE[0], reason: "the file holds only what its author declared; the tool reads nothing else about the site" },
  { statement: SAMPLE_UNVERIFIABLE[1], reason: "the mark is the author's claim; the tool does not compare templates" },
  { statement: SAMPLE_UNVERIFIABLE[2], reason: "the file does not record how pages were chosen" },
  { statement: SAMPLE_UNVERIFIABLE[3], reason: "documents are listed for the human and never examined" },
];

/** The Q70 notice. Fixed text, printed whenever a capture setting is written in the sample. */
export const SCREENSHOT_NOTICE = [
  "No screenshots in v1 (Q70): no screenshot is taken on any target, with or without the saved session.",
  "A capture.screenshots setting written in the sample, true or false, and a capture.mask setting have no effect.",
  "Leaving them unset gives the same result, and is the intended state.",
] as const;

/** A page whose sample sets a capture field explicitly. Ids only. */
export interface CaptureSetting {
  page: string;
  screenshots: boolean;
  mask: boolean;
}

export interface SampleCheckResult {
  warnings: SampleWarning[];
  /** Pages with an explicit capture setting. Non-empty means `SCREENSHOT_NOTICE` applies. */
  captureSettings: CaptureSetting[];
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

/**
 * Pages of the raw sample that write `capture.screenshots` or `capture.mask`.
 * Page ids come from the validated sample (same order as the raw `pages`).
 */
export function captureSettingsOf(sample: SampleFile, raw: unknown): CaptureSetting[] {
  if (!isRecord(raw) || !Array.isArray(raw["pages"])) return [];
  const found: CaptureSetting[] = [];
  raw["pages"].forEach((rawPage: unknown, i) => {
    const page = sample.pages[i];
    if (page === undefined || !isRecord(rawPage) || !isRecord(rawPage["capture"])) return;
    const screenshots = "screenshots" in rawPage["capture"];
    const mask = "mask" in rawPage["capture"];
    if (screenshots || mask) found.push({ page: page.id, screenshots, mask });
  });
  return found;
}

/**
 * The Q70 warnings for the run file (`runAudit`): one `capture_setting_ignored`
 * per page that writes a capture setting, in page order. Same logic as the
 * sample check's notice (`captureSettingsOf`), ids only.
 */
export function captureWarnings(sample: SampleFile, raw: unknown): SampleWarning[] {
  return captureSettingsOf(sample, raw).map((c) => ({ code: "capture_setting_ignored", page: c.page }));
}

/** Run the check. `raw` is the parsed JSON the sample came from (before defaults). */
export function checkSampleFile(sample: SampleFile, raw: unknown): SampleCheckResult {
  return { warnings: checkSample(sample), captureSettings: captureSettingsOf(sample, raw) };
}

/** A fixed sentence for a warning. Ids and counts only. */
export function describeWarning(w: SampleWarning): string {
  switch (w.code) {
    case "fixed_kind_missing":
      return `fixed page kind "${w.kind}" is neither in the sample nor listed in absentKinds`;
    case "service_without_page":
      return `service "${w.service}" has no page`;
    case "process_step_not_in_pages":
      return `process "${w.process}" lists step "${w.step}", which is not a page of the sample`;
    case "process_step_without_process":
      return `page "${w.page}" is a process step but no process lists it`;
    case "capture_setting_ignored":
      return `page "${w.page}" sets a capture setting; it has no effect in v1 (Q70)`;
    case "too_few_random_pages":
      return `${w.randomPages} random pages for ${w.otherPages} other pages; at least ${w.required} are asked for`;
  }
}

/** The report lines: warnings, the screenshot notice when it applies, and the list of what cannot be checked. */
export function formatSampleCheck(result: SampleCheckResult): string[] {
  const lines: string[] = [];
  if (result.warnings.length === 0) lines.push("Warnings: none.");
  else {
    lines.push(`Warnings: ${result.warnings.length}`);
    for (const w of result.warnings) lines.push(`  ${w.code}: ${describeWarning(w)}`);
  }
  if (result.captureSettings.length > 0) {
    lines.push("");
    lines.push("Screenshot settings:");
    for (const l of SCREENSHOT_NOTICE) lines.push(`  ${l}`);
    for (const c of result.captureSettings) {
      const fields = [c.screenshots ? "capture.screenshots" : "", c.mask ? "capture.mask" : ""].filter((f) => f !== "");
      lines.push(`  page "${c.page}" sets ${fields.join(" and ")}`);
    }
  }
  lines.push("");
  lines.push("What the sample check cannot verify:");
  for (const c of CANNOT_CHECK) lines.push(`  - ${c.statement} (${c.reason})`);
  return lines;
}
