/**
 * The password rule for steps that type (spec 7.2, Q17; review F1).
 *
 * `fill`, and `press` with a locator, never type into a field of type
 * `password`. The page's own world can lie (a page may patch the `type`
 * getter or `getAttribute`), so the deciding reads are made in an
 * engine-owned isolated world (`GuardCache.worldOf`, design 3.9), whose DOM
 * prototypes page scripts cannot reach:
 *
 * - `fill` resolves the locator to one element, applies Playwright's label
 *   retargeting (`label[for]`, a control inside a wrapping label) to find
 *   the element it would type into, focuses that element, and then checks,
 *   in the isolated world, that the element that received focus is the only
 *   one that did, that it can be filled and that it is not a password
 *   field. It then types into that same element handle, and checks it again
 *   afterwards.
 * - Before any key goes out (`fill`, `press` with a locator, and `press`
 *   without one, whose key goes to whatever has focus), the focused element
 *   of every frame of the page is checked in the isolated world: none may be
 *   a password field, none may be the host of a closed shadow root (focus
 *   inside it cannot be seen), and a focused frame owner must hold a frame
 *   that was read.
 *
 * Every doubt fails closed: a read that fails, times out, or finds a
 * different element than the one focused refuses the step with a fixed
 * reason, and the target is not established.
 *
 * Limit: between the last isolated-world check and the browser inserting
 * the text there is one round trip. A page that turns a field into a
 * password field on a timer inside that window is not caught before
 * typing; the check after typing then fails the step.
 */
import type { CDPSession, ElementHandle, Frame, Page } from "playwright";
import { GuardCache } from "./editable-context.ts";
import type { GuardWorld } from "./editable-context.ts";

/** The `error` of a `fill` on a field of type `password` (7.2, Q17). */
export const FILL_PASSWORD_REFUSED = "the field is of type password: the tool never types into it";
/** The `error` of a `press` while a field of type `password` has focus (Q17). */
export const PRESS_PASSWORD_REFUSED = "the focused field is of type password: the tool never types into it";
/** The `error` when the element that would receive the text cannot be established as not a password field. */
export const FIELD_NOT_CONFIRMED = "the field to type into could not be confirmed as not a password field";
/** The `error` of a `fill` whose element cannot take text (same text as the browser-error table). */
export const FILL_NOT_FILLABLE = "the element cannot be filled";

/** A step refused by the guard; its message is one of the constants above. */
export class GuardRefusal extends Error {}

// ---------------------------------------------------------------------------
// In-page sources. Page world: only a first, cheap filter. Isolated world: the deciding reads.
// ---------------------------------------------------------------------------

/** The few DOM members the page-world functions use (the engine is compiled without the DOM library). */
interface El {
  nodeType: number;
  localName: string;
  parentElement: El | null;
  isContentEditable?: boolean;
  type?: unknown;
  matches(selector: string): boolean;
  closest(selector: string): (El & { control?: El | null }) | null;
  getAttribute(name: string): string | null;
}

/** Playwright 1.64 `InjectedScript.retarget(node, "follow-label")`, the element `fill` types into. */
function retargetFollowLabel(node: El): El | null {
  let el: El | null = node.nodeType === 1 ? node : node.parentElement;
  if (el === null) return null;
  const editable = (e: El): boolean => e.isContentEditable === true;
  if (!el.matches("input, textarea, select") && !editable(el)) {
    el = el.closest("button, [role=button], [role=checkbox], [role=radio]") ?? el;
  }
  if (!el.matches("a, input, textarea, button, select, [role=link], [role=button], [role=checkbox], [role=radio]") && !editable(el)) {
    const label = el.closest("label");
    if (label !== null && label.control !== undefined && label.control !== null) el = label.control;
  }
  return el;
}

/** Page world, before focus: a password field, and whether `fill` can type into it. */
function pagePrecheck(el: El): { password: boolean; fillable: boolean } {
  const input = el.localName === "input";
  const type = input ? String(el.type).toLowerCase() : "";
  const password = input && ((el.getAttribute("type") ?? "").trim().toLowerCase() === "password" || type === "password");
  const kinds = ["", "email", "number", "search", "tel", "text", "url", "color", "date", "time", "datetime-local", "month", "range", "week"];
  const fillable = input ? kinds.includes(type) : el.localName === "textarea" || el.isContentEditable === true;
  return { password, fillable };
}

