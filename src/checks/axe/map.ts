/**
 * Turns axe-core results into check results (spec 8.3, 8.5). Pure: no browser,
 * no files. The provider (`index.ts`) gathers the axe results and the frames
 * that could not be analysed, and this module decides what each rule says.
 *
 * Every result is sourced (M3 privacy design 3.2, 3.3, 3.6): evidence and
 * fingerprints are references and typed derivations, and the engine reads,
 * judges and writes every page-derived piece. An axe node is the source
 * `{ node: { axeTarget } }`, accepted by the engine only under its identity
 * condition (3.3); a node whose identity cannot be established is withheld
 * there, never re-derived here. axe's messages are page derived (E3) and are
 * never written: a node's note carries the rule's `help` text and the failing
 * axe check ids, declared in `declared.ts`. Legacy fields stay empty.
 */
import type { Frame } from "playwright";
import type { AxeResults, NodeResult, Result } from "axe-core";
import type { CheckFailure, CheckResult, CheckRunResult, Derivation, Source, SourcedEvidence, SourcedFingerprint } from "../types.ts";
import {
  BLOCKED_FRAME_TEMPLATE,
  CHECK_ENUM,
  UNREADABLE_FRAME_TEMPLATE,
  UNTESTED_FRAME_TEMPLATE,
  fingerprintLabel,
  inapplicableTemplate,
  incompleteTemplate,
  passTemplate,
  ruleCheckIds,
  violationTemplate,
} from "./declared.ts";

/** A frame whose document axe did not analyse. */
export type ScopeGap =
  /** axe reported the frame element (`frame-tested` left undecided): its axe target. */
  | { readonly kind: "untested"; readonly target: readonly unknown[] }
  /** The engine could not run a script in the frame. */
  | { readonly kind: "unreadable"; readonly frame: Frame }
  /** Scripts do not run in the frame (no timer fired within `timeoutMs`). */
  | { readonly kind: "blocked"; readonly frame: Frame; readonly timeoutMs: number };

export interface MapOptions {
  /** At most this many locators are listed in a `scope_examined` evidence of a `no_fault`. */
  passLocatorCap: number;
}

/** The id of the extra rule that reports frames axe could not analyse. It is a scope probe, not a check. */
export const SCOPE_PROBE_RULE = "frame-tested";

export function reportedIn(results: AxeResults, ruleId: string): { list: keyof Pick<AxeResults, "violations" | "incomplete" | "passes" | "inapplicable">; result: Result }[] {
  const out: { list: "violations" | "incomplete" | "passes" | "inapplicable"; result: Result }[] = [];
  for (const list of ["violations", "incomplete", "passes", "inapplicable"] as const) {
    for (const r of results[list]) if (r.id === ruleId) out.push({ list, result: r });
  }
  return out;
}

/** Frames axe reported as not analysed (`frame-tested` nodes left undecided), as gaps. */
export function untestedFramesOf(results: AxeResults): ScopeGap[] {
  const gaps: ScopeGap[] = [];
  for (const { list, result } of reportedIn(results, SCOPE_PROBE_RULE)) {
    if (list !== "incomplete") continue;
    for (const node of result.nodes) gaps.push({ kind: "untested", target: targetOf(node) });
  }
  return gaps;
}

/** How many frames axe did analyse: nodes of `frame-tested` that were decided (passed). */
export function testedFrameCount(results: AxeResults): number {
  let n = 0;
  for (const { list, result } of reportedIn(results, SCOPE_PROBE_RULE)) if (list === "passes") n += result.nodes.length;
  return n;
}

/** The node's axe target as given; a missing one is an empty chain, which the engine withholds. */
function targetOf(node: NodeResult): readonly unknown[] {
  const t: unknown = node.target;
  return Array.isArray(t) ? (t as unknown[]) : [];
}

const axeSource = (node: NodeResult): Source => ({ node: { axeTarget: targetOf(node) } });
const locatorD = (source: Source): Derivation => ({ source, kind: "locator" });
const outerD = (source: Source): Derivation => ({ source, kind: "snippet", shape: "outer" });

/**
 * The node's failing (or undecided) axe check ids that the rule declares, in
 * the order axe gave them, each once. An id the rule does not declare (page
 * tampering, a metadata mismatch) is left out, never written.
 */
export function checkIdsOf(ruleId: string, node: NodeResult): string[] {
  const known = new Set(ruleCheckIds(ruleId));
  const checks = [...(node.any ?? []), ...(node.all ?? []), ...(node.none ?? [])] as unknown[];
  const ids = checks.map((c) => (typeof c === "object" && c !== null ? (c as { id?: unknown }).id : undefined));
  return [...new Set(ids.filter((id): id is string => typeof id === "string" && known.has(id)))];
}

