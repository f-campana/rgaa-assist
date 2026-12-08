/**
 * Establishing one target (spec 7.4, 8.1) and the frames and CDP sessions a
 * provider gets (`src/checks/types.ts`).
 *
 * Each target gets a fresh context, the page loaded and network idle awaited
 * up to the settle timeout; then the page's `expect`, and for a declared
 * state its steps and `expect` (7.2 to 7.4). The saved session is loaded into
 * the context only for a page marked `authenticated` (7.4, 8.7).
 */
import type { Browser, BrowserContext, CDPSession, Frame, Page } from "playwright";
import { stepAction } from "../schema/index.ts";
import type { Expect, Size, Step, TargetExecution } from "../schema/index.ts";
import type { FrameInfo } from "../checks/types.ts";
import { CONTEXT_SETTINGS } from "./browser.ts";
import type { EngineTimeouts } from "./browser.ts";
import type { TargetSpec } from "./sample.ts";
import type { Sanitiser } from "./sanitise.ts";
import type { StorageState } from "./session.ts";
import { EngineBugError } from "./run-checks.ts";
import { browserFailure, classifyPageOrBrowser, stepFailure } from "./error-class.ts";
import { GuardRefusal, guardedFill, guardedFocusedPress, guardedPress } from "./step-guard.ts";
export { FIELD_NOT_CONFIRMED, FILL_NOT_FILLABLE, FILL_PASSWORD_REFUSED, PRESS_PASSWORD_REFUSED } from "./step-guard.ts";

/** The engine's own timeout: its message is engine-built text. */
export class EngineTimeout extends Error {}

/** Reject with `message` when `promise` has not settled within `ms`. */
export async function withTimeout<T>(promise: Promise<T>, ms: number, message: string): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new EngineTimeout(message)), ms);
  });
  try {
    return await Promise.race([promise, timeout]);
  } finally {
    clearTimeout(timer);
  }
}


// ---------------------------------------------------------------------------
// CDP sessions
// ---------------------------------------------------------------------------

const NO_SEPARATE_SESSION = "does not have a separate CDP session";

/**
 * `cdpFor(frame)`: the session of the frame's own CDP target. The main frame
 * uses a session on the page. An out-of-process frame gets its own session
 * (`context.newCDPSession(frame)`). A same-process frame uses the session of
 * its nearest ancestor that has one (the page's, or an out-of-process
 * parent's). Sessions are cached and detached by `detachAll`.
 */
export function createCdpSessions(context: BrowserContext, page: Page): {
  cdpFor(frame: Frame): Promise<CDPSession>;
  detachAll(): Promise<void>;
} {
  const byFrame = new Map<Frame, Promise<CDPSession>>();
  const created: Promise<CDPSession>[] = [];

  const cdpFor = (frame: Frame): Promise<CDPSession> => {
    const cached = byFrame.get(frame);
    if (cached !== undefined) return cached;
    let result: Promise<CDPSession>;
    if (frame === page.mainFrame()) {
      result = context.newCDPSession(page);
      created.push(result);
    } else {
      const own = context.newCDPSession(frame);
      result = own.then(
        (session) => {
          created.push(own);
          return session;
        },
        (e: unknown) => {
          const parent = frame.parentFrame();
          if (parent !== null && e instanceof Error && e.message.includes(NO_SEPARATE_SESSION)) return cdpFor(parent);
          throw e;
        },
      );
    }
    byFrame.set(frame, result);
    // Do not cache a failure: a later call may succeed.
    result.catch(() => byFrame.delete(frame));
    return result;
  };

  const detachAll = async (): Promise<void> => {
    const sessions = await Promise.allSettled(created);
    await Promise.allSettled(
      sessions.flatMap((s) => (s.status === "fulfilled" ? [s.value.detach()] : [])),
    );
    byFrame.clear();
    created.length = 0;
  };

  return { cdpFor, detachAll };
}

// ---------------------------------------------------------------------------
// Frames
// ---------------------------------------------------------------------------

interface Probe {
  readable: boolean;
  origin: string | null;
  reason?: string;
}

async function probeFrame(frame: Frame, ms: number): Promise<Probe> {
  if (frame.isDetached()) return { readable: false, origin: null, reason: "the frame is detached" };
  try {
    const origin = await withTimeout(
      frame.evaluate(() => (globalThis as unknown as { origin: string }).origin),
      ms,
      `the evaluation did not finish within ${ms} ms`,
    );
    return { readable: true, origin };
  } catch (e) {
    return { readable: false, origin: null, reason: e instanceof EngineTimeout ? e.message : classifyPageOrBrowser(e).message };
  }
}

