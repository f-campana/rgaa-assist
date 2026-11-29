/**
 * Reading a target for family C: every frame of `ctx.frames`, every shadow
 * tree in each (closed ones included, through CDP), the frame elements that
 * host each nested document, and the accessibility tree for the few elements
 * whose record asks whether they are exposed there.
 *
 * One `frame.evaluate` per frame does the DOM work (`scan.js`). CDP is used
 * for what a page script cannot see:
 * - closed shadow roots (`DOM.getDocument` with `pierce`), registered for
 *   the scan under a symbol on `globalThis`, and deleted afterwards;
 * - exposure in the accessibility tree (`Accessibility.getPartialAXTree` on
 *   the element's backend node).
 *
 * Nothing here changes the page beyond that symbol, which lives only while
 * the provider runs (`PageRead.release`). The symbol also holds the elements
 * the scan's records refer to (`ref`); `PageRead.elements` hands them out as
 * element handles, the sources of the engine's derivations (M3 step B).
 */
import type { CDPSession, ElementHandle } from "playwright";
import type { CheckContext, FrameInfo } from "../../types.ts";
import { familyC } from "./scan.js";
import type { HostChain, HostFacts, ScanArg, ScanResult } from "./scan.js";

/** Why a frame was not read: fixed values, the enumeration `unread` of the family's notes. */
export const UNREAD = {
  noScript: "the engine could not run a script in this frame",
  noSession: "no CDP session could be opened for this frame",
  shadow: "its shadow trees could not be listed",
  evaluation: "the evaluation failed",
  notScanned: "the frame was not scanned",
  partFailed: "the check's reading failed in this document",
} as const;
export type UnreadReason = (typeof UNREAD)[keyof typeof UNREAD];

/** Exposure of one element in the accessibility tree: true, false, or null when it could not be read. */
export type Exposure = boolean | null;

export interface FrameRead {
  index: number;
  info: FrameInfo;
  /** The frame's address as Playwright reports it. */
  url: string;
  host: HostChain;
  /** Present when the frame was read. */
  scan?: ScanResult;
  /** Why the frame could not be read, when it could not. */
  unread?: UnreadReason;
  /** Accessibility look-ups by index in the scan's list. */
  ax: Map<number, Exposure>;
}

export interface PageRead {
  frames: FrameRead[];
  /** Element handles for `refs` of frame `index` (null where an element cannot be reached). */
  elements(index: number, refs: readonly number[]): Promise<(ElementHandle | null)[]>;
  /** Delete the symbol from every frame. Handles already handed out stay valid. */
  release(): Promise<void>;
}

const MAIN_HOST: HostChain = {
  known: true,
  notRendered: false,
  ariaHidden: false,
  inert: false,
  opacityZero: false,
  visible: true,
  unmeasured: [],
  partial: false,
  frameNoScroll: false,
};
// Unknown host: nothing may be faulted.
const UNKNOWN_HOST: HostChain = { ...MAIN_HOST, known: false };

interface DomNode {
  nodeType: number;
  backendNodeId: number;
  shadowRootType?: string;
  children?: DomNode[];
  shadowRoots?: DomNode[];
  contentDocument?: DomNode;
  templateContent?: DomNode;
}

interface SessionState {
  session: CDPSession;
  frames: number[];
  /** Document nodes of this target: its own and those of same-process frames. */
  documents: number[];
}

const OBJECT_GROUP = "rgaa-assist-family-c";
const AX_BATCH = 64;

function throwIfAborted(signal: AbortSignal): void {
  if (signal.aborted) throw signal.reason instanceof Error ? signal.reason : new Error("aborted");
}

