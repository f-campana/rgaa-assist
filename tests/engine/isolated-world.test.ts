/**
 * Q83 (design 3.9 and 3.8): guard reads in an isolated world, rule 2 widened,
 * and the frame start tag. Every case is a full saved `runAudit` with
 * `allProviders()`, read back from `run.json`, on synthetic local fixtures.
 *
 * P6 and P7 are the Claude review's leaks (`docs/m3/q81-claude-review-summary.md`,
 * F1): a page script redefines a getter the guard used in the page's main
 * world, and editable or slotted link text was saved with 0 redactions. The
 * other probes patch `parentNode`, `getRootNode`, `Node.prototype.contains`
 * and `Array.prototype.indexOf`/`includes`. Run against `6d5c2fb` (before
 * Q83), these saved their marker: P6, P7, `parentNode`, `indexOf`, the rule-2
 * unassigned child (open and closed roots), and both frame start tag cases
 * (the iframe's `src` in the top html composite). `getRootNode`, `contains`
 * and `includes` were already withheld there (the old guard did not call
 * them). Controls: the same patches on plain content keep the link.
 */
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { allProviders } from "../../src/checks/index.ts";
import { PROTECTED_NOTE } from "../../src/engine/editable-context.ts";
import type { PrivacyProbe, ProbeEntry } from "../../src/engine/editable-context.ts";
import type { Frame } from "playwright";
import { runAudit } from "../../src/engine/index.ts";
import { serveFixture } from "../../src/engine/testing/index.ts";
import { RunFileSchema } from "../../src/schema/index.ts";
import type { Evidence, RunFile } from "../../src/schema/index.ts";

const MARKER = "qxisolatedmarker4127";
const MASK = "[redacted]";
const LINK = `<a href="/"><span aria-hidden="true">${MARKER}</span></a>`;
const page = (head: string, body: string): string => `<!doctype html><html lang="fr"><title>Fixture</title>${head}<body>${body}</body></html>`;

/* Page scripts that redefine what a main-world guard would call (run before any content). */
const PATCHES = {
  assignedSlot: `["Element", "Text"].forEach(function (k) { Object.defineProperty(window[k].prototype, "assignedSlot", { configurable: true, get: function () { return null; } }); });`,
  attributes: `(function () { var d = Object.getOwnPropertyDescriptor(Element.prototype, "attributes");
    Object.defineProperty(Element.prototype, "attributes", { configurable: true, get: function () { var a = d.get.call(this), out = []; for (var i = 0; i < a.length; i++) if (a[i].name !== "contenteditable") out.push(a[i]); return out; } }); })();`,
  parentNode: `(function () { var d = Object.getOwnPropertyDescriptor(Node.prototype, "parentNode");
    Object.defineProperty(Node.prototype, "parentNode", { configurable: true, get: function () { var p = d.get.call(this); while (p && p.nodeType === 1 && p.hasAttribute("contenteditable")) p = d.get.call(p); return p; } }); })();`,
  getRootNode: `Node.prototype.getRootNode = function () { return document; };`,
  contains: `Node.prototype.contains = function () { return false; };`,
  indexOf: `(function () { var real = Array.prototype.indexOf;
    Array.prototype.indexOf = function (x) { if (x === "textbox" || x === "searchbox" || x === "combobox") return -1; return real.apply(this, arguments); }; })();`,
  includes: `(function () { var real = Array.prototype.includes;
    Array.prototype.includes = function (x) { if (x === "textbox" || x === "searchbox" || x === "combobox") return false; return real.apply(this, arguments); }; })();`,
} as const;
type Patch = keyof typeof PATCHES;
const patched = (p: Patch, body: string): string => page(`<script>${PATCHES[p]}</script>`, body);

/** A host whose shadow root holds `inner`; `light` is in light DOM. */
const host = (light: string, inner: string, init: string): string =>
  `<div id="host">${light}</div><script>document.getElementById("host").attachShadow(${init}).innerHTML = ${JSON.stringify(inner)};</script>`;

async function savedRun(files: Record<string, string>, privacyProbe?: PrivacyProbe): Promise<{ saved: string; run: RunFile }> {
  const server = await serveFixture(files);
  const dir = mkdtempSync(join(tmpdir(), "rgaa-q83-"));
  try {
    const samplePath = join(dir, "sample.json");
    writeFileSync(
      samplePath,
      JSON.stringify({
        project: { name: "Synthetic fixture", ruleset: "rgaa-4.1.2", regime: "to_confirm", reportLanguage: "en" },
        pages: [{ id: "home", url: server.url("index.html"), kinds: ["home"] }],
      }),
    );
    const r = await runAudit({ samplePath, outDir: join(dir, "out"), providers: allProviders(), ...(privacyProbe === undefined ? {} : { privacyProbe }) });
    expect(r.exitCode).toBe(0);
    const saved = readFileSync(r.runFilePath ?? "", "utf8");
    const run = JSON.parse(saved) as RunFile;
    const parsed = RunFileSchema.safeParse(run);
    expect(parsed.success ? [] : parsed.error.issues).toEqual([]);
    return { saved, run };
  } finally {
    await server.close();
    rmSync(dir, { recursive: true, force: true });
  }
}

