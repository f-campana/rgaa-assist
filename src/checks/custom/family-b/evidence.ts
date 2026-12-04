/**
 * Family B: evidence shared by both checks, as sourced results (M3 privacy
 * design 3.2; the interface comment at the top of `src/engine/run-checks.ts`).
 *
 * A check gathers its fault items and its abstentions (each named after the
 * branch of its record that abstains) and turns them into a `CheckResult`
 * here. Every note is a declared template; its slots are numbers, values of
 * declared enumerations (branch, region, category, content type, frame
 * origin, unread reason: all fixed lists) or a frame address derived by the
 * engine. Page text reaches the evidence only through the engine's
 * derivations on element sources (start tags and locators).
 */
import type { Frame } from "playwright";
import type { CheckResult, DeclaredText, NoteSlot, Source, SourcedEvidence, SourcedFingerprint } from "../../types.ts";
import { backendNodeOf, enumValue, frameUrl, locator, nodeOf, note, sourced, startTag, templatesOf } from "../sourced.ts";
import { CLOSED_UNREAD } from "./closed-shadow.ts";
import { NESTED_UNREAD, TOP_UNREADABLE } from "./read.ts";
import type { FrameScan, NestedReading, PageReading } from "./read.ts";
import type { Hit, HitCategory, Region, ScanOutput } from "./scan.ts";

export const REGIONS: readonly Region[] = ["tree", "tree-noscript", "shadow", "template", "noscript-text"];

export const REGION_LABEL: Readonly<Record<Region, string>> = {
  tree: "the document tree",
  "tree-noscript": "the document tree, under a noscript element",
  shadow: "a shadow tree",
  template: "the content of a template element",
  "noscript-text": "the text of a noscript element, parsed as HTML",
};

/** Templates shared by both checks (declared by each). */
export const T = {
  top: "(2) {0}, in the top-level document: {1} instance(s).",
  topListed: "(2) {0}, in the top-level document: {1} instance(s); {2} listed.",
  topOnly: "(2) {0}, in the top-level document.",
  frame: "(2) {0}, in frame {1} ({2}, address {3}): {4} instance(s).",
  frameListed: "(2) {0}, in frame {1} ({2}, address {3}): {4} instance(s); {5} listed.",
  frameOnly: "(2) {0}, in frame {1} ({2}, address {3}).",
  closed: "(2) {0}, in a closed shadow root: {1} instance(s).",
  closedListed: "(2) {0}, in a closed shadow root: {1} instance(s); {2} listed.",
  cap: "(1) {0} faulty instance(s) in all; the first {1} are named (cap).",
  faultWins: "The fault wins over the {0} case(s) of (2) given next, also present.",
  scope:
    "Searched for {0}, hidden elements included. Top-level document ({1}): {2} element(s): {3} in the document tree ({4} under noscript), " +
    "{5} in {6} open shadow root(s), {7} in {8} template content(s), {9} in {10} noscript text(s) parsed as HTML. Nested documents: {11}. " +
    "Closed shadow roots read through CDP: {12}, holding {13} element(s).",
  scopeFrame:
    "Frame {0} ({1}, address {2}): {3} element(s): {4} in the document tree ({5} under noscript), {6} in {7} open shadow root(s), " +
    "{8} in {9} template content(s), {10} in {11} noscript text(s) parsed as HTML.",
  scopeFrameUnread: "Frame {0} ({1}, address {2}): could not be read ({3}).",
  noFault: "Nothing that gives a fault or a case of (2).",
  instance: "An instance of the case of (2) given just before.",
} as const;

/** Enumerations shared by both checks. `branch` and `what` are each check's own. */
export const E = {
  origin: "origin",
  contentType: "contentType",
  unread: "unread",
  branch: "branch",
  what: "what",
} as const;

const ORIGIN = { cross: "cross-origin", same: "same-origin" } as const;
const CONTENT_TYPE = { html: "text/html", xhtml: "application/xhtml+xml", other: "another content type" } as const;

/** Branches both checks share (values of their `branch` enumeration). */
export const COMMON_BRANCH = {
  unparsed: "the text of a noscript element, which could not be parsed as HTML",
  nestedUnread: (r: string): string => `a nested browsing context whose document the check cannot read (${r})`,
  closedUnread: (r: string): string => `shadow roots the check cannot read (${r})`,
};

export function commonBranches(): string[] {
  return [
    COMMON_BRANCH.unparsed,
    ...Object.values(NESTED_UNREAD).map(COMMON_BRANCH.nestedUnread),
    ...Object.values(CLOSED_UNREAD).map(COMMON_BRANCH.closedUnread),
  ];
}

