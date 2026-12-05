/**
 * Q83 (design 3.9), static check: no guard read evaluates in the page's main
 * world. The guard module is parsed (comments and literals masked, blocks
 * matched) and the test fails on:
 * - any `.evaluate(` or `.evaluateHandle(` (on an ElementHandle, a JSHandle or
 *   a Frame: every such call runs in the page world);
 * - any `DOM.resolveNode` without an `executionContextId`;
 * - any `Runtime.evaluate` without a `contextId`;
 * - any `Runtime.callFunctionOn` without an `executionContextId`, unless it
 *   calls on an `objectId` in a function whose nodes all come from the
 *   isolated world (`nodeObject`, or `DOM.resolveNode` with an
 *   `executionContextId`), with no other resolution in that function.
 * Each exception is in `ALLOW`, with its reason; an unused entry fails too.
 * At `6d5c2fb` (before Q83) this test fails: the guard evaluated on page-world
 * handles (`el.evaluate`, `ref.handle.evaluate`, `frame.evaluateHandle`) and
 * resolved backend node ids without an `executionContextId`.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

/** The guard module(s). Other engine files (target set-up in `target.ts`) make no guard read. */
const GUARD_FILES = ["src/engine/editable-context.ts"];

interface Allowed {
  readonly file: string;
  /** The call as written, from its receiver to the opening of its first argument. */
  readonly call: string;
  readonly reason: string;
}

/** Non-guard page-world calls, each with its reason. Keep it small. */
export const ALLOW: readonly Allowed[] = [
  {
    file: "src/engine/editable-context.ts",
    call: "handle.evaluate(nodePath",
    reason:
      "Node identity, not a guard read: maps a provider's Playwright handle to a path from its document, which the engine maps to a backend node id through its own CDP tree. It reads no context and no text; a page that redefines what it calls can only change which node is then read, and that node is judged and derived in the isolated world.",
  },
  {
    file: "src/engine/editable-context.ts",
    call: 's.send("Runtime.evaluate", { expression: "0"',
    reason: "DOM event log flush, not a guard read: a literal round trip on the log's session, so events sent before it are counted. It calls no page function and reads nothing.",
  },
];

/** Replaces comments, string, template and regex literal contents with spaces (lengths kept); returns the masked code and the string literals by offset. */
function mask(src: string): { code: string; strings: Map<number, string> } {
  const out = src.split("");
  const strings = new Map<number, string>();
  let i = 0;
  let last = ""; // last significant character, to tell a regex from a division
  const blank = (a: number, b: number): void => {
    for (let k = a; k < b; k++) if (out[k] !== "\n") out[k] = " ";
  };
  while (i < src.length) {
    const c = src[i] ?? "";
    const n = src[i + 1] ?? "";
    if (c === "/" && n === "/") {
      const end = src.indexOf("\n", i);
      const e = end === -1 ? src.length : end;
      blank(i, e);
      i = e;
      continue;
    }
    if (c === "/" && n === "*") {
      const e = src.indexOf("*/", i + 2) + 2;
      blank(i, e);
      i = e;
      continue;
    }
    if (c === '"' || c === "'") {
      let j = i + 1;
      while (j < src.length && src[j] !== c) j += src[j] === "\\" ? 2 : 1;
      strings.set(i, src.slice(i + 1, j));
      blank(i + 1, j);
      i = j + 1;
      last = c;
      continue;
    }
    if (c === "`") {
      // Template literal: masked whole, interpolations included (they hold page code or constants here).
      let j = i + 1;
      let depth = 0;
      while (j < src.length) {
        const d = src[j];
        if (d === "\\") {
          j += 2;
          continue;
        }
        if (depth === 0 && d === "`") break;
        if (d === "$" && src[j + 1] === "{") {
          depth++;
          j += 2;
          continue;
        }
        if (depth > 0 && d === "}") depth--;
        j++;
      }
      blank(i + 1, j);
      i = j + 1;
      last = "`";
      continue;
    }
    if (c === "/" && (last === "" || "(,=:[!&|?{};+-*%<>~^".includes(last) || /\breturn\s*$/.test(src.slice(Math.max(0, i - 8), i)))) {
      let j = i + 1;
      let cls = false;
      while (j < src.length && (cls || src[j] !== "/")) {
        if (src[j] === "\\") j++;
        else if (src[j] === "[") cls = true;
        else if (src[j] === "]") cls = false;
        j++;
      }
      blank(i + 1, j);
      i = j + 1;
      last = "/";
      continue;
    }
    if (!/\s/.test(c)) last = c;
    i++;
  }
  return { code: out.join(""), strings };
}