const evidenceOf = (run: RunFile, checkId: string): Evidence[] => run.observations.find((o) => o.id === `home/initial:${checkId}`)?.evidence ?? [];
const nodeItems = (run: RunFile, checkId: string): Evidence[] => evidenceOf(run, checkId).filter((e) => e.kind === "dom_node");

const UNESTABLISHED = "Element whose context could not be established (";

/**
 * The link is withheld wherever it is reported (custom 6.2's item, and axe
 * link-name's): snippet and locator exactly `[redacted]`, at least 1 per
 * withheld piece, and a fixed engine note. `exact` also pins custom 6.2's
 * item to the protected-context result of the Q80 and Q81 rows. Where a
 * patch breaks the page-world handle mapping (`parentNode`), or axe's
 * selector cannot name an unslotted node, the item is withheld as
 * unestablished instead: still withheld whole.
 */
function expectLinkWithheld(saved: string, run: RunFile, exact: boolean): void {
  expect(saved).not.toContain(MARKER);
  const custom = nodeItems(run, "custom/6-2-link-content-name");
  if (exact) {
    expect(custom.map((e) => [e.snippet, e.locator, e.redactions, e.note])).toEqual([[MASK, MASK, 5, `${PROTECTED_NOTE} Redactions include 3 withheld fingerprint part(s).`]]);
  }
  const reported = [...custom, ...nodeItems(run, "axe/link-name")];
  expect(custom).toHaveLength(1);
  for (const e of reported) {
    expect([e.snippet, e.locator]).toEqual([MASK, MASK]);
    expect(e.redactions ?? 0).toBeGreaterThanOrEqual(2);
    expect(e.note?.startsWith(PROTECTED_NOTE) === true || e.note?.startsWith(UNESTABLISHED) === true, e.note).toBe(true);
  }
}

/** The link is kept, plain, with 0 redactions. */
function expectLinkKept(saved: string, run: RunFile): void {
  expect(saved).toContain(MARKER);
  expect(nodeItems(run, "custom/6-2-link-content-name").map((e) => [e.snippet, e.redactions])).toEqual([[LINK, 0]]);
}

describe("Q83 design 3.9: a page that redefines what the guard calls cannot decide the verdict", () => {
  /* [label, patch, body, exact]: exact pins custom 6.2's item to the protected-context result. */
  const leaks: [string, Patch, string, boolean][] = [
    ["P6: assignedSlot returns null; a light-DOM link slotted into an editable slot of an open root", "assignedSlot", host(LINK, '<div contenteditable="true"><slot></slot></div>', `{ mode: "open" }`), true],
    ["P7: attributes drops contenteditable; a link in a contenteditable div", "attributes", `<div contenteditable="true">${LINK}</div>`, true],
    ["parentNode skips editable ancestors; a link in a contenteditable div", "parentNode", `<div contenteditable="true"><p>${LINK}</p></div>`, false],
    ["getRootNode returns the document; a link in an editable div of an open root", "getRootNode", host("", `<div contenteditable="true">${LINK}</div>`, `{ mode: "open" }`), false],
    ["Node.prototype.contains returns false; a link in a contenteditable div", "contains", `<div contenteditable="true">${LINK}</div>`, true],
    ["Array.prototype.indexOf hides the textbox role; a link in a role=textbox box", "indexOf", `<div role="textbox">${LINK}</div>`, true],
    ["Array.prototype.includes hides the textbox role; a link in a role=textbox box", "includes", `<div role="textbox">${LINK}</div>`, true],
  ];
  for (const [label, patch, body, exact] of leaks) {
    it(`${label}: withheld, counted`, async () => {
      const { saved, run } = await savedRun({ "index.html": patched(patch, body) });
      expectLinkWithheld(saved, run, exact);
    }, 120_000);
  }

  const controls: [string, Patch, string][] = [
    ["assignedSlot patch, a link slotted into a plain slot of an open root", "assignedSlot", host(LINK, "<div><slot></slot></div>", `{ mode: "open" }`)],
    ["attributes patch, a link in a plain div", "attributes", `<div>${LINK}</div>`],
    ["parentNode patch, a link in a plain div", "parentNode", `<div><p>${LINK}</p></div>`],
    ["getRootNode patch, a link in a plain div of an open root", "getRootNode", host("", `<div>${LINK}</div>`, `{ mode: "open" }`)],
    ["contains patch, a link in a plain div", "contains", `<div>${LINK}</div>`],
    ["indexOf patch, a link in a plain div", "indexOf", `<div>${LINK}</div>`],
    ["includes patch, a link in a plain div", "includes", `<div>${LINK}</div>`],
  ];
  for (const [label, patch, body] of controls) {
    it(`control: ${label}: kept`, async () => {
      const { saved, run } = await savedRun({ "index.html": patched(patch, body) });
      expectLinkKept(saved, run);
    }, 120_000);
  }
});