/** The declared text of one family B check. */
export function familyBDeclared(
  what: string,
  branches: readonly string[],
  templates: Readonly<Record<string, string>>,
  enumerations: Readonly<Record<string, readonly string[]>>,
  fingerprintLabels: readonly string[],
): DeclaredText {
  return {
    templates: templatesOf(T, templates),
    enumerations: {
      [E.origin]: Object.values(ORIGIN),
      [E.contentType]: Object.values(CONTENT_TYPE),
      [E.unread]: Object.values(NESTED_UNREAD),
      [E.branch]: [...new Set([...branches, ...commonBranches()])],
      [E.what]: [what],
      ...enumerations,
    },
    fingerprintLabels: [...fingerprintLabels],
    errors: Object.values(TOP_UNREADABLE),
  };
}

/** Every non-empty combination of `names` of at most `max` members, each sorted and joined by ",". */
export function combinationLabels(names: readonly string[], max: number): string[] {
  const sorted = [...new Set(names)].sort();
  const out: string[] = [];
  const pick = (start: number, chosen: string[]): void => {
    if (chosen.length > 0) out.push(chosen.join(","));
    if (chosen.length === max) return;
    for (let i = start; i < sorted.length; i++) pick(i + 1, [...chosen, sorted[i] as string]);
  };
  pick(0, []);
  return out;
}

/** Where an abstention sits. */
export type Place = { kind: "top" } | { kind: "frame"; index: number; frame: Frame; crossOrigin: boolean } | { kind: "closed" };

export interface Abstention {
  /** A value of the check's `branch` enumeration. */
  branch: string;
  place: Place;
  /** How many instances (0 when the abstention is about a document, root or text that could not be read). */
  count: number;
  /** Element sources listed (deduplicated by the caller). */
  samples: Source[];
}

export const TOP: Place = { kind: "top" };

export function framePlace(n: NestedReading): Place {
  return { kind: "frame", index: n.index, frame: n.frame, crossOrigin: n.crossOrigin };
}

/** The place of a frame of the reading: the top-level document or a nested one. */
export function placeOfFrame(reading: PageReading, frame: Frame): Place {
  const n = reading.nested.find((x) => x.frame === frame);
  return n === undefined ? TOP : framePlace(n);
}

/** Sources of the kept hits of one key, deduplicated by element, at most `cap`. */
export function hitSources(read: FrameScan, check: Hit["check"], region: Region, category: HitCategory, cap: number): Source[] {
  const refs: number[] = [];
  for (const h of read.scan.hits) {
    if (h.check !== check || h.region !== region || h.category !== category || refs.includes(h.ref)) continue;
    if (refs.length >= cap) break;
    refs.push(h.ref);
  }
  return refsToSources(read, refs);
}

export function refsToSources(read: FrameScan, refs: readonly number[]): Source[] {
  const out: Source[] = [];
  for (const r of refs) {
    const h = read.nodes[r];
    if (h !== null && h !== undefined) out.push(nodeOf(read.frame, h));
  }
  return out;
}

/** The abstentions every family B check shares for one frame: unparsed noscript text. */
export function unparsedAbstentions(read: FrameScan, place: Place): Abstention[] {
  const sources = refsToSources(read, [...new Set(read.scan.unparsedNoscript)]);
  return sources.length === 0 && read.scan.unparsedNoscript.length > 0
    ? [{ branch: COMMON_BRANCH.unparsed, place, count: 0, samples: [] }]
    : sources.map((s) => ({ branch: COMMON_BRANCH.unparsed, place, count: 0, samples: [s] }));
}

/** Closed shadow roots: hits of `check` and unreadable targets. */
export function closedAbstentions(reading: PageReading, check: "E" | "A", branch: string, cap: number): Abstention[] {
  const out: Abstention[] = [];
  const total = reading.closed.totals[check];
  if (total > 0) {
    const samples = reading.closed.hits
      .filter((h) => h.check === check)
      .slice(0, cap)
      .map((h) => backendNodeOf(h.frame, h.backendNodeId));
    out.push({ branch, place: { kind: "closed" }, count: total, samples });
  }
  for (const u of reading.closed.unreadable) {
    out.push({ branch: COMMON_BRANCH.closedUnread(u.reason), place: placeOfFrame(reading, u.frame), count: 0, samples: [] });
  }
  return out;
}

/** Abstentions for nested documents that could not be read. */
export function nestedUnreadAbstention(n: NestedReading): Abstention {
  return { branch: COMMON_BRANCH.nestedUnread(n.unreadable ?? NESTED_UNREAD.failed), place: framePlace(n), count: 0, samples: [] };
}

