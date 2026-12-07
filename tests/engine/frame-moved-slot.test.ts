/**
 * Q81 (design 3.8): shadow-root frames, manual slots and chain stability.
 * Every case is a full saved `runAudit` with `allProviders()`, read back from
 * `run.json`; moves and mutations are made by the test-only
 * `privacyProbe.betweenReads` hook, between a piece's in-page read and its
 * second frame-identity read.
 *
 * The reproduced leak (Codex's recheck at `d8d800d`): an iframe in a plain
 * slot of a closed root is moved, during evidence processing, into a slot
 * inside a `contenteditable` box of that root. Three routes:
 * (a) `slot.assign()` in a `slotAssignment: "manual"` root,
 * (b) the iframe's `slot` attribute changed between named slots,
 * (c) a node move (`moveBefore`, which keeps the frame loaded).
 * Before the fix, child-frame pieces read after the move were kept on route
 * (a) only: `slot.assign()` logs no CDP event, so the cached closed-slot read
 * was reused. Routes (b) and (c) log events and were withheld after the move.
 */
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Frame } from "playwright";
import { describe, expect, it } from "vitest";
import { allProviders } from "../../src/checks/index.ts";
import { PROTECTED_NOTE, unestablishedNote } from "../../src/engine/editable-context.ts";
import type { PrivacyProbe } from "../../src/engine/editable-context.ts";
import { runAudit } from "../../src/engine/index.ts";
import { serveFixture } from "../../src/engine/testing/index.ts";
import { RunFileSchema } from "../../src/schema/index.ts";
import type { Evidence, RunFile } from "../../src/schema/index.ts";

const MARKER = "qxmovedmarker5519";
const OUTER = "qxoutermarker2287";
const MASK = "[redacted]";
const CROSS = "__CROSS_ORIGIN__";
const link = (marker: string): string => `<a href="/"><span aria-hidden="true">${marker}</span></a>`;
const LINK = link(MARKER);
const page = (body: string): string => `<!doctype html><html lang="fr"><title>Fixture</title><body>${body}</body></html>`;
const frameDoc = `<!doctype html><html lang="fr"><title>Frame</title><body>${LINK}</body></html>`;
const IFRAME = `<iframe title="f" src="/f.html"></iframe>`;
/** A host with a shadow root (built by script, so closed roots work), light content `light`, shadow content `inner`. */
const host = (light: string, inner: string, init: string): string =>
  `<div id="host">${light}</div><script>(function () { var host = document.getElementById("host"); var root = host.attachShadow(${init}); root.innerHTML = ${JSON.stringify(inner)}; window.__root = root; })();</script>`;
const PLAIN_AND_EDITABLE_NAMED = '<div><slot name="a"></slot></div><div contenteditable><slot name="b"></slot></div>';

/* The three move routes. `window.__move()` moves the frame into the editable slot. */
const manualRoute = page(
  `<div id="host">${IFRAME}</div><script>
  (function () {
    var host = document.getElementById("host");
    var root = host.attachShadow({ mode: "closed", slotAssignment: "manual" });
    root.innerHTML = '<div><slot id="a"></slot></div><div contenteditable><slot id="b"></slot></div>';
    var f = host.querySelector("iframe");
    root.getElementById("a").assign(f);
    window.__move = function () { root.getElementById("b").assign(f); };
  })();
  </script>`,
);
const attributeRoute = page(
  `<div id="host"><iframe title="f" src="/f.html" slot="a"></iframe></div><script>
  (function () {
    var host = document.getElementById("host");
    var root = host.attachShadow({ mode: "closed" });
    root.innerHTML = '${PLAIN_AND_EDITABLE_NAMED}';
    window.__move = function () { host.querySelector("iframe").setAttribute("slot", "b"); };
  })();
  </script>`,
);
const moveRoute = page(
  `<div id="host"><div slot="a">${IFRAME}</div><div slot="b" id="wb"></div></div><script>
  (function () {
    var host = document.getElementById("host");
    var root = host.attachShadow({ mode: "closed" });
    root.innerHTML = '${PLAIN_AND_EDITABLE_NAMED}';
    window.__move = function () { document.getElementById("wb").moveBefore(host.querySelector("iframe"), null); };
  })();
  </script>`,
);