describe("Q83 design 3.8 rule 2 widened: every light-DOM child of a manual-root host is protected, whatever its assignment", () => {
  for (const mode of ["closed", "open"] as const) {
    it(`an unassigned light-DOM link of a ${mode} manual root's host: withheld, counted`, async () => {
      const { saved, run } = await savedRun({ "index.html": page("", host(LINK, '<div><slot id="a"></slot></div>', `{ mode: "${mode}", slotAssignment: "manual" }`)) });
      expectLinkWithheld(saved, run, false);
    }, 120_000);
  }

  it("control: an unassigned light-DOM link of a named-slot root's host is kept", async () => {
    const { saved, run } = await savedRun({ "index.html": page("", host(LINK, '<div><slot name="x"></slot></div>', `{ mode: "closed" }`)) });
    expectLinkKept(saved, run);
  }, 120_000);
});

describe("Q83 design 3.8, frame start tag: a composite holding a rule-1 frame element is withheld whole, counted 1", () => {
  const SRC = "/qxframesrcmarker8841.html";
  const files = (index: string): Record<string, string> => ({ "index.html": index, [SRC.slice(1)]: page("", "<p>frame</p>") });
  /** The top document's html composite (axe css-orientation-lock's item, which is always reported). */
  const htmlItem = (run: RunFile): Evidence[] => nodeItems(run, "axe/css-orientation-lock").filter((e) => e.locator === "html:nth-of-type(1)");

  for (const [label, light, inner] of [
    ["an iframe child of an open shadow host (unslotted)", `<iframe title="f" src="${SRC}"></iframe>`, "<p>no slot</p>"],
    ["an iframe in a light-DOM wrapper slotted into a closed root", `<div><iframe title="f" src="${SRC}"></iframe></div>`, "<slot></slot>"],
  ] as const) {
    it(`${label}: the html composite is [redacted], counted 1, its locator kept`, async () => {
      const { saved, run } = await savedRun(files(page("", host(light, inner, `{ mode: "${label.includes("closed") ? "closed" : "open"}" }`))));
      expect(saved).not.toContain("qxframesrcmarker8841");
      expect(htmlItem(run).map((e) => [e.snippet, e.redactions])).toEqual([[MASK, 1]]);
    }, 120_000);
  }

  it("control: the same iframe with no shadow host keeps the html composite, its src sanitised", async () => {
    const { saved, run } = await savedRun(files(page("", `<div id="host"><iframe title="f" src="${SRC}"></iframe></div>`)));
    expect(saved).toContain("qxframesrcmarker8841");
    const items = htmlItem(run);
    expect(items).toHaveLength(1);
    expect(items[0]?.snippet).toContain(`<iframe title="f" src="${SRC}"></iframe>`);
  }, 120_000);
});

describe("Q83: a composite that emits a frame owner compares its own document before and after its read", () => {
  const SRC = "/qxattachsrcmarker3306.html";
  const files = {
    "index.html": page("", `<div id="w"><iframe title="f" src="${SRC}"></iframe></div><script>window.__attach = function () { document.getElementById("w").attachShadow({ mode: "closed" }); };</script>`),
    [SRC.slice(1)]: page("", "<p>frame</p>"),
  };

  /**
   * Counts top-document in-page reads (`betweenReads` comes after a piece's
   * read, before its `record`), records each piece with the read it followed,
   * and at read `at` attaches a closed root above the iframe.
   */
  function prober(at: number): PrivacyProbe & { pieces: { read: number; entry: ProbeEntry }[]; attached: () => boolean } {
    let reads = 0;
    let pending: number | null = null;
    let attached = false;
    const pieces: { read: number; entry: ProbeEntry }[] = [];
    return {
      record: (entry) => {
        if (pending !== null) pieces.push({ read: pending, entry });
        pending = null;
      },
      betweenReads: async (frame: Frame) => {
        if (frame.parentFrame() !== null) return;
        reads++;
        pending = reads;
        if (reads === at) {
          attached = true;
          await frame.evaluate("window.__attach()");
        }
      },
      pieces,
      attached: () => attached,
    };
  }

  it("a closed root attached above the iframe during the parent composite's read: the composite is withheld (unstable-chain)", async () => {
    // Dry run on the same static fixture: the first top-document outer composite (an html item, holding the iframe) and its read.
    const dry = prober(0);
    const control = await savedRun(files, dry);
    expect(control.saved).toContain("qxattachsrcmarker3306");
    const first = dry.pieces.find((p) => p.entry.pieceKind === "snippet:outer");
    expect(first?.entry.verdict).toBe("plain");

    const probe = prober(first?.read ?? -1);
    const { saved } = await savedRun(files, probe);
    expect(probe.attached()).toBe(true);
    const hit = probe.pieces.find((p) => p.read === first?.read);
    expect(hit?.entry).toMatchObject({ pieceKind: "snippet:outer", verdict: "withheld", reason: "unstable-chain", count: 1 });
    expect(saved).not.toContain("qxattachsrcmarker3306");
  }, 180_000);
});