function frameSlots(p: { index: number; frame: Frame; crossOrigin: boolean }): NoteSlot[] {
  return [p.index, enumValue(E.origin, p.crossOrigin ? ORIGIN.cross : ORIGIN.same), frameUrl(p.frame)];
}

function head(a: Abstention, listed: number | undefined): NonNullable<SourcedEvidence["note"]> {
  const b = enumValue(E.branch, a.branch);
  const showListed = listed !== undefined && a.count > listed;
  switch (a.place.kind) {
    case "top":
      if (a.count === 0) return note(T.topOnly, b);
      return showListed ? note(T.topListed, b, a.count, listed) : note(T.top, b, a.count);
    case "frame":
      if (a.count === 0) return note(T.frameOnly, b, ...frameSlots(a.place));
      return showListed ? note(T.frameListed, b, ...frameSlots(a.place), a.count, listed) : note(T.frame, b, ...frameSlots(a.place), a.count);
    case "closed":
      return showListed ? note(T.closedListed, b, a.count, listed) : note(T.closed, b, a.count);
  }
}

/**
 * One abstention: its head (branch, place, count) as a `text` item, then one
 * `dom_node` item per sample with a fixed note. The head is kept apart
 * because the engine replaces the note of an item whose element it withholds
 * (3.4), which would otherwise hide the branch.
 */
function abstentionEvidence(a: Abstention): SourcedEvidence[] {
  return [
    { kind: "text", note: head(a, a.samples.length > 0 ? a.samples.length : undefined) },
    ...a.samples.map((s) => ({ kind: "dom_node" as const, snippet: startTag(s), locator: locator(s), note: note(T.instance) })),
  ];
}

function contentTypeValue(t: string): string {
  return t === CONTENT_TYPE.html ? CONTENT_TYPE.html : t === CONTENT_TYPE.xhtml ? CONTENT_TYPE.xhtml : CONTENT_TYPE.other;
}

function summarySlots(s: ScanOutput): number[] {
  const e = s.elements;
  const total = e.tree + e["tree-noscript"] + e.shadow + e.template + e["noscript-text"];
  return [total, e.tree + e["tree-noscript"], e["tree-noscript"], e.shadow, s.shadowRoots, e.template, s.templates, e["noscript-text"], s.noscriptTexts];
}

/** What was examined: one `scope_examined` item (carrying `locatorList` when given) and one `text` item per nested document. */
export function scopeItems(reading: PageReading, what: string, locatorList?: readonly Source[]): SourcedEvidence[] {
  const top = reading.top.scan;
  const scope: SourcedEvidence = {
    kind: "scope_examined",
    note: note(
      T.scope,
      enumValue(E.what, what),
      enumValue(E.contentType, contentTypeValue(top.contentType)),
      ...summarySlots(top),
      reading.nested.length,
      reading.closed.closedRoots,
      reading.closed.elements,
    ),
    ...(locatorList !== undefined && locatorList.length > 0 ? { locatorList: locatorList.map(locator) } : {}),
  };
  const frames: SourcedEvidence[] = reading.nested.map((n) =>
    n.read !== undefined
      ? { kind: "text", note: note(T.scopeFrame, ...frameSlots(n), ...summarySlots(n.read.scan)) }
      : { kind: "text", note: note(T.scopeFrameUnread, ...frameSlots(n), enumValue(E.unread, n.unreadable ?? NESTED_UNREAD.failed)) },
  );
  return [scope, ...frames];
}

export function faultResult(faults: SourcedEvidence[], faultTotal: number, abstentions: Abstention[], fingerprint: SourcedFingerprint | undefined): CheckResult {
  const evidence: SourcedEvidence[] = [...faults];
  if (faultTotal > faults.length) evidence.push({ kind: "text", note: note(T.cap, faultTotal, faults.length) });
  if (abstentions.length > 0) {
    evidence.push({ kind: "text", note: note(T.faultWins, abstentions.length) });
    for (const a of abstentions) evidence.push({ kind: "text", note: head(a, undefined) });
  }
  return sourced("fault", evidence, fingerprint);
}

export function cannotTellResult(reading: PageReading, what: string, abstentions: Abstention[]): CheckResult {
  return sourced("cannot_tell", [...scopeItems(reading, what), ...abstentions.flatMap(abstentionEvidence)]);
}

/** No fault: the scope (with the locators of `applying`), then the fixed sentence, or `applyingNote` when something applied. */
export function noFaultResult(reading: PageReading, what: string, applying: readonly Source[], applyingNote?: NonNullable<SourcedEvidence["note"]>): CheckResult {
  return sourced("no_fault", [...scopeItems(reading, what, applying), { kind: "text", note: applyingNote ?? note(T.noFault) }]);
}