/** The offset just after the bracket matching the one at `open`. */
function matchClose(code: string, open: number): number {
  const pairs: Record<string, string> = { "(": ")", "{": "}", "[": "]" };
  const stack: string[] = [];
  for (let k = open; k < code.length; k++) {
    const ch = code[k] ?? "";
    if (pairs[ch] !== undefined) stack.push(pairs[ch]);
    else if (ch === ")" || ch === "}" || ch === "]") {
      if (stack.pop() !== ch) throw new Error(`unbalanced at ${k}`);
      if (stack.length === 0) return k + 1;
    }
  }
  throw new Error("unclosed");
}

/**
 * Bodies of top-level functions and class methods: [start, end) of each body
 * block. The body is the first `{` after the parameter list that does not open
 * a type literal (a type literal follows `:`, `<`, `|`, `&`, `,` or `(`).
 */
function functionBodies(code: string): [number, number][] {
  const out: [number, number][] = [];
  const re = /^(?:export\s+)?(?:async\s+)?function\s+\w+\s*(?:<[^(]*>)?\s*\(|^ {2}(?:private\s+|static\s+|readonly\s+)*(?:async\s+)?\w+\s*\(/gm;
  for (const m of code.matchAll(re)) {
    try {
      let k = matchClose(code, (m.index ?? 0) + m[0].length - 1);
      for (; k < code.length; k++) {
        if (code[k] !== "{") continue;
        const before = code.slice(0, k).trimEnd().at(-1) ?? "";
        if (!":<|&,(".includes(before)) break;
        k = matchClose(code, k) - 1;
      }
      if (k < code.length) out.push([k, matchClose(code, k)]);
    } catch {
      /* not a function */
    }
  }
  return out;
}

interface Finding {
  readonly file: string;
  readonly line: number;
  readonly what: string;
  readonly call: string;
}

/** Every page-world read in one file, before the allow-list. */
export function scan(file: string, src: string): Finding[] {
  const { code, strings } = mask(src);
  const lineOf = (at: number): number => src.slice(0, at).split("\n").length;
  const bodies = functionBodies(code);
  const bodyOf = (at: number): [number, number] => bodies.filter(([a, b]) => a <= at && at < b).sort((x, y) => x[1] - x[0] - (y[1] - y[0])).at(-1) ?? [0, code.length];
  const findings: Finding[] = [];

  // 1. .evaluate( / .evaluateHandle( on any receiver.
  for (const m of code.matchAll(/([\w$.?]+)\s*\.\s*(evaluate|evaluateHandle)\s*\(/g)) {
    const at = m.index ?? 0;
    const open = at + m[0].length;
    const firstArg = src.slice(open, open + 40).split(/[,)]/)[0] ?? "";
    findings.push({ file, line: lineOf(at), what: `page-world ${m[2]}`, call: `${m[1]}.${m[2]}(${firstArg}`.replace(/\s+/g, " ") });
  }

  // 2. CDP sends.
  const sends: { at: number; method: string; params: string; call: string }[] = [];
  for (const m of code.matchAll(/([\w$.?]+)\s*\.\s*send\s*\(\s*(["'])/g)) {
    const at = m.index ?? 0;
    const q = at + m[0].length - 1;
    const method = strings.get(q);
    if (method === undefined) continue;
    const open = q + method.length + 2;
    const close = matchClose(code, at + m[0].indexOf("("));
    const rest = code.slice(open, close - 1);
    const brace = rest.indexOf("{");
    const params = brace === -1 ? "" : code.slice(open + brace, matchClose(code, open + brace));
    const raw = src.slice(at, Math.min(close, at + 120)).replace(/\s+/g, " ");
    sends.push({ at, method, params, call: raw });
  }
  const hasKey = (params: string, key: string): boolean => new RegExp(`(^|[{,\\s])${key}\\s*[:,}]`).test(params);
  for (const s of sends) {
    const line = lineOf(s.at);
    const prefix = (n: number): string => s.call.slice(0, n);
    if (s.method === "DOM.resolveNode" && !hasKey(s.params, "executionContextId")) findings.push({ file, line, what: "DOM.resolveNode without executionContextId", call: prefix(60) });
    if (s.method === "Runtime.evaluate" && !hasKey(s.params, "contextId")) findings.push({ file, line, what: "Runtime.evaluate without contextId", call: s.call.slice(0, s.call.indexOf('"0"') === -1 ? 60 : s.call.indexOf('"0"') + 3) });
    if (s.method === "Runtime.callFunctionOn" && !hasKey(s.params, "executionContextId")) {
      const [a, b] = bodyOf(s.at);
      const inBody = sends.filter((o) => o.at >= a && o.at < b && o.method === "DOM.resolveNode");
      const isolatedSource = /\.nodeObject\s*\(/.test(code.slice(a, b)) || inBody.some((o) => hasKey(o.params, "executionContextId"));
      const pageSource = inBody.some((o) => !hasKey(o.params, "executionContextId"));
      if (!hasKey(s.params, "objectId") || !isolatedSource || pageSource) findings.push({ file, line, what: "Runtime.callFunctionOn on an object not resolved in the isolated world", call: prefix(60) });
    }
  }
  return findings;
}

const root = join(import.meta.dirname, "..", "..");

describe("Q83: guard reads never evaluate in the page's main world (design 3.9)", () => {
  const all = GUARD_FILES.flatMap((f) => scan(f, readFileSync(join(root, f), "utf8")));
  const allowed = (x: Finding): Allowed | undefined => ALLOW.find((a) => a.file === x.file && x.call.startsWith(a.call));

  it("every page-world read in the guard is on the allow-list", () => {
    expect(all.filter((x) => allowed(x) === undefined).map((x) => `${x.file}:${x.line}: ${x.what}: ${x.call}`)).toEqual([]);
  });

  it("every allow-list entry is used and gives a reason", () => {
    for (const a of ALLOW) {
      expect(a.reason.length, a.call).toBeGreaterThan(40);
      expect(
        all.some((x) => allowed(x) === a),
        `unused allow-list entry: ${a.call}`,
      ).toBe(true);
    }
  });

  it("the scanner catches the forms it forbids (synthetic source)", () => {
    const bad = [
      "async function a(el) { return el.evaluate(fn, req); }",
      "async function b(frame) { return frame.evaluateHandle(fn, x); }",
      'async function c(s) { const r = await s.send("DOM.resolveNode", { backendNodeId: 1, objectGroup: "g" }); return s.send("Runtime.callFunctionOn", { objectId: r.object.objectId, functionDeclaration: "f" }); }',
      'async function d(s) { return s.send("Runtime.evaluate", { expression: "document.title" }); }',
      "async function e(h) { return h /* x */ . evaluate ( () => 1 ); }",
    ].join("\n");
    expect(scan("synthetic.ts", bad).map((x) => x.what)).toEqual([
      "page-world evaluate",
      "page-world evaluateHandle",
      "page-world evaluate",
      "DOM.resolveNode without executionContextId",
      "Runtime.callFunctionOn on an object not resolved in the isolated world",
      "Runtime.evaluate without contextId",
    ]);
    const good = [
      'async function f(s, w) { const r = await s.send("DOM.resolveNode", { backendNodeId: 1, executionContextId: w }); return s.send("Runtime.callFunctionOn", { objectId: r.object.objectId, functionDeclaration: "f" }); }',
      'async function g(s, w) { return s.send("Runtime.callFunctionOn", { executionContextId: w, functionDeclaration: "f" }); }',
      'const h = "x.evaluate(y)"; // not code: el.evaluate(z)',
    ].join("\n");
    expect(scan("synthetic.ts", good)).toEqual([]);
  });
});