function nodeEvidence(ruleId: string, node: NodeResult, list: "violations" | "incomplete"): SourcedEvidence {
  const source = axeSource(node);
  const ids = checkIdsOf(ruleId, node);
  const template = list === "violations" ? violationTemplate(ruleId, ids.length) : incompleteTemplate(ruleId, ids.length);
  return {
    kind: "dom_node",
    locator: locatorD(source),
    snippet: outerD(source),
    note: { template, slots: ids.map((value) => ({ enumeration: CHECK_ENUM, value })) },
  };
}

function gapEvidence(gap: ScopeGap): SourcedEvidence {
  if (gap.kind === "untested") {
    const source: Source = { node: { axeTarget: gap.target } };
    return { kind: "scope_examined", locator: locatorD(source), snippet: outerD(source), note: { template: UNTESTED_FRAME_TEMPLATE, slots: [] } };
  }
  const url: Derivation = { source: { frame: { frame: gap.frame } }, kind: "frameUrl" };
  if (gap.kind === "unreadable") return { kind: "scope_examined", note: { template: UNREADABLE_FRAME_TEMPLATE, slots: [url] } };
  return { kind: "scope_examined", note: { template: BLOCKED_FRAME_TEMPLATE, slots: [url, gap.timeoutMs] } };
}

/**
 * The fault fingerprint (3.6, E5): the label is the sorted failing check ids;
 * the parts are each violation node's `outer` derivation, guarded by the
 * engine as a composite. Never a hash of axe's raw `node.html`.
 */
export function faultFingerprint(ruleId: string, nodes: readonly NodeResult[]): SourcedFingerprint {
  return { label: fingerprintLabel(nodes.flatMap((n) => checkIdsOf(ruleId, n))), parts: nodes.map((n) => outerD(axeSource(n))) };
}

function nodesOf(results: AxeResults, ruleId: string, list: "violations" | "incomplete" | "passes"): NodeResult[] {
  return reportedIn(results, ruleId)
    .filter((r) => r.list === list)
    .flatMap((r) => r.result.nodes);
}

/** A sourced result: legacy fields empty, so the engine reads only the sources. */
function sourced(outcome: CheckResult["outcome"], evidence: SourcedEvidence[], fingerprint?: SourcedFingerprint): CheckResult {
  return { outcome, evidence: [], fingerprint: "", sourced: fingerprint === undefined ? { evidence } : { evidence, fingerprint } };
}

/** The declared failure of a rule axe-core reported in no list (an id from the rule list, never page text). */
export function ruleNotReportedMessage(ruleId: string): string {
  return `rule not reported: axe-core gave no result for ${ruleId} in any list`;
}

/** What one rule says, given every list axe filled and the gaps in scope. */
export function mapRule(ruleId: string, results: AxeResults, gaps: readonly ScopeGap[], testedFrames: number, opts: MapOptions): CheckRunResult {
  const reported = reportedIn(results, ruleId);
  if (reported.length === 0) {
    const f: CheckFailure = { outcome: "error", kind: "check_error", message: ruleNotReportedMessage(ruleId), declared: true };
    return f;
  }
  const violations = nodesOf(results, ruleId, "violations");
  const incomplete = nodesOf(results, ruleId, "incomplete");
  const passes = nodesOf(results, ruleId, "passes");
  const gapNotes = gaps.map(gapEvidence);

  if (violations.length > 0) {
    const evidence = [
      ...violations.map((n) => nodeEvidence(ruleId, n, "violations")),
      ...incomplete.map((n) => nodeEvidence(ruleId, n, "incomplete")),
      ...gapNotes,
    ];
    return sourced("fault", evidence, faultFingerprint(ruleId, violations));
  }
  if (incomplete.length > 0) {
    return sourced("cannot_tell", [...incomplete.map((n) => nodeEvidence(ruleId, n, "incomplete")), ...gapNotes]);
  }
  if (passes.length > 0) {
    const shown = passes.slice(0, opts.passLocatorCap);
    const scope: SourcedEvidence = {
      kind: "scope_examined",
      locatorList: shown.map((n) => locatorD(axeSource(n))),
      note: { template: passTemplate(ruleId), slots: [passes.length, shown.length, opts.passLocatorCap] },
    };
    return gaps.length > 0 ? sourced("cannot_tell", [scope, ...gapNotes]) : sourced("no_fault", [scope]);
  }
  // Only in `inapplicable`.
  const scope: SourcedEvidence = { kind: "scope_examined", note: { template: inapplicableTemplate(ruleId), slots: [testedFrames] } };
  return gaps.length > 0 ? sourced("cannot_tell", [scope, ...gapNotes]) : sourced("inapplicable", [scope]);
}