/** Resolve or reject with the abort reason, whichever comes first. */
function abortable<T>(p: Promise<T>, signal: AbortSignal): Promise<T> {
  if (signal.aborted) return Promise.reject(signal.reason instanceof Error ? signal.reason : new Error("aborted"));
  return new Promise<T>((resolve, reject) => {
    const onAbort = (): void => reject(signal.reason instanceof Error ? signal.reason : new Error("aborted"));
    signal.addEventListener("abort", onAbort, { once: true });
    p.then(
      (v) => {
        signal.removeEventListener("abort", onAbort);
        resolve(v);
      },
      (e: unknown) => {
        signal.removeEventListener("abort", onAbort);
        reject(e instanceof Error ? e : new Error(String(e)));
      },
    );
  });
}

function walkDom(node: DomNode, onClosed: (n: DomNode) => void, onDocument: (n: DomNode) => void): void {
  if (node.nodeType === 9) onDocument(node);
  if (node.nodeType === 11 && node.shadowRootType === "closed") onClosed(node);
  for (const c of node.children ?? []) walkDom(c, onClosed, onDocument);
  for (const c of node.shadowRoots ?? []) walkDom(c, onClosed, onDocument);
  if (node.contentDocument) walkDom(node.contentDocument, onClosed, onDocument);
  if (node.templateContent) walkDom(node.templateContent, onClosed, onDocument);
}

const REGISTER_CLOSED = `function (key) {
  const k = Symbol.for(key);
  const s = globalThis[k] ?? (globalThis[k] = {});
  if (!(s.closed instanceof Map)) s.closed = new Map();
  if (this.host) s.closed.set(this.host, this);
}`;

const FRAME_INDEX = `function (key) {
  const s = globalThis[Symbol.for(key)];
  return s && Array.isArray(s.ax) && typeof s.frameIndex === "number" ? s.frameIndex : -1;
}`;

const AX_LIST = `function (key) { return globalThis[Symbol.for(key)].ax; }`;

/**
 * List the closed shadow roots of one target and make them visible to the
 * scan; remember the target's document nodes for the accessibility phase.
 */
async function prepareSession(state: SessionState, key: string, signal: AbortSignal): Promise<void> {
  const { session } = state;
  const doc = (await abortable(session.send("DOM.getDocument", { depth: -1, pierce: true }), signal)) as { root: DomNode };
  const closed: DomNode[] = [];
  walkDom(
    doc.root,
    (n) => closed.push(n),
    (n) => state.documents.push(n.backendNodeId),
  );
  for (const root of closed) {
    throwIfAborted(signal);
    const r = await abortable(session.send("DOM.resolveNode", { backendNodeId: root.backendNodeId, objectGroup: OBJECT_GROUP }), signal);
    const objectId = r.object.objectId;
    if (objectId === undefined) throw new Error("a closed shadow root could not be resolved");
    await abortable(
      session.send("Runtime.callFunctionOn", { objectId, functionDeclaration: REGISTER_CLOSED, arguments: [{ value: key }], silent: true }),
      signal,
    );
  }
}

async function hostFacts(info: FrameInfo, parentHost: HostChain, key: string, signal: AbortSignal): Promise<HostFacts> {
  const handle = await abortable(info.frame.frameElement(), signal);
  try {
    const arg: ScanArg = { key, frameIndex: -1, host: parentHost };
    return await abortable(
      handle.evaluate(familyC as unknown as (el: unknown, a: ScanArg) => HostFacts, arg),
      signal,
    );
  } finally {
    await handle.dispose().catch(() => undefined);
  }
}