function urlOrigin(url: string): string | null {
  try {
    const o = new URL(url).origin;
    return o === "null" ? null : o;
  } catch {
    return null;
  }
}

/**
 * Children of `parent` in document order: by the position of their frame
 * element among the `iframe`, `frame`, `object` and `embed` elements of the
 * parent's document. A frame whose element cannot be placed (inside a shadow
 * root, or the parent cannot be read) comes after the others, in the order
 * Playwright lists it.
 */
async function orderedChildren(parent: Frame, ms: number): Promise<Frame[]> {
  const kids = parent.childFrames();
  const positions = await Promise.all(
    kids.map(async (kid) => {
      try {
        const handle = await withTimeout(kid.frameElement(), ms, "frame element timeout");
        try {
          return await withTimeout(
            handle.evaluate((el) =>
              Array.from(el.ownerDocument.querySelectorAll("iframe, frame, object, embed")).indexOf(el),
            ),
            ms,
            "frame position timeout",
          );
        } finally {
          await handle.dispose().catch(() => undefined);
        }
      } catch {
        return -1;
      }
    }),
  );
  return kids
    .map((frame, i) => ({ frame, i, pos: positions[i] ?? -1 }))
    .sort((a, b) => {
      const pa = a.pos < 0 ? Number.MAX_SAFE_INTEGER : a.pos;
      const pb = b.pos < 0 ? Number.MAX_SAFE_INTEGER : b.pos;
      return pa !== pb ? pa - pb : a.i - b.i;
    })
    .map((x) => x.frame);
}

/**
 * Every frame of the page, main frame first, then in document tree order,
 * depth first. `readable`: an evaluation in the frame succeeded within the
 * frame-probe timeout. `crossOrigin`: the frame's origin (its document's
 * `origin`, or its URL's when it cannot be read; an `about:` frame that
 * cannot be read takes its parent's) differs from the main frame's.
 */
export async function collectFrames(page: Page, frameProbeMs: number): Promise<FrameInfo[]> {
  const main = page.mainFrame();
  const out: FrameInfo[] = [];
  const mainProbe = await probeFrame(main, frameProbeMs);
  const mainOrigin = mainProbe.origin ?? urlOrigin(main.url());

  const visit = async (frame: Frame, parent: FrameInfo | null, parentOrigin: string | null): Promise<void> => {
    const probe = frame === main ? mainProbe : await probeFrame(frame, frameProbeMs);
    let origin = probe.origin;
    if (origin === null) {
      origin = frame.url().startsWith("about:") ? parentOrigin : urlOrigin(frame.url());
    }
    const info: FrameInfo = {
      frame,
      parent,
      crossOrigin: frame === main ? false : origin === null || origin === "null" || origin !== mainOrigin,
      readable: probe.readable,
      ...(probe.readable ? {} : { unreadableReason: probe.reason ?? "unknown" }),
    };
    out.push(info);
    for (const child of await orderedChildren(frame, frameProbeMs)) {
      await visit(child, info, origin);
    }
  };
  await visit(main, null, mainOrigin);
  return out;
}

// ---------------------------------------------------------------------------
// The target
// ---------------------------------------------------------------------------

export interface TargetOptions {
  timeouts: EngineTimeouts;
  sanitiser: Sanitiser;
  /**
   * Called on the fresh context before the page is created. The engine
   * passes nothing; the test fixtures use it to refuse any request that
   * would leave the machine.
   */
  prepareContext?: (context: BrowserContext) => Promise<void>;
  /**
   * The saved session, read by `readSession`. Loaded only into the context
   * of a target whose page is marked `authenticated`; required for one.
   */
  storageState?: StorageState;
}

/** The not-established reason when Playwright refuses the saved session (fixed text, nothing from the file). */
export const SESSION_NOT_LOADED = "the saved session could not be loaded";

/** What a provider needs from an established target, before options and signal. */
export interface ExaminableTarget {
  targetId: string;
  context: BrowserContext;
  page: Page;
  frames: readonly FrameInfo[];
  cdpFor(frame: Frame): Promise<CDPSession>;
}