/** Isolated-world helpers, shared by the expressions below. */
const HELPERS = String.raw`
var deepActive = function () {
  var a = document.activeElement;
  while (a && a.shadowRoot && a.shadowRoot.activeElement) a = a.shadowRoot.activeElement;
  return a;
};
var isPassword = function (el) {
  if (!el || el.nodeType !== 1 || el.localName !== "input") return false;
  var attr = el.getAttribute("type");
  return String(el.type).toLowerCase() === "password" || (attr !== null && attr.trim().toLowerCase() === "password");
};
var isFillable = function (el) {
  if (!el || el.nodeType !== 1 || el.namespaceURI !== "http://www.w3.org/1999/xhtml") return false;
  if (el.localName === "input") {
    var t = String(el.type).toLowerCase();
    return ["", "email", "number", "search", "tel", "text", "url", "color", "date", "time", "datetime-local", "month", "range", "week"].indexOf(t) >= 0;
  }
  return el.localName === "textarea" || el.isContentEditable === true;
};
`;

/** Blur the focused element, then record every element that receives focus. */
const PREPARE = `(function () {${HELPERS}
  var g = globalThis;
  if (g.__rgaaStep && g.__rgaaStep.off) g.__rgaaStep.off();
  var a = deepActive();
  if (a && a !== document.body && a !== document.documentElement && typeof a.blur === "function") a.blur();
  var s = { seen: [], el: null };
  var on = function (e) { var t = e.composedPath()[0] || e.target; if (t && t.nodeType === 1) s.seen.push(t); };
  window.addEventListener("focus", on, true);
  s.off = function () { window.removeEventListener("focus", on, true); };
  g.__rgaaStep = s;
  return true;
})()`;

/** After focus: the focused element is the only one that received focus, can be filled, is not a password field. */
const VERIFY = `(function () {${HELPERS}
  var s = globalThis.__rgaaStep;
  if (!s) return null;
  s.off();
  var a = deepActive();
  s.el = a;
  return { same: s.seen.length === 1 && s.seen[0] === a, fillable: isFillable(a), password: isPassword(a) };
})()`;

/** After typing: the element typed into is still not a password field. */
const AFTER = `(function () {${HELPERS}
  var s = globalThis.__rgaaStep;
  if (!s || !s.el) return null;
  var el = s.el;
  globalThis.__rgaaStep = undefined;
  return { password: isPassword(el), connected: el.isConnected === true };
})()`;

/** Stop recording, when a step stops early. */
const CLEANUP = `(function () { var s = globalThis.__rgaaStep; if (s && s.off) s.off(); globalThis.__rgaaStep = undefined; return true; })()`;

const DEEP_ACTIVE = `(function () {${HELPERS} return deepActive(); })()`;
const IS_PASSWORD_FN = `function () {${HELPERS} return isPassword(this); }`;

// ---------------------------------------------------------------------------
// CDP
// ---------------------------------------------------------------------------

interface EvalResult {
  result?: { value?: unknown; objectId?: string; subtype?: string };
  exceptionDetails?: unknown;
}

async function evaluateIn(world: GuardWorld, expression: string): Promise<unknown> {
  const r = (await world.session.send("Runtime.evaluate", { expression, contextId: world.world, returnByValue: true })) as EvalResult;
  if (r.exceptionDetails !== undefined) throw new GuardRefusal(FIELD_NOT_CONFIRMED);
  return r.result?.value;
}

/** Reject with `GuardRefusal(message)` after `ms`: by default, a check that does not finish is a check that failed. */
async function inTime<T>(promise: Promise<T>, ms: number, message: string = FIELD_NOT_CONFIRMED): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new GuardRefusal(message)), ms);
  });
  try {
    return await Promise.race([promise, timeout]);
  } finally {
    clearTimeout(timer);
  }
}

type FramesVerdict = "safe" | "password" | "unknown";

/** The frame owner elements: focus on one of them means the keys go into the frame it holds. */
const FRAME_OWNERS = ["iframe", "frame", "fencedframe", "object", "embed"];

/**
 * One frame document's verdict on its deepest focused element, with that
 * document's CDP frame id and, when the focused element is a frame owner,
 * the id of the frame it holds (the keys go there).
 */
interface FrameRead {
  verdict: FramesVerdict;
  frameId?: string;
  child?: string;
}