/** Exposure of each element the scans asked about, in one target. */
async function lookUpExposure(state: SessionState, reads: FrameRead[], key: string, signal: AbortSignal): Promise<void> {
  const { session } = state;
  const wanted = new Set(state.frames.filter((i) => (reads[i]?.scan?.axCount ?? 0) > 0));
  if (wanted.size === 0) return;
  for (const backendNodeId of state.documents) {
    if (wanted.size === 0) break;
    throwIfAborted(signal);
    let docObject: string | undefined;
    try {
      const r = await abortable(session.send("DOM.resolveNode", { backendNodeId, objectGroup: OBJECT_GROUP }), signal);
      docObject = r.object.objectId;
    } catch {
      continue; // a document that went away: its frame stays unknown
    }
    if (docObject === undefined) continue;
    const idx = await abortable(
      session.send("Runtime.callFunctionOn", {
        objectId: docObject,
        functionDeclaration: FRAME_INDEX,
        arguments: [{ value: key }],
        returnByValue: true,
        silent: true,
      }),
      signal,
    ).catch(() => undefined);
    const frameIndex = idx?.result.value as unknown;
    if (typeof frameIndex !== "number" || !wanted.has(frameIndex)) continue;
    wanted.delete(frameIndex);
    const read = reads[frameIndex];
    if (read === undefined) continue;
    try {
      const list = await abortable(
        session.send("Runtime.callFunctionOn", {
          objectId: docObject,
          functionDeclaration: AX_LIST,
          arguments: [{ value: key }],
          objectGroup: OBJECT_GROUP,
          silent: true,
        }),
        signal,
      );
      const listId = list.result.objectId;
      if (listId === undefined) continue;
      const props = await abortable(session.send("Runtime.getProperties", { objectId: listId, ownProperties: true }), signal);
      const items = props.result.flatMap((p) => (/^\d+$/.test(p.name) && p.value?.objectId !== undefined ? [{ i: Number(p.name), objectId: p.value.objectId }] : []));
      // CDP pipelines requests on one session: send them in batches rather than one by one.
      for (let start = 0; start < items.length; start += AX_BATCH) {
        throwIfAborted(signal);
        await Promise.all(
          items.slice(start, start + AX_BATCH).map(async ({ i, objectId }) => {
            try {
              const d = await abortable(session.send("DOM.describeNode", { objectId }), signal);
              const ax = await abortable(
                session.send("Accessibility.getPartialAXTree", { backendNodeId: d.node.backendNodeId, fetchRelatives: false }),
                signal,
              );
              const node = ax.nodes.find((n) => n.backendDOMNodeId === d.node.backendNodeId) ?? ax.nodes[0];
              read.ax.set(i, node === undefined ? false : !node.ignored);
            } catch (e) {
              if (signal.aborted) throw e;
              read.ax.set(i, null);
            }
          }),
        );
      }
    } catch (e) {
      if (signal.aborted) throw e;
      // the list could not be read: every look-up of this frame stays unknown
    }
  }
}

const ELEMENTS = `function (key, refs) {
  const s = globalThis[Symbol.for(key)];
  return refs.map((r) => (s && Array.isArray(s.els) ? s.els[r] ?? null : null));
}`;

