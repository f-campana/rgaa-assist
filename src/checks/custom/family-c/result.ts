/**
 * Turning per-element verdicts into one page result, the same way for the
 * four checks of family C:
 *
 * 1. `fault` if any element has a fault, in a document that was read. A
 *    definite fault wins over a document the check could not read; the
 *    unread documents are listed as limits (M1 gate package).
 * 2. Otherwise `cannot_tell` if a document could not be read, or if any
 *    element got cannot_tell. An unread document comes before `no_fault`
 *    and `inapplicable`: it may hold the elements the test is about.
 * 3. Otherwise `no_fault` if at least one element was examined.
 * 4. Otherwise `inapplicable`.
 *
 * Results are sourced (M3 step B, `../sourced.ts`): every snippet, locator,
 * frame address and fingerprint part is derived by the engine from the
 * element (or frame) itself. Notes are declared templates: each check
 * declares its branch texts and the family's templates (`familyTemplates`).
 */
import type { ElementHandle } from "playwright";
import type { CheckResult, Derivation, NoteSlot, SourcedEvidence } from "../../types.ts";
import type { CheckId } from "../../../schema/index.ts";
import { attr, enumValue, frameUrl, locator, nodeOf, note, outer, sourced, startTag, textItem } from "../sourced.ts";
import type { ElementBase } from "./scan.js";
import { UNREAD } from "./read.ts";
import type { FrameRead, PageRead, UnreadReason } from "./read.ts";

/** A note slot as a check gives it: a number, a declared enumeration value, or the locator of another element of the same frame. */
export type SlotSpec = number | { enumeration: string; value: string } | { locatorOfRef: number };

export interface Verdict {
  kind: "fault" | "cannot_tell" | "ok";
  /** Which step of the record decided: a template the check declares. */
  branch: string;
  slots?: SlotSpec[];
  frame: FrameRead;
  element: Pick<ElementBase, "ref" | "descriptor">;
}

export interface Unread {
  frame: FrameRead;
  reason: UnreadReason;
}

export interface AssembleInput {
  checkId: CheckId;
  verdicts: Verdict[];
  unread: Unread[];
  /** The family's templates for this check (`familyTemplates(what)`). */
  templates: FamilyTemplates;
  /** At most this many cannot_tell elements, and examined locators of a no_fault, are listed. */
  listCap: number;
  /** The element's snippet: `outer` (default) or its start tag only. */
  shape?: "outer" | "startTag";
  /** Fingerprint parts include the frame address of the element (frame elements). */
  frameUrlPart?: boolean;
}

/** The family's templates for a check, with its plural noun (`what`) built in at load time. */
export function familyTemplates(what: string) {
  return {
    scope: `{0} ${what} examined in {1} document(s): {2} with a fault, {3} the check abstains on, {4} meeting the requirement.`,
    unread: "Not read: the document at {0}. {1}. The check abstains on what it may hold.",
    more: "{0} more element(s) the check abstains on are not listed (cap {1}).",
    noFault: `{0} ${what} examined in {1} document(s), none faulty; {2} locator(s) listed (cap {3}), as a JSON array.`,
    inapplicable: `No ${what} found in {0} document(s), shadow trees included.`,
    document: "Document examined: {0}.",
    gone: "An element the check reported could not be reached again: fields withheld.",
  } as const;
}
export type FamilyTemplates = ReturnType<typeof familyTemplates>;

/** The family's fingerprint label and enumerations, declared by each check. */
export const FINGERPRINT_LABEL = "elements";
export const FAMILY_ENUMERATIONS: Readonly<Record<string, readonly string[]>> = { unread: Object.values(UNREAD) };

type Handles = Map<string, ElementHandle | null>;
const keyOf = (frame: FrameRead, ref: number): string => `${frame.index}:${ref}`;

/** Fetch the handles of every (frame, ref) pair, one evaluation per frame. */
async function resolve(read: PageRead, pairs: readonly { frame: FrameRead; ref: number }[]): Promise<Handles> {
  const byFrame = new Map<number, { frame: FrameRead; refs: Set<number> }>();
  for (const { frame, ref } of pairs) {
    const e = byFrame.get(frame.index) ?? { frame, refs: new Set<number>() };
    e.refs.add(ref);
    byFrame.set(frame.index, e);
  }
  const out: Handles = new Map();
  for (const { frame, refs } of byFrame.values()) {
    const list = [...refs];
    const handles = await read.elements(frame.index, list);
    list.forEach((ref, i) => out.set(keyOf(frame, ref), handles[i] ?? null));
  }
  return out;
}

function frameItems(input: AssembleInput, read: PageRead, examined: (f: FrameRead) => boolean): SourcedEvidence[] {
  return read.frames.filter(examined).map((f) => textItem(input.templates.document, frameUrl(f.info.frame)));
}

function examinedCount(read: PageRead, examined: (f: FrameRead) => boolean): number {
  return read.frames.filter(examined).length;
}

function unreadEvidence(input: AssembleInput, u: Unread): SourcedEvidence {
  return textItem(input.templates.unread, frameUrl(u.frame.info.frame), enumValue("unread", u.reason));
}

