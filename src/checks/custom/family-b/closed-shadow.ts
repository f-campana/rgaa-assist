/**
 * Family B: closed shadow trees, read through the Chrome DevTools Protocol.
 *
 * A script in the page cannot reach a closed shadow root, so `scanDocument`
 * never sees one. Both records abstain on a listed element or attribute
 * inside a shadow tree, and on a shadow root the check cannot read. To tell
 * the two apart instead of abstaining on every page, this pass asks each CDP
 * target of the page for its whole DOM, shadow roots included
 * (`DOM.getDocument` with `pierce`), and looks inside every closed shadow root
 * (user-agent shadow roots are the browser's own and are skipped).
 *
 * Read only: `DOM.getDocument` changes nothing in the page.
 *
 * RECORD: when a target's DOM cannot be read through CDP, the check cannot
 * know whether a closed shadow root exists there, and abstains as on "a
 * shadow root the check cannot read". Both records name only that case.
 *
 * Everything inside a shadow tree only ever leads to "cannot tell", so the
 * matching here is deliberately loose: an element whose local name, or an
 * attribute whose name (or local part after a prefix), is a listed or
 * obsolete name once ASCII-lowercased counts. CDP gives no namespace for an
 * element, so the HTML-namespace distinctions of the records are not made
 * here; they could only turn one abstention into another.
 *
 * No page text leaves this pass: a hit is the element's CDP backend node id
 * with the frame whose session read it (the engine reads through that
 * session), and an unreadable target is a frame and a fixed reason.
 */
import type { CDPSession, Frame } from "playwright";
import type { CheckContext } from "../../types.ts";

/** The subset of a CDP `DOM.Node` this pass reads. */
interface CdpNode {
  nodeType: number;
  backendNodeId: number;
  nodeName: string;
  localName?: string;
  attributes?: string[];
  children?: CdpNode[];
  shadowRoots?: CdpNode[];
  shadowRootType?: "user-agent" | "open" | "closed";
  templateContent?: CdpNode;
  contentDocument?: CdpNode;
}

export interface ClosedShadowHit {
  check: "E" | "A";
  /** The frame whose CDP session read the node. */
  frame: Frame;
  backendNodeId: number;
}

/** Why a CDP target's DOM was not read: fixed values. */
export const CLOSED_UNREAD = {
  noSession: "no CDP session could be opened for the frame",
  dom: "the DOM, closed shadow roots included, could not be read through CDP",
} as const;
export type ClosedUnreadReason = (typeof CLOSED_UNREAD)[keyof typeof CLOSED_UNREAD];

export interface ClosedShadowReading {
  /** Closed shadow roots found, in every CDP target read. */
  closedRoots: number;
  /** Elements visited inside closed shadow roots. */
  elements: number;
  hits: ClosedShadowHit[];
  /** Hits counted, kept or not. */
  totals: { E: number; A: number };
  /** CDP targets whose DOM could not be read: a frame of the target and the reason. */
  unreadable: { frame: Frame; reason: ClosedUnreadReason }[];
}

export interface ClosedShadowNames {
  /** 10.1.1: listed elements and multicol, nobr, spacer. */
  elementNames: readonly string[];
  /** 10.1.2: listed attributes and the obsolete ones. */
  attributeNames: readonly string[];
  sampleCap: number;
  timeoutMs: number;
}

const asciiLower = (s: string): string => s.replace(/[A-Z]/g, (c) => String.fromCharCode(c.charCodeAt(0) + 32));

function withTimeout<T>(p: Promise<T>, ms: number, what: string): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
  const t = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(`${what} did not finish within ${ms} ms`)), ms);
  });
  return Promise.race([p, t]).finally(() => clearTimeout(timer));
}

export async function readClosedShadowRoots(ctx: CheckContext, names: ClosedShadowNames): Promise<ClosedShadowReading> {
  const elementNames = new Set(names.elementNames);
  const attributeNames = new Set(names.attributeNames);
  const reading: ClosedShadowReading = { closedRoots: 0, elements: 0, hits: [], totals: { E: 0, A: 0 }, unreadable: [] };

  const sessions: { session: CDPSession; frame: Frame }[] = [];
  for (const info of ctx.frames) {
    let session: CDPSession;
    try {
      session = await withTimeout(ctx.cdpFor(info.frame), names.timeoutMs, "opening a CDP session");
    } catch {
      reading.unreadable.push({ frame: info.frame, reason: CLOSED_UNREAD.noSession });
      continue;
    }
    if (!sessions.some((s) => s.session === session)) sessions.push({ session, frame: info.frame });
  }

  let frame: Frame | undefined;
  const push = (check: "E" | "A", node: CdpNode): void => {
    reading.totals[check]++;
    if (reading.totals[check] <= names.sampleCap && frame !== undefined) reading.hits.push({ check, frame, backendNodeId: node.backendNodeId });
  };

  const visit = (node: CdpNode, inClosed: boolean): void => {
    if (node.nodeType === 1 && inClosed) {
      reading.elements++;
      const local = node.localName ?? node.nodeName;
      if (elementNames.has(asciiLower(local))) push("E", node);
      const attrs = node.attributes ?? [];
      for (let i = 0; i < attrs.length; i += 2) {
        const name = attrs[i] ?? "";
        const localPart = name.includes(":") ? name.slice(name.indexOf(":") + 1) : name;
        if (attributeNames.has(asciiLower(name)) || attributeNames.has(asciiLower(localPart))) push("A", node);
      }
    }
    for (const c of node.children ?? []) visit(c, inClosed);
    if (node.templateContent) visit(node.templateContent, inClosed);
    for (const root of node.shadowRoots ?? []) {
      if (root.shadowRootType === "user-agent") continue;
      const closed = root.shadowRootType === "closed";
      if (closed) reading.closedRoots++;
      visit(root, inClosed || closed);
    }
    // A same-process frame's document is part of this target's tree; an
    // out-of-process one is read through its own session.
    if (node.contentDocument) visit(node.contentDocument, inClosed);
  };

  for (const s of sessions) {
    try {
      const { root } = (await withTimeout(
        s.session.send("DOM.getDocument", { depth: -1, pierce: true }),
        names.timeoutMs,
        "DOM.getDocument",
      )) as { root: CdpNode };
      frame = s.frame;
      visit(root, false);
    } catch {
      reading.unreadable.push({ frame: s.frame, reason: CLOSED_UNREAD.dom });
    }
  }
  return reading;
}