/** Read every frame of the target. Throws only when aborted. The caller calls `release()` when done. */
export async function readPage(ctx: CheckContext): Promise<PageRead> {
  const { signal } = ctx;
  const key = `rgaa-assist/family-c/${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
  const reads: FrameRead[] = ctx.frames.map((info, index) => ({
    index,
    info,
    url: info.frame.url(),
    host: index === 0 ? MAIN_HOST : UNKNOWN_HOST,
    ...(info.readable ? {} : { unread: UNREAD.noScript }),
    ax: new Map<number, Exposure>(),
  }));
  const byFrame = new Map(ctx.frames.map((f, i) => [f.frame, i] as const));
  const sessions = new Map<CDPSession, SessionState>();

  try {
    // 1. CDP sessions, closed shadow roots.
    for (const read of reads) {
      if (read.unread !== undefined) continue;
      try {
        const session = await abortable(ctx.cdpFor(read.info.frame), signal);
        let state = sessions.get(session);
        if (state === undefined) {
          state = { session, frames: [], documents: [] };
          sessions.set(session, state);
        }
        state.frames.push(read.index);
      } catch (e) {
        if (signal.aborted) throw e;
        read.unread = UNREAD.noSession;
      }
    }
    for (const state of sessions.values()) {
      try {
        await prepareSession(state, key, signal);
      } catch (e) {
        if (signal.aborted) throw e;
        for (const i of state.frames) {
          const r = reads[i];
          if (r !== undefined) r.unread = UNREAD.shadow;
        }
      }
    }

    // 2. Host chains, parents first (ctx.frames lists parents before children).
    for (const read of reads) {
      if (read.index === 0) continue;
      const parentIndex = read.info.parent === null ? undefined : byFrame.get(read.info.parent.frame);
      const parent = parentIndex === undefined ? undefined : reads[parentIndex];
      if (parent === undefined || parent.unread !== undefined) continue; // host stays unknown
      try {
        const p = parent.host;
        const f = await hostFacts(read.info, p, key, signal);
        read.host = {
          known: p.known,
          notRendered: p.notRendered || f.notRendered,
          ariaHidden: p.ariaHidden || f.ariaHidden,
          inert: p.inert || f.inert,
          opacityZero: p.opacityZero || f.opacityZero,
          // false wins, then null (unknown), then true
          visible: p.visible === false || f.visible === false ? false : p.visible === null || f.visible === null ? null : true,
          unmeasured: [...new Set([...p.unmeasured, ...f.unmeasured])],
          partial: p.partial || !f.whole,
          frameNoScroll: f.noScroll,
        };
      } catch (e) {
        if (signal.aborted) throw e;
        // host stays unknown
      }
    }

    // 3. One scan per readable frame.
    for (const read of reads) {
      if (read.unread !== undefined) continue;
      throwIfAborted(signal);
      const arg: ScanArg = { key, frameIndex: read.index, host: read.host };
      try {
        read.scan = await abortable(read.info.frame.evaluate(familyC as unknown as (a: ScanArg) => ScanResult, arg), signal);
        read.url = read.scan.url || read.url;
      } catch (e) {
        if (signal.aborted) throw e;
        read.unread = UNREAD.evaluation;
      }
    }

    // 4. Accessibility tree, only for the elements a scan asked about.
    for (const state of sessions.values()) {
      try {
        await lookUpExposure(state, reads, key, signal);
      } catch (e) {
        if (signal.aborted) throw e;
        // look-ups stay unknown: the elements concerned get cannot_tell
      }
    }
    const release = async (): Promise<void> => {
      await Promise.allSettled(
        reads
          .filter((r) => r.info.readable)
          .map((r) =>
            r.info.frame.evaluate((k: string) => {
              delete (globalThis as unknown as Record<symbol, unknown>)[Symbol.for(k)];
            }, key),
          ),
      );
    };
    const elements = async (index: number, refs: readonly number[]): Promise<(ElementHandle | null)[]> => {
      const read = reads[index];
      const out: (ElementHandle | null)[] = refs.map(() => null);
      if (read === undefined || refs.length === 0) return out;
      try {
        const list = await read.info.frame.evaluateHandle(`(${ELEMENTS})(${JSON.stringify(key)}, ${JSON.stringify(refs)})`);
        try {
          for (const [name, h] of await list.getProperties()) {
            const el = /^\d+$/.test(name) ? h.asElement() : null;
            if (el === null) await h.dispose().catch(() => undefined);
            else out[Number(name)] = el;
          }
        } finally {
          await list.dispose().catch(() => undefined);
        }
      } catch {
        // the frame went away: its elements stay unreachable
      }
      return out;
    };
    return { frames: reads, elements, release };
  } catch (e) {
    await Promise.allSettled(
      reads
        .filter((r) => r.info.readable)
        .map((r) =>
          r.info.frame.evaluate((k: string) => {
            delete (globalThis as unknown as Record<symbol, unknown>)[Symbol.for(k)];
          }, key),
        ),
    );
    throw e;
  } finally {
    await Promise.allSettled(
      [...sessions.values()].map(async ({ session }) => {
        await session.send("Runtime.releaseObjectGroup", { objectGroup: OBJECT_GROUP }).catch(() => undefined);
        await session.send("DOM.disable").catch(() => undefined);
      }),
    );
  }
}
