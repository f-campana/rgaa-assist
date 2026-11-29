/**
 * Building sourced results for the custom checks (M3 privacy design 3.2;
 * the interface comment at the top of `src/engine/run-checks.ts`).
 *
 * A custom check gives references (Playwright element handles, CDP backend
 * node ids, frames) and typed derivations; the engine reads, judges and
 * writes every page-derived piece. Check-owned text is only declared
 * templates (placeholders `{0}`, `{1}`, … filled with numbers, declared
 * enumeration values or non-snippet derivations) and declared fingerprint
 * labels. Legacy fields are set to `evidence: []` and `fingerprint: ""`.
 *
 * Handles referenced by a returned result are disposed by the engine; a
 * handle the check fetched and did not reference is disposed here
 * (`disposeUnused`) or by the check.
 */
import type { ElementHandle, Frame, JSHandle } from "playwright";
import type { CheckFailure, CheckResult, Derivation, NoteSlot, Source, SourcedEvidence, SourcedFingerprint } from "../types.ts";

/** A node source from a Playwright handle in `frame`. */
export function nodeOf(frame: Frame, handle: JSHandle): Source {
  return { node: { frame: { frame }, handle } };
}

/** A node source from a CDP backend node id in `frame`. */
export function backendNodeOf(frame: Frame, backendNodeId: number): Source {
  return { node: { frame: { frame }, backendNodeId } };
}

/** A frame source (for `frameUrl`). */
export function frameOf(frame: Frame): Source {
  return { frame: { frame } };
}

export const outer = (source: Source): Derivation => ({ source, kind: "snippet", shape: "outer" });
export const startTag = (source: Source): Derivation => ({ source, kind: "snippet", shape: "startTag" });
export const startTagAndText = (source: Source): Derivation => ({ source, kind: "snippet", shape: "startTagAndText" });
export const textRange = (source: Source, start: number, end: number): Derivation => ({ source, kind: "snippet", shape: "textRange", start, end });
export const locator = (source: Source): Derivation => ({ source, kind: "locator" });
export const idOf = (source: Source): Derivation => ({ source, kind: "id" });
export const attr = (source: Source, name: string): Derivation => ({ source, kind: "attr", name });
export const frameUrl = (frame: Frame): Derivation => ({ source: frameOf(frame), kind: "frameUrl" });
export const enumValue = (enumeration: string, value: string): NoteSlot => ({ enumeration, value });

/** A note from a declared template. */
export function note(template: string, ...slots: NoteSlot[]): NonNullable<SourcedEvidence["note"]> {
  return { template, slots };
}

/** An item about one node: its snippet, its locator and a note. */
export function nodeItem(source: Source, shape: "outer" | "startTag", template: string, ...slots: NoteSlot[]): SourcedEvidence {
  return {
    kind: "dom_node",
    snippet: shape === "outer" ? outer(source) : startTag(source),
    locator: locator(source),
    note: note(template, ...slots),
  };
}

export function textItem(template: string, ...slots: NoteSlot[]): SourcedEvidence {
  return { kind: "text", note: note(template, ...slots) };
}

export function scopeItem(template: string, ...slots: NoteSlot[]): SourcedEvidence {
  return { kind: "scope_examined", note: note(template, ...slots) };
}

/** A sourced result: legacy fields replaced, the fingerprint `<checkId>:<outcome>` unless given. */
export function sourced(outcome: CheckResult["outcome"], evidence: SourcedEvidence[], fingerprint?: SourcedFingerprint): CheckResult {
  return {
    outcome,
    evidence: [],
    fingerprint: "",
    sourced: fingerprint === undefined ? { evidence } : { evidence, fingerprint },
  };
}

/** A failure whose message is check-owned constant text (privacy design section 5). */
export function declaredFailure(kind: CheckFailure["kind"], message: string): CheckFailure {
  return { outcome: "error", kind, message, declared: true };
}

/** Every distinct template of a record of templates, for `CheckDefinition.declared.templates`. */
export function templatesOf(...records: Readonly<Record<string, string>>[]): string[] {
  return [...new Set(records.flatMap((r) => Object.values(r)))];
}

/**
 * Run `expression` in `frame`; it evaluates to `{ data, nodes }`, where
 * `data` is JSON and `nodes` an array of nodes (or null). Returns the data
 * and one element handle per node (null where the entry is not an element).
 */
export async function evaluateWithNodes<T>(frame: Frame, expression: string): Promise<{ data: T; nodes: (ElementHandle | null)[] }> {
  const result = await frame.evaluateHandle(expression);
  try {
    const data = (await result.evaluate((r: { data: unknown }) => r.data)) as T;
    const list = await result.getProperty("nodes");
    try {
      const props = await list.getProperties();
      const nodes: (ElementHandle | null)[] = [];
      for (const [name, h] of props) {
        if (!/^\d+$/.test(name)) {
          await h.dispose().catch(() => undefined);
          continue;
        }
        const el = h.asElement();
        if (el === null) await h.dispose().catch(() => undefined);
        nodes[Number(name)] = el;
      }
      for (let i = 0; i < nodes.length; i++) nodes[i] ??= null;
      return { data, nodes };
    } finally {
      await list.dispose().catch(() => undefined);
    }
  } finally {
    await result.dispose().catch(() => undefined);
  }
}

/** Dispose every handle in `handles` that `result` does not reference. */
export async function disposeUnused(handles: readonly (JSHandle | null | undefined)[], keep: ReadonlySet<JSHandle>): Promise<void> {
  await Promise.all(handles.map((h) => (h === null || h === undefined || keep.has(h) ? undefined : h.dispose().catch(() => undefined))));
}

/** The handles a sourced result references (as the engine collects them). */
export function referencedHandles(result: CheckResult | CheckFailure): Set<JSHandle> {
  const out = new Set<JSHandle>();
  if (result.outcome === "error" || result.sourced === undefined) return out;
  const add = (d: unknown): void => {
    if (typeof d !== "object" || d === null || !("source" in d)) return;
    const src = (d as Derivation).source;
    if ("node" in src && "handle" in src.node) out.add(src.node.handle);
  };
  for (const item of result.sourced.evidence ?? []) {
    add(item.snippet);
    add(item.locator);
    for (const m of item.locatorList ?? []) add(m);
    for (const s of item.note?.slots ?? []) add(s);
  }
  for (const p of result.sourced.fingerprint?.parts ?? []) add(p);
  return out;
}