export async function assemble(input: AssembleInput, read: PageRead, examined: (f: FrameRead) => boolean): Promise<CheckResult> {
  const { verdicts, unread, listCap, templates: T } = input;
  const faults = verdicts.filter((v) => v.kind === "fault");
  const abstained = verdicts.filter((v) => v.kind === "cannot_tell");
  const ok = verdicts.filter((v) => v.kind === "ok");
  const docs = examinedCount(read, examined);
  const scope = (): SourcedEvidence => ({
    kind: "scope_examined",
    note: note(T.scope, verdicts.length, docs, faults.length, abstained.length, ok.length),
  });

  // Fingerprint parts (3.6, F2): one representative element per distinct descriptor, in descriptor order.
  const reps = new Map<string, Verdict>();
  for (const f of [...faults].sort((a, b) => (a.element.descriptor < b.element.descriptor ? -1 : a.element.descriptor > b.element.descriptor ? 1 : 0))) {
    if (!reps.has(f.element.descriptor)) reps.set(f.element.descriptor, f);
  }

  const shownAbstained = faults.length > 0 ? [] : abstained.slice(0, listCap);
  const shownOk = faults.length > 0 || unread.length > 0 || abstained.length > 0 ? [] : ok.slice(0, listCap);
  const listed = [...faults, ...shownAbstained, ...shownOk];
  const pairs: { frame: FrameRead; ref: number }[] = [];
  for (const v of listed) {
    pairs.push({ frame: v.frame, ref: v.element.ref });
    for (const s of v.slots ?? []) if (typeof s === "object" && "locatorOfRef" in s) pairs.push({ frame: v.frame, ref: s.locatorOfRef });
  }
  const handles = await resolve(read, pairs);
  const handle = (frame: FrameRead, ref: number): ElementHandle | null => handles.get(keyOf(frame, ref)) ?? null;

  const slotOf = (v: Verdict, s: SlotSpec): NoteSlot => {
    if (typeof s === "number" || !("locatorOfRef" in s)) return s;
    const h = handle(v.frame, s.locatorOfRef);
    // An unreachable element: a frame source cannot give a locator, so the slot is withheld by the engine.
    return h === null ? locator({ frame: { frame: v.frame.info.frame } }) : locator(nodeOf(v.frame.info.frame, h));
  };
  const elementEvidence = (v: Verdict): SourcedEvidence => {
    const h = handle(v.frame, v.element.ref);
    if (h === null) return textItem(T.gone);
    const src = nodeOf(v.frame.info.frame, h);
    return {
      kind: "dom_node",
      snippet: input.shape === "startTag" ? startTag(src) : outer(src),
      locator: locator(src),
      note: note(v.branch, ...(v.slots ?? []).map((s) => slotOf(v, s))),
    };
  };

  if (faults.length > 0) {
    const parts: Derivation[] = [];
    for (const v of reps.values()) {
      const h = handle(v.frame, v.element.ref);
      if (h === null) continue;
      const src = nodeOf(v.frame.info.frame, h);
      parts.push(attr(src, "type"), attr(src, "role"), attr(src, "class"));
      if (input.frameUrlPart === true) parts.push({ source: src, kind: "frameUrl" });
    }
    return sourced(
      "fault",
      [...faults.map(elementEvidence), ...unread.map((u) => unreadEvidence(input, u)), scope(), ...frameItems(input, read, examined)],
      { label: FINGERPRINT_LABEL, parts },
    );
  }

  if (unread.length > 0 || abstained.length > 0) {
    const evidence: SourcedEvidence[] = [...unread.map((u) => unreadEvidence(input, u)), ...shownAbstained.map(elementEvidence)];
    if (abstained.length > shownAbstained.length) evidence.push(textItem(T.more, abstained.length - shownAbstained.length, listCap));
    evidence.push(scope(), ...frameItems(input, read, examined));
    return sourced("cannot_tell", evidence);
  }

  if (ok.length > 0) {
    const list: Derivation[] = [];
    for (const v of shownOk) {
      const h = handle(v.frame, v.element.ref);
      list.push(h === null ? locator({ frame: { frame: v.frame.info.frame } }) : locator(nodeOf(v.frame.info.frame, h)));
    }
    return sourced("no_fault", [
      { kind: "scope_examined", locatorList: list, note: note(T.noFault, ok.length, docs, list.length, listCap) },
      ...frameItems(input, read, examined),
    ]);
  }

  return sourced("inapplicable", [{ kind: "scope_examined", note: note(T.inapplicable, docs) }, ...frameItems(input, read, examined)]);
}

/** Templates and enumerations a family C check declares: its own branches, the family's templates. */
export function declaredFor(branches: Readonly<Record<string, string>>, templates: FamilyTemplates, enumerations: Readonly<Record<string, readonly string[]>> = {}) {
  return {
    templates: [...new Set([...Object.values(branches), ...Object.values(templates)])],
    fingerprintLabels: [FINGERPRINT_LABEL],
    enumerations: { ...FAMILY_ENUMERATIONS, ...enumerations },
    errors: [DERIVE_FAILED],
  };
}

/** The one failure message of family C (a constant, predeclared on each definition). */
export const DERIVE_FAILED = "deriving the result failed";

/**
 * The scan part a check needs, frame by frame: verdict inputs for frames
 * where it ran, `Unread` entries for the others.
 */
export function partsOf<T>(
  read: PageRead,
  pick: (f: FrameRead) => { ok: true; value: T } | { ok: false; error: string } | undefined,
): { parts: { frame: FrameRead; value: T }[]; unread: Unread[] } {
  const parts: { frame: FrameRead; value: T }[] = [];
  const unread: Unread[] = [];
  for (const frame of read.frames) {
    if (frame.unread !== undefined) {
      unread.push({ frame, reason: frame.unread });
      continue;
    }
    const p = pick(frame);
    if (p === undefined) unread.push({ frame, reason: UNREAD.notScanned });
    else if (p.ok) parts.push({ frame, value: p.value });
    else unread.push({ frame, reason: UNREAD.partFailed });
  }
  return { parts, unread };
}

/** Accessibility look-up result for an element: true exposed, false not, null unknown or not asked. */
export function exposure(frame: FrameRead, ax: number | null | undefined): boolean | null {
  if (ax === null || ax === undefined) return null;
  const v = frame.ax.get(ax);
  return v === undefined ? null : v;
}