async function savedRun(files: Record<string, string>, privacyProbe?: PrivacyProbe): Promise<{ saved: string; run: RunFile }> {
  const server = await serveFixture(files);
  const dir = mkdtempSync(join(tmpdir(), "rgaa-q81-"));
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
const linkItems = (run: RunFile): Evidence[] => evidenceOf(run, "custom/6-2-link-content-name").filter((e) => e.kind === "dom_node");
const docNotes = (run: RunFile): Evidence[] => evidenceOf(run, "custom/6-2-link-content-name").filter((e) => e.kind === "text" && (e.note ?? "").startsWith("Document examined: "));

/** The faulty link's item from custom 6.2: withheld whole, as in the Q80 rows. */
const withheldLink = (note: string): [string, number, string][] => [[MASK, 5, `${note} Redactions include 3 withheld fingerprint part(s).`]];

/**
 * One withheld link item: snippet and locator exactly `[redacted]`, the fixed
 * note, 1 per withheld piece (fingerprint parts are counted on `evidence[0]`,
 * which is another item when the observation has several).
 */
function expectWithheldItem(items: Evidence[], note: string): void {
  expect(items.map((e) => [e.snippet, e.locator, e.note?.startsWith(note)])).toEqual([[MASK, MASK, true]]);
  expect(items[0]?.redactions).toBeGreaterThanOrEqual(2);
}

/**
 * Moves the frame once, at the `at`-th in-page read (any frame), and records
 * each later child-frame piece that was kept (`frameUrl` pieces, which have
 * no in-page read, are left out).
 */
function mover(at: number): PrivacyProbe & { moved: () => boolean; childKeptAfter: () => string[] } {
  let n = 0;
  let state: "before" | "in-flight" | "after" = "before";
  let lastFrame = "";
  const kept: string[] = [];
  return {
    record: (e) => {
      if (state === "after" && lastFrame === "child" && e.verdict === "plain" && e.pieceKind !== "frameUrl") kept.push(e.pieceKind);
      if (state === "in-flight") state = "after";
      lastFrame = "";
    },
    betweenReads: async (frame: Frame) => {
      lastFrame = frame.parentFrame() === null ? "main" : "child";
      if (state !== "before") return;
      if (++n < at) return;
      state = "in-flight";
      await frame.page().mainFrame().evaluate("window.__move()");
    },
    moved: () => state !== "before",
    childKeptAfter: () => kept,
  };
}

/** The move comes at this in-page read: before the fix, child-frame pieces were read both before and after it. */
const MOVE_AT = 12;

describe("Q81 routes: a frame moved into an editable slot of a closed root during evidence processing", () => {
  for (const [label, index] of [
    ["(a) slot.assign() in a manual root", manualRoute],
    ["(b) slot attribute change between named slots", attributeRoute],
    ["(c) node move", moveRoute],
  ] as const) {
    it(`${label}: nothing from the frame is kept, before or after the move`, async () => {
      const probe = mover(MOVE_AT);
      const { saved, run } = await savedRun({ "index.html": index, "f.html": frameDoc }, probe);
      expect(probe.moved()).toBe(true);
      expect(probe.childKeptAfter()).toEqual([]);
      expect(linkItems(run).map((e) => [e.snippet, e.redactions, e.note])).toEqual(withheldLink(PROTECTED_NOTE));
      expect(saved).not.toContain(MARKER);
    }, 120_000);
  }
});

describe("Q81 rule 1: a frame whose host is under a shadow host is withheld whole", () => {
  const withheldCases: [string, string][] = [
    ["iframe whose tree root is an open shadow root", page(host("", IFRAME, `{ mode: "open" }`))],
    ["iframe whose tree root is a closed shadow root", page(host("", IFRAME, `{ mode: "closed" }`))],
    ["iframe child of a shadow host, unslotted", page(host(IFRAME, "<div>no slot</div>", `{ mode: "closed" }`))],
    ["iframe inside a light-DOM wrapper slotted into a named, non-editable slot", page(host(`<div slot="a"><p>${IFRAME}</p></div>`, PLAIN_AND_EDITABLE_NAMED, `{ mode: "open" }`))],
  ];
  for (const [label, index] of withheldCases) {
    it(`${label}: every piece from the frame is [redacted], counted`, async () => {
      const { saved, run } = await savedRun({ "index.html": index, "f.html": frameDoc });
      expect(saved).not.toContain(MARKER);
      expectWithheldItem(linkItems(run), PROTECTED_NOTE);
      const notes = docNotes(run);
      expect(notes.filter((e) => e.note === `Document examined: ${MASK}.`).map((e) => e.redactions)).toEqual([1]);
    }, 120_000);
  }

  it("depth 2: a plain outer frame whose inner frame is under a shadow host keeps the outer content only", async () => {
    const outer = page(`${link(OUTER)}${host(`<iframe title="i" src="${CROSS}/f.html"></iframe>`, "<slot></slot>", `{ mode: "closed" }`)}`);
    const { saved, run } = await savedRun({ "index.html": page(`<iframe title="o" src="/o.html"></iframe>`), "o.html": outer, "f.html": frameDoc });
    expect(saved).not.toContain(MARKER);
    expect(saved).toContain(OUTER);
    const items = linkItems(run);
    expect(items.filter((e) => e.snippet === link(OUTER)).map((e) => e.redactions)).toEqual([0]);
    expectWithheldItem(items.filter((e) => e.snippet === MASK), PROTECTED_NOTE);
  }, 120_000);

  it("depth 2: an outer frame under a shadow host withholds its plain inner frame too", async () => {
    const outer = page(`${link(OUTER)}<iframe title="i" src="${CROSS}/f.html"></iframe>`);
    const { saved, run } = await savedRun({ "index.html": page(host(`<iframe title="o" src="/o.html"></iframe>`, "<slot></slot>", `{ mode: "open" }`)), "o.html": outer, "f.html": frameDoc });
    expect(saved).not.toContain(MARKER);
    expect(saved).not.toContain(OUTER);
    expect(linkItems(run).every((e) => e.snippet === MASK)).toBe(true);
    expect(docNotes(run).filter((e) => e.note === `Document examined: ${MASK}.`)).toHaveLength(2);
  }, 120_000);

  const keptCases: [string, Record<string, string>][] = [
    ["control: a frame with no shadow host above it", { "index.html": page(`<div><p>${IFRAME}</p></div>`), "f.html": frameDoc }],
    ["control: a frame beside (not under) a shadow host", { "index.html": page(`${IFRAME}${host("<span>x</span>", "<slot></slot>", `{ mode: "closed" }`)}`), "f.html": frameDoc }],
    [
      "control: depth 2 with no shadow host in the chain",
      { "index.html": page(`<iframe title="o" src="/o.html"></iframe>`), "o.html": page(`<iframe title="i" src="${CROSS}/f.html"></iframe>`), "f.html": frameDoc },
    ],
  ];
  for (const [label, files] of keptCases) {
    it(`${label}: the frame's plain text is kept`, async () => {
      const { saved, run } = await savedRun(files);
      expect(saved).toContain(MARKER);
      const items = linkItems(run);
      expect(items.map((e) => [e.snippet, e.redactions])).toEqual([[LINK, 0]]);
      expect(items[0]?.locator).toMatch(/ >>> html:nth-of-type\(1\) > body:nth-of-type\(1\) > a:nth-of-type\(1\)$/);
      expect(docNotes(run).every((e) => e.redactions === 0 && !(e.note ?? "").includes(MASK))).toBe(true);
    }, 120_000);
  }
});

describe("Q81 rule 2: a manual-slot root withholds what is assigned to it and what is inside it", () => {
  const assigned = (init: string, tamper: boolean): string =>
    page(
      `<div id="host">${LINK}</div><script>(function () {
        ${tamper ? `Object.defineProperty(ShadowRoot.prototype, "slotAssignment", { get: function () { return "named"; } });` : ""}
        var host = document.getElementById("host"); var root = host.attachShadow(${init});
        root.innerHTML = '<div><slot id="a"></slot></div>'; root.getElementById("a").assign(host.querySelector("a"));
      })();</script>`,
    );
  for (const [label, index] of [
    ["a link assigned to a plain slot of a closed manual root", assigned(`{ mode: "closed", slotAssignment: "manual" }`, false)],
    ["a link assigned to a plain slot of an open manual root", assigned(`{ mode: "open", slotAssignment: "manual" }`, false)],
    ["the same, with the page redefining ShadowRoot.prototype.slotAssignment", assigned(`{ mode: "closed", slotAssignment: "manual" }`, true)],
  ] as const) {
    it(`${label}: withheld, counted`, async () => {
      const { saved, run } = await savedRun({ "index.html": index });
      expect(saved).not.toContain(MARKER);
      expect(linkItems(run).map((e) => [e.snippet, e.redactions, e.note])).toEqual(withheldLink(PROTECTED_NOTE));
    }, 120_000);
  }

  it("a link inside an open manual root: withheld wherever it is reported", async () => {
    const { saved, run } = await savedRun({ "index.html": page(host("", `<div>${LINK}</div>`, `{ mode: "open", slotAssignment: "manual" }`)) });
    expect(saved).not.toContain(MARKER);
    const reported = [...evidenceOf(run, "axe/link-name"), ...linkItems(run)].filter((e) => e.kind === "dom_node");
    expect(reported.length).toBeGreaterThan(0);
    expect(reported.every((e) => e.snippet === MASK && e.note?.startsWith(PROTECTED_NOTE))).toBe(true);
  }, 120_000);

  it("control: a named-slot root without editable context keeps a slotted link", async () => {
    const { saved, run } = await savedRun({ "index.html": page(host(`<div slot="a">${LINK}</div>`, PLAIN_AND_EDITABLE_NAMED, `{ mode: "closed" }`)) });
    expect(saved).toContain(MARKER);
    expect(linkItems(run).map((e) => [e.snippet, e.redactions])).toEqual([[LINK, 0]]);
  }, 120_000);

  it("control: a link inside an open named-slot root is kept", async () => {
    const { saved } = await savedRun({ "index.html": page(host("", `<div>${LINK}</div>`, `{ mode: "open" }`)) });
    expect(saved).toContain(MARKER);
  }, 120_000);
});

describe("Q81 rule 3: a chain that changes during a piece's read withholds the piece as unstable-chain", () => {
  /** A plain link, and elsewhere a manual root whose `__toggle()` reassigns a span (no CDP event). */
  const index = page(
    `${LINK}<div id="host"><span>s</span></div><script>(function () {
      var host = document.getElementById("host"); var root = host.attachShadow({ mode: "closed", slotAssignment: "manual" });
      root.innerHTML = '<slot id="a"></slot><slot id="b"></slot>'; var s = host.querySelector("span"); var at = "a";
      root.getElementById(at).assign(s);
      window.__toggle = function () { at = at === "a" ? "b" : "a"; root.getElementById(at).assign(s); };
    })();</script>`,
  );
  const everyMainRead = (script: string): PrivacyProbe => ({
    record: () => undefined,
    betweenReads: async (frame: Frame) => {
      if (frame.parentFrame() === null) await frame.evaluate(script);
    },
  });

  it("control: without changes the link is kept", async () => {
    const { saved, run } = await savedRun({ "index.html": index });
    expect(saved).toContain(MARKER);
    expect(linkItems(run).map((e) => [e.snippet, e.redactions])).toEqual([[LINK, 0]]);
  }, 120_000);

  // Q83 (design 3.8 rule 2 widened): rule 2's verdict no longer depends on the
  // snapshot's assignment list (every light-DOM child of a manual-root host is
  // protected, whatever its assignment), so a reassignment elsewhere no longer
  // changes the compared reading. The plain link outside the host is kept; the
  // span inside the host stays protected.
  it("a slot.assign() in a manual root during each read (no logged event): a plain link outside the host is kept", async () => {
    const { saved, run } = await savedRun({ "index.html": index }, everyMainRead("window.__toggle()"));
    expect(saved).toContain(MARKER);
    expect(linkItems(run).map((e) => [e.snippet, e.redactions])).toEqual([[LINK, 0]]);
  }, 120_000);

  it("a slot.assign() in a manual root during each read: a link in the host's light DOM is withheld whatever its assignment", async () => {
    const inHost = page(
      `<div id="host">${LINK}</div><script>(function () {
        var host = document.getElementById("host"); var root = host.attachShadow({ mode: "closed", slotAssignment: "manual" });
        root.innerHTML = '<div contenteditable><slot id="a"></slot></div><slot id="b"></slot>'; var s = host.querySelector("a"); var at = "b";
        root.getElementById(at).assign(s);
        window.__toggle = function () { at = at === "a" ? "b" : "a"; root.getElementById(at).assign(s); };
      })();</script>`,
    );
    const { saved, run } = await savedRun({ "index.html": inHost }, everyMainRead("window.__toggle()"));
    expect(saved).not.toContain(MARKER);
    expect(linkItems(run).map((e) => [e.snippet, e.redactions, e.note])).toEqual(withheldLink(PROTECTED_NOTE));
  }, 120_000);

  it("a closed root in the top document whose slot assignment changes by attribute during each read: the slotted link is withheld", async () => {
    const closedNamed = page(
      `<div id="host"><div slot="a">${LINK}</div></div><script>(function () {
        var host = document.getElementById("host"); var root = host.attachShadow({ mode: "closed" });
        root.innerHTML = '${PLAIN_AND_EDITABLE_NAMED}';
        window.__flip = function () { var w = host.firstElementChild; w.setAttribute("slot", w.getAttribute("slot") === "a" ? "b" : "a"); };
      })();</script>`,
    );
    const { saved, run } = await savedRun({ "index.html": closedNamed }, everyMainRead("window.__flip()"));
    expect(saved).not.toContain(MARKER);
    const items = linkItems(run);
    expect(items.map((e) => [e.snippet, e.locator])).toEqual([[MASK, MASK]]);
    expect([unestablishedNote("unstable-chain"), PROTECTED_NOTE].some((n) => items[0]?.note?.startsWith(n))).toBe(true);
  }, 120_000);

  it("chain scope: a top document mutated during every read keeps its plain items (no host chain)", async () => {
    const { saved, run } = await savedRun({ "index.html": page(LINK) }, everyMainRead(`document.body.setAttribute("data-tick", String(Math.random()))`));
    expect(saved).toContain(MARKER);
    expect(linkItems(run).map((e) => [e.snippet, e.redactions])).toEqual([[LINK, 0]]);
  }, 120_000);

  it("every piece kind in a child frame: a host-chain change during each read withholds the snippet, fingerprint parts and frame address", async () => {
    // The frame's link has its own class, so it is its own representative in custom 6.2's fingerprint (type, role, class parts).
    const framed = `<a class="zzf" href="/"><span aria-hidden="true">${MARKER}</span></a>`;
    const files = { "index.html": page(`${link(OUTER)}<div>${IFRAME}</div>`), "f.html": page(framed) };
    const probe: PrivacyProbe = {
      record: () => undefined,
      betweenReads: async (frame: Frame) => {
        if (frame.parentFrame() !== null) await frame.page().mainFrame().evaluate(`document.body.setAttribute("data-tick", String(Math.random()))`);
      },
    };
    const { saved, run } = await savedRun(files, probe);
    expect(saved).not.toContain(MARKER);
    expect(saved).toContain(OUTER);
    const items = linkItems(run);
    expectWithheldItem(items.filter((e) => e.snippet === MASK), unestablishedNote("unstable-chain"));
    // The frame link's three fingerprint parts (type, role, class) are withheld on their own reads and counted
    // once, on evidence[0], which is the top document's kept link (3.5); the top link's own parts are kept.
    const first = evidenceOf(run, "custom/6-2-link-content-name")[0];
    expect([first?.snippet, first?.redactions]).toEqual([link(OUTER), 3]);
    expect(first?.note).toMatch(/ Redactions include 3 withheld fingerprint part\(s\)\.$/);
    // The frame address slot: withheld, counted 1; the top document's address is kept.
    const notes = docNotes(run);
    expect(notes.filter((e) => e.note === `Document examined: ${MASK}.`).map((e) => e.redactions)).toEqual([1]);
    expect(notes.filter((e) => e.redactions === 0)).toHaveLength(1);
  }, 120_000);

  it("rule 3 fails closed: no working event log for the top frame withholds child-frame pieces, top pieces kept", async () => {
    const files = { "index.html": page(`${link(OUTER)}<div>${IFRAME}</div>`), "f.html": frameDoc };
    const probe: PrivacyProbe = { record: () => undefined, failEventLog: (frame: Frame) => frame.parentFrame() === null };
    const { saved, run } = await savedRun(files, probe);
    expect(saved).not.toContain(MARKER);
    const items = linkItems(run);
    expect(items.filter((e) => e.snippet === link(OUTER)).map((e) => e.redactions)).toEqual([0]);
    expectWithheldItem(items.filter((e) => e.snippet === MASK), unestablishedNote("unstable-chain"));
    expect(docNotes(run).filter((e) => e.note === `Document examined: ${MASK}.`).map((e) => e.redactions)).toEqual([1]);
  }, 120_000);

  it("a logged DOM event during each read in a document with a manual root (generation change): withheld, unstable-chain", async () => {
    const { saved, run } = await savedRun({ "index.html": index }, everyMainRead(`document.body.setAttribute("data-tick", String(Math.random()))`));
    expect(saved).not.toContain(MARKER);
    expect(linkItems(run).map((e) => [e.snippet, e.redactions, e.note])).toEqual(withheldLink(unestablishedNote("unstable-chain")));
  }, 120_000);
});
