/**
 * Q70 (design 4.10), static check: nothing in `src/` can capture an image or
 * record a browser artifact. v1 takes no screenshot on any target. The test
 * parses every TypeScript file under `src/` (comments removed, strings kept so
 * CDP method names are seen) and fails on:
 * - a `.screenshot(` call (page, locator, element handle) or `["screenshot"]`;
 * - CDP `Page.captureScreenshot`, `Page.startScreencast`, `Tracing.*` starts;
 * - Playwright's `recordVideo`, `recordHar`, a `.video` accessor, `.tracing`.
 * There is no allow-list: the tool has no capture path. A future decision that
 * brings screenshots back must change this test with it.
 *
 * Scope (Q72 condition 5): this covers `src/` only, and the tool-controlled
 * locations. It does not prove that no image exists anywhere on the system.
 */
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const root = join(import.meta.dirname, "..", "..");

/** Source with comments blanked (lengths kept). String contents are kept. */
function stripComments(src: string): string {
  const out = src.split("");
  const blank = (a: number, b: number): void => {
    for (let k = a; k < b; k++) if (out[k] !== "\n") out[k] = " ";
  };
  let i = 0;
  while (i < src.length) {
    const c = src[i] ?? "";
    const n = src[i + 1] ?? "";
    if (c === "/" && n === "/") {
      const end = src.indexOf("\n", i);
      const e = end === -1 ? src.length : end;
      blank(i, e);
      i = e;
    } else if (c === "/" && n === "*") {
      const e = src.indexOf("*/", i + 2) + 2;
      blank(i, e);
      i = e;
    } else if (c === '"' || c === "'" || c === "`") {
      let j = i + 1;
      while (j < src.length && src[j] !== c) j += src[j] === "\\" ? 2 : 1;
      i = j + 1;
    } else i++;
  }
  return out.join("");
}

/** What may not appear, with a name for the report. */
export const FORBIDDEN: readonly { readonly name: string; readonly re: RegExp }[] = [
  { name: "a .screenshot( call", re: /\.\s*screenshot\s*\(/ },
  { name: 'a ["screenshot"] access', re: /\[\s*["'`]screenshot["'`]\s*\]/ },
  { name: "Page.captureScreenshot", re: /captureScreenshot/ },
  { name: "Page.startScreencast", re: /startScreencast|screencastFrame/ },
  { name: "a Tracing CDP or Playwright start", re: /\bTracing\s*\.\s*start|\.\s*tracing\b|\bstartTracing\b/ },
  { name: "recordVideo", re: /\brecordVideo\b/ },
  { name: "recordHar", re: /\brecordHar\b|\brouteFromHAR\b/ },
  { name: "a .video accessor", re: /\.\s*video\s*\(\s*\)/ },
  { name: "a tracesDir or videosDir option", re: /\b(tracesDir|videosDir)\b/ },
];

export function scan(file: string, src: string): string[] {
  const code = stripComments(src);
  const found: string[] = [];
  for (const { name, re } of FORBIDDEN) {
    const m = re.exec(code);
    if (m !== null) found.push(`${file}:${code.slice(0, m.index).split("\n").length}: ${name}`);
  }
  return found;
}

function tsFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    if (statSync(p).isDirectory()) return tsFiles(p);
    return p.endsWith(".ts") ? [p] : [];
  });
}

describe("Q70: no capture, video, trace or HAR API in src/ (design 4.10)", () => {
  const files = tsFiles(join(root, "src"));

  it("scans the engine, the checks and the schema", () => {
    expect(files.length).toBeGreaterThan(20);
    expect(files.some((f) => f.endsWith("src/engine/run.ts"))).toBe(true);
  });

  it("finds no screenshot, screencast, video, trace or HAR API", () => {
    const all = files.flatMap((f) => scan(f.slice(root.length + 1), readFileSync(f, "utf8")));
    expect(all).toEqual([]);
  });

  it("the scanner catches the forms it forbids (synthetic source)", () => {
    const bad = [
      "await page.screenshot({ path: 'a.png' });",
      "await locator.screenshot();",
      "await h /* x */ . screenshot ( );",
      "await cdp.send('Page.captureScreenshot', {});",
      'await cdp.send("Page.startScreencast", {});',
      "await context.tracing.start({ screenshots: true });",
      "browser.newContext({ recordVideo: { dir: 'v' } });",
      "browser.newContext({ recordHar: { path: 'h' } });",
      "const v = page.video();",
      "const o = { tracesDir: t };",
      "page['screenshot']",
    ];
    for (const line of bad) expect(scan("synthetic.ts", line), line).not.toEqual([]);
    const good = [
      "// page.screenshot() is not called in v1",
      "/* captureScreenshot */ const a = 1;",
      'const kinds = ["dom_node", "screenshot", "text"];',
      'const note = "No screenshots in v1 (Q70)";',
    ];
    for (const line of good) expect(scan("synthetic.ts", line), line).toEqual([]);
  });
});
