/**
 * Family B: one reading of the whole page, shared by both checks.
 *
 * `scanDocument` runs once in every frame of `ctx.frames`, then the closed
 * shadow roots are read through CDP. The two checks decide from the same
 * reading, so the page is walked once per frame for both.
 *
 * Each frame's scan comes back with one element handle per `ref` of its
 * hits. The handles a result references are disposed by the engine; the
 * provider disposes the others (`readingHandles`).
 */
import type { ElementHandle, Frame } from "playwright";
import type { CheckContext, FrameInfo } from "../../types.ts";
import { readClosedShadowRoots } from "./closed-shadow.ts";
import type { ClosedShadowNames, ClosedShadowReading } from "./closed-shadow.ts";
import { scanDocument } from "./scan.ts";
import type { ScanInput, ScanOutput, ScanReturn } from "./scan.ts";

/** Why a nested document was not read: fixed values. */
export const NESTED_UNREAD = {
  noScript: "the engine could not run a script in this frame",
  failed: "the reading failed or did not finish in time",
} as const;
export type NestedUnreadReason = (typeof NESTED_UNREAD)[keyof typeof NESTED_UNREAD];

/** One frame's scan and the element handles its refs index (null where a ref is not an element). */
export interface FrameScan {
  frame: Frame;
  scan: ScanOutput;
  nodes: (ElementHandle | null)[];
}

export interface NestedReading {
  /** Position in `ctx.frames` (1 is the first nested frame). */
  index: number;
  frame: Frame;
  crossOrigin: boolean;
  read?: FrameScan;
  /** Why the document could not be read; absent when `read` is present. */
  unreadable?: NestedUnreadReason;
}

export interface PageReading {
  top: FrameScan;
  nested: NestedReading[];
  closed: ClosedShadowReading;
}

/** Fixed failure messages (declared by both checks). */
export const TOP_UNREADABLE = {
  noFrame: "the target has no frame",
  unread: "the top-level document could not be read",
} as const;

export class TopUnreadable extends Error {}

/** Every element handle of a reading, for disposing those no result references. */
export function readingHandles(reading: PageReading): (ElementHandle | null)[] {
  return [...reading.top.nodes, ...reading.nested.flatMap((n) => n.read?.nodes ?? [])];
}

function withTimeout<T>(p: Promise<T>, ms: number, what: string, signal: AbortSignal): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
  let onAbort: (() => void) | undefined;
  const stop = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(`${what} did not finish within ${ms} ms`)), ms);
    onAbort = () => reject(new Error(`${what} was aborted: the provider timeout expired`));
    if (signal.aborted) onAbort();
    else signal.addEventListener("abort", onAbort, { once: true });
  });
  p.catch(() => undefined);
  return Promise.race([p, stop]).finally(() => {
    clearTimeout(timer);
    if (onAbort) signal.removeEventListener("abort", onAbort);
  });
}

class NoScript extends Error {}

/** Run the scan in one frame and fetch one handle per ref. */
async function evaluateScan(frame: Frame, input: ScanInput): Promise<FrameScan> {
  const result = await frame.evaluateHandle(scanDocument, input);
  try {
    const scan = (await result.evaluate((r: ScanReturn) => r.data)) as ScanOutput;
    const list = await result.getProperty("nodes");
    try {
      const nodes: (ElementHandle | null)[] = [];
      for (const [name, h] of await list.getProperties()) {
        const el = /^\d+$/.test(name) ? h.asElement() : null;
        if (el === null) await h.dispose().catch(() => undefined);
        else nodes[Number(name)] = el;
      }
      for (let i = 0; i < nodes.length; i++) nodes[i] ??= null;
      return { frame, scan, nodes };
    } finally {
      await list.dispose().catch(() => undefined);
    }
  } finally {
    await result.dispose().catch(() => undefined);
  }
}

async function scanFrame(info: FrameInfo, input: ScanInput, timeoutMs: number, signal: AbortSignal): Promise<FrameScan> {
  if (!info.readable) throw new NoScript();
  let late = false;
  const running = evaluateScan(info.frame, input);
  // A scan that finishes after the timeout still hands out handles: dispose them.
  running.then((r) => (late ? Promise.all(r.nodes.map((n) => n?.dispose().catch(() => undefined))) : undefined)).catch(() => undefined);
  try {
    return await withTimeout(running, timeoutMs, "reading the document", signal);
  } catch (e) {
    late = true;
    throw e;
  }
}

export async function readPage(
  ctx: CheckContext,
  input: ScanInput,
  closedNames: Omit<ClosedShadowNames, "timeoutMs" | "sampleCap">,
  timeoutMs: number,
): Promise<PageReading> {
  const [mainInfo, ...rest] = ctx.frames;
  if (mainInfo === undefined) throw new TopUnreadable(TOP_UNREADABLE.noFrame);
  let top: FrameScan;
  try {
    top = await scanFrame(mainInfo, input, timeoutMs, ctx.signal);
  } catch {
    throw new TopUnreadable(TOP_UNREADABLE.unread);
  }
  const nested: NestedReading[] = [];
  try {
    for (const [i, info] of rest.entries()) {
      const base = { index: i + 1, frame: info.frame, crossOrigin: info.crossOrigin };
      try {
        nested.push({ ...base, read: await scanFrame(info, input, timeoutMs, ctx.signal) });
      } catch (e) {
        if (ctx.signal.aborted) throw e;
        nested.push({ ...base, unreadable: e instanceof NoScript ? NESTED_UNREAD.noScript : NESTED_UNREAD.failed });
      }
    }
  } catch (e) {
    await disposeAll([...top.nodes, ...nested.flatMap((n) => n.read?.nodes ?? [])]);
    throw e;
  }
  const closed = await readClosedShadowRoots(ctx, { ...closedNames, sampleCap: input.sampleCap, timeoutMs });
  return { top, nested, closed };
}

async function disposeAll(handles: readonly (ElementHandle | null)[]): Promise<void> {
  await Promise.all(handles.map((h) => h?.dispose().catch(() => undefined)));
}