export interface TargetHandle {
  /** Ready for the run file: URLs already sanitised. */
  execution: TargetExecution;
  /** Present exactly when the target was established. */
  examinable?: ExaminableTarget;
  /**
   * Why the target was not established (sanitised). The run file has no
   * field for it; the engine returns it in its messages.
   */
  notEstablishedReason?: string;
  /** Network idle was reached within the settle timeout. */
  settled: boolean;
  /** Detach the CDP sessions and close the context. Safe to call twice. */
  close(): Promise<void>;
}

/**
 * Establish one target in a fresh context (7.4): load the page, wait for
 * network idle up to the settle timeout, check the page's own `expect`, then,
 * for a declared state, check the state's `expect` once (7.3: already met
 * gives `expect_already_met`), replay the state's steps in order, and wait
 * for its `expect`. Every failure gives a fixed, engine-built reason: never
 * page text, a locator, an address or a value.
 */
export async function establishTarget(browser: Browser, spec: TargetSpec, options: TargetOptions): Promise<TargetHandle> {
  const { timeouts, sanitiser } = options;

  let storageState: StorageState | undefined;
  if (spec.authenticated) {
    // The schema refuses an authenticated page without a session; reaching here without one is an engine bug.
    if (options.storageState === undefined) throw new EngineBugError(`${spec.targetId}: authenticated page without a saved session`);
    storageState = options.storageState;
  }

  let context: BrowserContext;
  try {
    context = await browser.newContext({
      ...CONTEXT_SETTINGS,
      viewport: { ...spec.viewport },
      ...(storageState === undefined ? {} : { storageState: structuredClone(storageState) }),
    });
  } catch (e) {
    if (storageState === undefined) throw e;
    // Playwright's message can quote a cookie or an origin from the file: never kept.
    // Review F4: no page existed, so no viewport was applied. The run-file schema
    // (`src/schema/run.ts`) requires a size for `applied` and has no "none", so it
    // repeats the requested size; `established: false` and `sessionLoaded: false`
    // say that nothing was loaded. Reporting "none" needs a schema change.
    return {
      execution: {
        targetId: spec.targetId,
        requestedUrl: sanitiser.url(spec.url).value,
        effectiveUrl: sanitiser.url("about:blank").value,
        viewport: { requested: { ...spec.viewport }, applied: { ...spec.viewport } },
        sessionLoaded: false,
        prerequisitesMet: [],
        steps: [],
        expect: { declared: spec.pageExpect !== undefined || spec.state !== undefined, metBeforeSteps: null, met: null },
        established: false,
      },
      notEstablishedReason: SESSION_NOT_LOADED,
      settled: false,
      close: async () => undefined,
    };
  }
  let closed = false;
  let detach: () => Promise<void> = async () => undefined;
  const close = async (): Promise<void> => {
    if (closed) return;
    closed = true;
    await detach().catch(() => undefined);
    await context.close().catch(() => undefined);
  };

  try {
    if (options.prepareContext !== undefined) await options.prepareContext(context);
    const page = await context.newPage();

    let failure: string | undefined;
    try {
      const response = await page.goto(spec.url, { waitUntil: "load", timeout: timeouts.navigation });
      if (response === null) failure = "navigation gave no main response";
      else if (response.status() >= 400) failure = `the main response has status ${response.status()}`;
    } catch (e) {
      failure = `navigation failed: ${browserFailure(e)}`;
    }

    let settled = false;
    if (failure === undefined) settled = await settle(page, timeouts.settle);

    const progress: StateProgress = {
      steps: [],
      expect: { declared: spec.pageExpect !== undefined || spec.state !== undefined, metBeforeSteps: null, met: null },
      requestedViewport: { ...spec.viewport },
      settled,
    };
    if (failure === undefined) failure = await establishState(page, spec, timeouts, sanitiser, progress);

    const applied = await readViewport(page, progress.requestedViewport, timeouts.frameProbe);
    const reached = page.url();
    const established = failure === undefined;
    const execution: TargetExecution = {
      targetId: spec.targetId,
      requestedUrl: sanitiser.url(spec.url).value,
      effectiveUrl: sanitiser.url(reached.length > 0 ? reached : "about:blank").value,
      viewport: { requested: progress.requestedViewport, applied },
      sessionLoaded: storageState !== undefined,
      prerequisitesMet: established && spec.state !== undefined ? ["state"] : [],
      steps: progress.steps,
      expect: progress.expect,
      established,
    };

    if (failure !== undefined) {
      return { execution, notEstablishedReason: sanitiser.text(failure).value, settled: progress.settled, close };
    }

    const sessions = createCdpSessions(context, page);
    detach = sessions.detachAll;
    const frames = await collectFrames(page, timeouts.frameProbe);
    return {
      execution,
      examinable: { targetId: spec.targetId, context, page, frames, cdpFor: sessions.cdpFor },
      settled: progress.settled,
      close,
    };
  } catch (e) {
    await close();
    throw e;
  }
}

