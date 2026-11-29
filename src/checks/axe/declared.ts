/**
 * Check-owned text of the axe adapter (M3 privacy design 3.2, 3.3, 3.6),
 * declared on each check definition at load time, before any page exists.
 * Built from the installed axe-core's own rule metadata (fixed per axe
 * version): each rule's `help` text and the ids of its checks. Nothing here
 * comes from a page.
 *
 * - Notes of axe nodes carry the rule id, its `help` text and the failing (or
 *   undecided) axe check ids, as enumeration slots. axe's messages are page
 *   derived (E3) and are never written.
 * - The fault fingerprint's label is the sorted set of failing check ids
 *   (`checks:<id>,<id>`), so every subset of the rule's checks is declared.
 */
import { createRequire } from "node:module";

interface AuditRule {
  id: string;
  any: readonly (string | { id: string })[];
  all: readonly (string | { id: string })[];
  none: readonly (string | { id: string })[];
}
interface AxeInNode {
  _audit: { rules: readonly AuditRule[]; data: { rules: Record<string, { help?: string } | undefined> } };
}

const axe = createRequire(import.meta.url)("axe-core") as AxeInNode;

/** The enumeration of a rule's axe check ids. */
export const CHECK_ENUM = "axe-check";

const PLACEHOLDER = /\{\d+\}/;

/** The ids of a rule's checks, from axe-core's metadata, in rule order. */
export function ruleCheckIds(ruleId: string): readonly string[] {
  const r = axe._audit.rules.find((x) => x.id === ruleId);
  if (r === undefined) return [];
  return [...new Set([...r.any, ...r.all, ...r.none].map((c) => (typeof c === "string" ? c : c.id)))];
}

/** The rule's `help` text, or `""` when absent or when it would read as a placeholder. */
export function ruleHelp(ruleId: string): string {
  const help = axe._audit.data.rules[ruleId]?.help ?? "";
  return PLACEHOLDER.test(help) ? "" : help;
}

const slots = (n: number): string => Array.from({ length: n }, (_, i) => `{${i}}`).join(", ");

/** The note of a node axe reported as failing, with `n` check id slots. */
export function violationTemplate(ruleId: string, n: number): string {
  const help = ruleHelp(ruleId);
  const head = `Failed axe-core rule ${ruleId}${help ? ` (${help})` : ""}.`;
  return n === 0 ? head : `${head} Failing check(s): ${slots(n)}.`;
}

/** The note of a node axe could not decide, with `n` check id slots. */
export function incompleteTemplate(ruleId: string, n: number): string {
  const help = ruleHelp(ruleId);
  const head = `Could not be decided by axe-core rule ${ruleId}${help ? ` (${help})` : ""}.`;
  return n === 0 ? head : `${head} Undecided check(s): ${slots(n)}.`;
}

/** `{0}` nodes examined, `{1}` listed, `{2}` the cap. */
export const passTemplate = (ruleId: string): string =>
  `{0} element(s) examined by axe-core rule ${ruleId}, none faulty; {1} locator(s) listed (cap {2}), as a JSON array.`;

/** `{0}` frames tested. */
export const inapplicableTemplate = (ruleId: string): string =>
  `axe-core rule ${ruleId} found no matching element in the frames examined: the main document and {0} frame(s).`;

/** A frame axe reported as not analysed (`frame-tested` left undecided). */
export const UNTESTED_FRAME_TEMPLATE = "Frame not analysed, scope incomplete: axe could not analyse the document of this frame (no result came back from it).";
/** `{0}` the frame's address. */
export const UNREADABLE_FRAME_TEMPLATE = "Frame not analysed, scope incomplete: frame {0}: the engine could not run a script in this frame.";
/** `{0}` the frame's address, `{1}` the probe timeout in ms. */
export const BLOCKED_FRAME_TEMPLATE =
  "Frame not analysed, scope incomplete: frame {0}: scripts do not run in this frame (a timer did not fire within {1} ms), for example a sandboxed frame without allow-scripts.";

/** The fingerprint label of a fault: the sorted, distinct failing check ids. */
export const fingerprintLabel = (ids: readonly string[]): string => `checks:${[...new Set(ids)].sort().join(",")}`;

function subsets(ids: readonly string[]): string[][] {
  let out: string[][] = [[]];
  for (const id of ids) out = out.concat(out.map((s) => [...s, id]));
  return out;
}

/** Everything a rule's check may write: templates, labels, enumerations. */
export function declaredFor(ruleId: string): { templates: string[]; fingerprintLabels: string[]; enumerations: Record<string, string[]> } {
  const ids = ruleCheckIds(ruleId);
  const templates: string[] = [];
  for (let n = 0; n <= ids.length; n++) templates.push(violationTemplate(ruleId, n), incompleteTemplate(ruleId, n));
  templates.push(passTemplate(ruleId), inapplicableTemplate(ruleId), UNTESTED_FRAME_TEMPLATE, UNREADABLE_FRAME_TEMPLATE, BLOCKED_FRAME_TEMPLATE);
  return {
    templates,
    fingerprintLabels: subsets(ids).map(fingerprintLabel),
    enumerations: { [CHECK_ENUM]: [...ids] },
  };
}