/** The focused element of one frame document, read in its isolated world. */
async function frameVerdict(cache: GuardCache, frame: Frame): Promise<FrameRead> {
  const world = await cache.worldOf(frame, undefined, true);
  if (world === null) return { verdict: "unknown" };
  // `GuardWorld.key` is `<frameId>|<loaderId>`.
  const frameId = world.key.slice(0, world.key.lastIndexOf("|"));
  const session: CDPSession = world.session;
  const r = (await session.send("Runtime.evaluate", { expression: DEEP_ACTIVE, contextId: world.world, returnByValue: false })) as EvalResult;
  if (r.exceptionDetails !== undefined) return { verdict: "unknown" };
  const objectId = r.result?.objectId;
  if (objectId === undefined) return { verdict: r.result?.subtype === "null" || r.result?.value === null ? "safe" : "unknown", frameId };
  try {
    const pw = (await session.send("Runtime.callFunctionOn", { objectId, functionDeclaration: IS_PASSWORD_FN, returnByValue: true })) as EvalResult;
    if (pw.exceptionDetails !== undefined || typeof pw.result?.value !== "boolean") return { verdict: "unknown" };
    if (pw.result.value) return { verdict: "password" };
    const described = (await session.send("DOM.describeNode", { objectId, depth: 1, pierce: true })) as {
      node?: { localName?: string; frameId?: string; shadowRoots?: Array<{ shadowRootType?: string }> };
    };
    const node = described.node;
    if (node === undefined) return { verdict: "unknown" };
    // Focus inside a closed shadow root cannot be seen from the host.
    if ((node.shadowRoots ?? []).some((root) => root.shadowRootType === "closed")) return { verdict: "unknown" };
    if (typeof node.frameId === "string" && node.frameId.length > 0) return { verdict: "safe", frameId, child: node.frameId };
    // A focused frame owner whose frame cannot be named: where the keys go cannot be followed.
    if (FRAME_OWNERS.includes(String(node.localName ?? "").toLowerCase())) return { verdict: "unknown" };
    return { verdict: "safe", frameId };
  } finally {
    await session.send("Runtime.releaseObject", { objectId }).catch(() => undefined);
  }
}

/**
 * The focused element of every frame of the page: keys go to one of them.
 * Each frame document is read in its own isolated world (a same-process
 * frame through its host's session, an out-of-process one through its own),
 * and the focus is followed across frames: a document whose focused element
 * is a frame owner hands the keys to that frame, which must be one of those
 * read. A document that cannot be read, a closed shadow root on the focus
 * path, or a focused frame that was not read gives "unknown".
 */
async function framesVerdict(cache: GuardCache, page: Page): Promise<FramesVerdict> {
  let verdict: FramesVerdict = "safe";
  const read = new Set<string>();
  const handedTo: string[] = [];
  for (const frame of page.frames()) {
    if (frame.isDetached()) continue;
    let v: FrameRead;
    try {
      v = await frameVerdict(cache, frame);
    } catch {
      v = { verdict: "unknown" };
    }
    if (v.verdict === "password") return "password";
    if (v.verdict === "unknown") verdict = "unknown";
    if (v.frameId !== undefined) read.add(v.frameId);
    if (v.child !== undefined) handedTo.push(v.child);
  }
  if (handedTo.some((id) => !read.has(id))) return "unknown";
  return verdict;
}

// ---------------------------------------------------------------------------
// The steps
// ---------------------------------------------------------------------------

/** Milliseconds left before `deadline`, at least 1. */
const left = (deadline: number): number => Math.max(1, deadline - Date.now());

/**
 * `fill` (7.2): type `value` into the element the locator resolves to,
 * never into a password field. Playwright errors (timeouts, a locator that
 * is not valid, several matches) propagate for the caller to classify; the
 * guard's own refusals are `GuardRefusal`.
 */