// ---------------------------------------------------------------------------
// States: `expect` and steps (7.2, 7.3)
// ---------------------------------------------------------------------------

/** The not-established reason when a state's `expect` holds before its steps (7.3). */
export const EXPECT_ALREADY_MET = "the state's expect was already met before the steps";
/** The `error` of a declared step that did not run because an earlier one failed. */
export const STEP_NOT_RUN = "not run: an earlier step failed";
/** The `error` of each declared step when the state's `expect` held before the steps (7.3, review F4). */
export const STEP_NOT_RUN_EXPECT_MET = "not run: the state's expect was already met";

/** What establishing a state has recorded so far. */
interface StateProgress {
  steps: TargetExecution["steps"];
  expect: TargetExecution["expect"];
  /** The sample's viewport, or the size of the last `setViewport` step that ran. */
  requestedViewport: Size;
  /** Network idle reached after loading, and after the steps when there are any. */
  settled: boolean;
}

/** A step the engine refuses or rejects itself; its message is engine-built. */
class StepRefusal extends Error {}

async function settle(page: Page, ms: number): Promise<boolean> {
  return page
    .waitForLoadState("networkidle", { timeout: ms })
    .then(() => true)
    .catch(() => false);
}

/**
 * The page's `expect`, then the state's: before the steps, the steps, and
 * after them. Returns the not-established reason, or `undefined` when the
 * target is established. Updates `progress` as it goes.
 */
async function establishState(
  page: Page,
  spec: TargetSpec,
  timeouts: EngineTimeouts,
  sanitiser: Sanitiser,
  progress: StateProgress,
): Promise<string | undefined> {
  if (spec.pageExpect !== undefined) {
    const loaded = await waitForExpect(page, spec.pageExpect, timeouts.expect);
    if (spec.state === undefined) progress.expect.met = loaded.met;
    if (!loaded.met) return `the page's expect ${loaded.reason}`;
  }
  const state = spec.state;
  if (state === undefined) return undefined;

  // 7.3: evaluated once on the page as loaded, before the steps, without waiting.
  const before = await evaluateExpectOnce(page, state.expect, timeouts.expect);
  if (before.error !== undefined) return `the state's expect could not be evaluated: ${before.error}`;
  progress.expect.metBeforeSteps = before.met;
  if (before.met) {
    // 7.4, "the outcome of each step": every declared step is listed as not run.
    for (const step of state.steps) progress.steps.push({ action: stepAction(step), ok: false, error: STEP_NOT_RUN_EXPECT_MET });
    return EXPECT_ALREADY_MET;
  }

  for (let i = 0; i < state.steps.length; i++) {
    const step = state.steps[i] as Step;
    const action = stepAction(step);
    try {
      await runStep(page, step, timeouts, progress);
      progress.steps.push({ action, ok: true });
    } catch (e) {
      const notReady = `the element was not ready within ${timeouts.step} ms`;
      const message = e instanceof StepRefusal || e instanceof GuardRefusal ? e.message : e instanceof EngineTimeout ? notReady : stepFailure(e, notReady);
      progress.steps.push({ action, ok: false, error: sanitiser.text(message).value });
      for (const rest of state.steps.slice(i + 1)) progress.steps.push({ action: stepAction(rest), ok: false, error: STEP_NOT_RUN });
      return `step ${i + 1} (${action}) failed: ${message}`;
    }
  }

  await page.waitForLoadState("load", { timeout: timeouts.navigation }).catch(() => undefined);
  progress.settled = await settle(page, timeouts.settle);

  const after = await waitForExpect(page, state.expect, timeouts.expect);
  progress.expect.met = after.met;
  if (!after.met) return `the state's expect ${after.reason} after the steps`;
  return undefined;
}

