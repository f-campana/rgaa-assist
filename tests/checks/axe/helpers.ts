/**
 * Helpers for the axe adapter tests. Offline: pages come from `page.setContent`
 * or from `context.route` on made-up hosts (`*.test`). No real site is loaded.
 */
import type { BrowserContext, Frame, Page } from "playwright";
import { ObservationSchema } from "../../../src/schema/index.ts";
import type { CheckId, Observation } from "../../../src/schema/index.ts";
import { axeChecks, axeProvider } from "../../../src/checks/axe/index.ts";
import type { CheckContext, CheckRunResult, FrameInfo } from "../../../src/checks/types.ts";
import { runProvider } from "../../../src/engine/run-checks.ts";
import type { RunProvidersInput } from "../../../src/engine/run-checks.ts";
import { createSanitiser } from "../../../src/engine/sanitise.ts";
import type { ExaminableTarget } from "../../../src/engine/target.ts";

export type Site = Record<string, { body: string; headers?: Record<string, string>; status?: number }>;

/** Answers every request from `site` (keyed by full URL); anything else is a 404. Never reaches a network. */
export async function serve(context: BrowserContext, site: Site): Promise<void> {
  await context.route("**/*", async (route) => {
    const hit = site[route.request().url()];
    if (!hit) {
      await route.fulfill({ status: 404, contentType: "text/html", body: "<!doctype html><title>not found</title>" });
      return;
    }
    await route.fulfill({
      status: hit.status ?? 200,
      contentType: "text/html; charset=utf-8",
      headers: hit.headers ?? {},
      body: hit.body,
    });
  });
}

export function html(body: string, head = ""): string {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Page</title>${head}</head><body>${body}</body></html>`;
}

const originOf = (url: string): string => {
  try {
    return new URL(url).origin;
  } catch {
    return url;
  }
};

/** What the engine gives a provider, minus the engine: every frame of the page, main first, depth first. */
export function frameInfos(page: Page): FrameInfo[] {
  const infos = new Map<Frame, FrameInfo>();
  const walk = (frame: Frame, parent: FrameInfo | null): void => {
    const info: FrameInfo = {
      frame,
      parent,
      crossOrigin: parent !== null && originOf(frame.url()) !== originOf(page.mainFrame().url()),
      readable: true,
    };
    infos.set(frame, info);
    for (const child of frame.childFrames()) walk(child, info);
  };
  walk(page.mainFrame(), null);
  return [...infos.values()];
}

export function contextFor(page: Page, options: Record<string, unknown> = {}, signal: AbortSignal = new AbortController().signal): CheckContext {
  return {
    targetId: "home/initial",
    page,
    frames: frameInfos(page),
    cdpFor: () => Promise.reject(new Error("the axe adapter does not use CDP")),
    options: new Map(axeChecks.map((c) => [c.id, { ...c.defaultOptions, ...options }])),
    signal,
  };
}

/** An examinable target over `page`, as the engine would give it (frames as `frameInfos` finds them). */
export function targetFor(page: Page): ExaminableTarget {
  return { targetId: "home/initial", context: page.context(), page, frames: frameInfos(page), cdpFor: (f) => page.context().newCDPSession(f) };
}

/** Run the axe provider through the engine (guard, sanitiser, schema): the observations as they would be written, by check id. */
export async function observeAxe(page: Page, options: Record<string, unknown> = {}, input: Partial<RunProvidersInput> = {}): Promise<Map<string, Observation>> {
  const runOptions = Object.fromEntries(axeChecks.map((c) => [c.id, options]));
  const obs = await runProvider(targetFor(page), axeProvider, { timeoutMs: 60_000, sanitiser: createSanitiser(), runOptions, ...input });
  for (const o of obs) ObservationSchema.parse(o);
  return new Map(obs.map((o) => [o.checkId, o]));
}

/** One rule's observation. */
export function obsOf(observations: ReadonlyMap<string, Observation>, rule: string): Observation {
  const o = observations.get(`axe/${rule}`);
  if (!o) throw new Error(`no observation for axe/${rule}`);
  return o;
}

export function get(results: ReadonlyMap<CheckId, CheckRunResult>, rule: string): CheckRunResult {
  const r = results.get(`axe/${rule}`);
  if (!r) throw new Error(`no result for axe/${rule}`);
  return r;
}