export async function guardedFill(page: Page, locator: string, value: string, timeout: number): Promise<void> {
  const deadline = Date.now() + timeout;
  const field = page.locator(locator);
  await field.waitFor({ state: "visible", timeout: left(deadline) });
  const handle = await field.elementHandle({ timeout: left(deadline) });
  let target: ElementHandle | null = null;
  const cache = new GuardCache();
  let world: GuardWorld | null = null;
  try {
    // The element Playwright's `fill` would type into.
    const retargeted = await handle.evaluateHandle(retargetFollowLabel as unknown as (node: unknown) => unknown);
    target = retargeted.asElement() as ElementHandle | null;
    if (target === null) {
      await retargeted.dispose();
      throw new GuardRefusal(FIELD_NOT_CONFIRMED);
    }
    const pre = await target.evaluate(pagePrecheck as unknown as (el: unknown) => { password: boolean; fillable: boolean });
    if (pre.password) throw new GuardRefusal(FILL_PASSWORD_REFUSED);
    if (!pre.fillable) throw new GuardRefusal(FILL_NOT_FILLABLE);
    await target.waitForElementState("editable", { timeout: left(deadline) });

    const frame = await target.ownerFrame();
    if (frame === null) throw new GuardRefusal(FIELD_NOT_CONFIRMED);
    world = await inTime(cache.worldOf(frame, undefined, true), left(deadline));
    if (world === null) throw new GuardRefusal(FIELD_NOT_CONFIRMED);
    const w = world;
    if ((await inTime(evaluateIn(w, PREPARE), left(deadline))) !== true) throw new GuardRefusal(FIELD_NOT_CONFIRMED);
    await inTime(target.focus(), left(deadline));

    // After focus, in the isolated world: the element that received focus.
    const after = (await inTime(evaluateIn(w, VERIFY), left(deadline))) as { same: boolean; fillable: boolean; password: boolean } | null;
    if (after === null || typeof after !== "object") throw new GuardRefusal(FIELD_NOT_CONFIRMED);
    if (after.password) throw new GuardRefusal(FILL_PASSWORD_REFUSED);
    if (!after.same || !after.fillable) throw new GuardRefusal(FIELD_NOT_CONFIRMED);

    // Right before typing: no frame's focused element is a password field.
    const frames = await inTime(framesVerdict(cache, page), left(deadline));
    if (frames === "password") throw new GuardRefusal(FILL_PASSWORD_REFUSED);
    if (frames !== "safe") throw new GuardRefusal(FIELD_NOT_CONFIRMED);

    // `target` is an input, a textarea or an editable element: Playwright does not retarget it.
    await target.fill(value, { timeout: left(deadline) });

    // After typing: the field must still not be a password field (a flip inside the last round trip).
    const typed = (await inTime(evaluateIn(w, AFTER), Math.max(left(deadline), 1_000))) as { password: boolean } | null;
    if (typed === null || typeof typed !== "object") throw new GuardRefusal(FIELD_NOT_CONFIRMED);
    if (typed.password) throw new GuardRefusal(FILL_PASSWORD_REFUSED);
  } finally {
    if (world !== null) await world.session.send("Runtime.evaluate", { expression: CLEANUP, contextId: world.world }).catch(() => undefined);
    await cache.dispose().catch(() => undefined);
    if (target !== null) await target.dispose().catch(() => undefined);
    await handle.dispose().catch(() => undefined);
  }
}

/**
 * `press` with a locator: focus the element, then press the key only when
 * no frame's focused element is a password field.
 */
export async function guardedPress(page: Page, locator: string, key: string, timeout: number, notReady: string): Promise<void> {
  const deadline = Date.now() + timeout;
  const handle = await page.locator(locator).elementHandle({ timeout: left(deadline) });
  const cache = new GuardCache();
  try {
    await inTime(handle.focus(), left(deadline));
    const frames = await inTime(framesVerdict(cache, page), left(deadline));
    if (frames === "password") throw new GuardRefusal(PRESS_PASSWORD_REFUSED);
    if (frames !== "safe") throw new GuardRefusal(FIELD_NOT_CONFIRMED);
    await inTime(page.keyboard.press(key), left(deadline), notReady);
  } finally {
    await cache.dispose().catch(() => undefined);
    await handle.dispose().catch(() => undefined);
  }
}

/**
 * `press` without a locator (gate review 2026-12-08, Q88): the key goes to
 * whatever has focus, which an earlier step or the page itself may have put
 * in a password field. The same check as `guardedPress` runs right before
 * the key goes out, with the same single round trip between them: the
 * focused element of every frame is read in its isolated world, focus is
 * followed through open shadow roots and into same- and cross-origin
 * frames, and the step is refused when that element is a password field or
 * when any level cannot be resolved (a closed shadow root, a frame that
 * cannot be reached, a focused frame owner whose frame was not read),
 * whatever the key.
 *
 * Nothing focused: when the deepest focused element of the top document is
 * its `body` or `html` and no frame holds focus, the browser dispatches the
 * key to that `body`. It is not a text field, so no text is inserted
 * anywhere, and the press is allowed (the check finds it "safe": no frame's
 * focused element is a password field, and no focused frame owner hands the
 * key on). A frame whose own focused element is its `body` is "safe" for the
 * same reason. A page script that moves focus into a password field from its
 * own `keydown` handler, after the check, is the race stated in design 7 for
 * the locator path too.
 */
export async function guardedFocusedPress(page: Page, key: string, timeout: number, notReady: string): Promise<void> {
  const deadline = Date.now() + timeout;
  const cache = new GuardCache();
  try {
    const frames = await inTime(framesVerdict(cache, page), left(deadline));
    if (frames === "password") throw new GuardRefusal(PRESS_PASSWORD_REFUSED);
    if (frames !== "safe") throw new GuardRefusal(FIELD_NOT_CONFIRMED);
    await inTime(page.keyboard.press(key), left(deadline), notReady);
  } finally {
    await cache.dispose().catch(() => undefined);
  }
}
