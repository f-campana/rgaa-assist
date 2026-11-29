/**
 * Building check results for family A and `custom/8-2-id-duplicate`
 * (`src/checks/types.ts`). Results are sourced (`../sourced.ts`): the engine
 * derives every page-derived piece. Failure messages are constant and
 * declared.
 */
import type { ElementHandle, Frame } from "playwright";
import type { CheckFailure, FrameInfo, SourcedEvidence } from "../../types.ts";
import { declaredFailure, enumValue, frameUrl, textItem } from "../sourced.ts";
import type { RenderedFrame } from "./frames.ts";

export const READ_FAILED = "reading the top-level document failed";
export const FRAMES_FAILED = "examining the frames failed";

export function checkError(message: string): CheckFailure {
  return declaredFailure("check_error", message);
}

/** The main frame, readable; or the failure to return. */
export function mainFrameOrFailure(frames: readonly FrameInfo[]): FrameInfo | CheckFailure {
  const main = frames[0];
  if (main === undefined || main.parent !== null) return checkError("the engine gave no main frame");
  if (!main.readable) return declaredFailure("scope_unreadable", "the top-level document cannot be read");
  return main;
}

/** The document element of `frame`, as an element handle; null when there is none. */
export async function rootElement(frame: Frame): Promise<ElementHandle | null> {
  const h = await frame.evaluateHandle("document.documentElement");
  const el = h.asElement();
  if (el === null) await h.dispose().catch(() => undefined);
  return el;
}

/** Templates and the enumeration of frame notes (one item per framed document a frame clause abstained on). */
export const FRAME_TEMPLATES = {
  known: "Frame: a rendered iframe or frame at {0}: {1}.",
  unknown: "Frame: a frame whose element could not be reached (counted as a rendered iframe or frame) at {0}: {1}.",
} as const;
export const FRAME_ENUM = "frameProblem";

/** One item per framed document a frame clause abstained on; `why` is a value of `FRAME_ENUM`. */
export function frameItem(frame: RenderedFrame, why: string): SourcedEvidence {
  return textItem(frame.elementKnown ? FRAME_TEMPLATES.known : FRAME_TEMPLATES.unknown, frameUrl(frame.frame), enumValue(FRAME_ENUM, why));
}