/** Replay one step (7.2). Throws on failure; the caller classifies the error and never quotes it. */
async function runStep(page: Page, step: Step, timeouts: EngineTimeouts, progress: StateProgress): Promise<void> {
  const timeout = timeouts.step;
  if ("navigate" in step) {
    const response = await page.goto(step.navigate, { waitUntil: "load", timeout: timeouts.navigation });
    if (response !== null && response.status() >= 400) {
      throw new StepRefusal(`the navigation response has status ${response.status()}`);
    }
  } else if ("click" in step) {
    await page.locator(step.click).click({ timeout });
  } else if ("fill" in step) {
    // 7.2, Q17: never type into a password field; decided in an isolated world (review F1).
    await guardedFill(page, step.fill.locator, step.fill.value, timeout);
  } else if ("press" in step) {
    // Q17, review F1 and the 2026-12-08 gate review: with or without a locator, no key goes to a password field.
    const notReady = `the element was not ready within ${timeout} ms`;
    if (step.press.locator !== undefined) await guardedPress(page, step.press.locator, step.press.key, timeout, notReady);
    else await guardedFocusedPress(page, step.press.key, timeout, notReady);
  } else {
    await page.setViewportSize({ ...step.setViewport });
    progress.requestedViewport = { ...step.setViewport };
  }
}

/** Two addresses are the same when their parsed forms are identical, query and fragment included. */
function sameAddress(a: string, b: string): boolean {
  try {
    return new URL(a).href === new URL(b).href;
  } catch {
    return false;
  }
}

/** `expect` on the page now: the address matches, and at least one element of the locator is visible. */
async function expectHoldsNow(page: Page, expected: Expect, ms: number): Promise<boolean> {
  if (expected.url !== undefined && !sameAddress(page.url(), expected.url)) return false;
  if (expected.visible !== undefined) {
    const count = await withTimeout(page.locator(expected.visible).filter({ visible: true }).count(), ms, "expect timeout");
    if (count === 0) return false;
  }
  return true;
}

const EXPECT_SLOW = "the evaluation did not finish in time";

/** The fixed text for an error while evaluating an `expect`. */
function expectFailure(e: unknown): string {
  return e instanceof EngineTimeout ? EXPECT_SLOW : stepFailure(e, EXPECT_SLOW);
}

/** One evaluation, no waiting (7.3, before the steps). */
async function evaluateExpectOnce(page: Page, expected: Expect, ms: number): Promise<{ met: boolean; error?: string }> {
  try {
    return { met: await expectHoldsNow(page, expected, ms) };
  } catch (e) {
    return { met: false, error: expectFailure(e) };
  }
}

const EXPECT_POLL_MS = 100;
const EXPECT_EVAL_MIN_MS = 1_000;

/**
 * Wait up to `ms` for `expect` to hold. Transient errors (a navigation that
 * destroys the context) are retried; a locator that is not valid stops at
 * once. `reason` completes "the … expect" when it is not met.
 */
async function waitForExpect(page: Page, expected: Expect, ms: number): Promise<{ met: boolean; reason: string }> {
  const deadline = Date.now() + ms;
  let lastError: string | undefined;
  for (;;) {
    // Each evaluation gets at least EXPECT_EVAL_MIN_MS, so the last one is not cut short by the deadline.
    const budget = Math.max(EXPECT_EVAL_MIN_MS, deadline - Date.now());
    try {
      if (await expectHoldsNow(page, expected, budget)) return { met: true, reason: "" };
      lastError = undefined;
    } catch (e) {
      lastError = expectFailure(e);
      if (lastError === "the locator is not valid") break;
    }
    if (Date.now() >= deadline) break;
    await new Promise((resolve) => setTimeout(resolve, Math.min(EXPECT_POLL_MS, Math.max(0, deadline - Date.now()))));
  }
  return {
    met: false,
    reason: lastError === undefined ? `was not met within ${ms} ms` : `could not be evaluated: ${lastError}`,
  };
}

/** The viewport as the page reports it; the requested size when the page cannot be read. */
async function readViewport(page: Page, requested: Size, ms: number): Promise<Size> {
  try {
    const size = await withTimeout(
      page.evaluate(() => {
        const w = globalThis as unknown as { innerWidth: number; innerHeight: number };
        return { width: w.innerWidth, height: w.innerHeight };
      }),
      ms,
      "viewport read timeout",
    );
    if (Number.isInteger(size.width) && Number.isInteger(size.height) && size.width > 0 && size.height > 0) return size;
  } catch {
    // fall through
  }
  return page.viewportSize() ?? { ...requested };
}
