/**
 * Q62: an axe node is resolved in its page (frame chain, shadow-piercing
 * selectors) and its flat-tree ancestors are tested, so a node in the open
 * shadow tree of an editable host is masked and a twin outside any box is not.
 * Since M3 the engine guard does this from the axe targets (privacy design
 * 3.3): the adapter's own in-page guard is gone, and an unresolvable target is
 * withheld by the engine (`tests/engine/editable-context*.test.ts`).
 * Asserted on the saved run file, through `runAudit` on locally served pages;
 * the shadow roots are attached by scripts in separate files, so the marker is
 * not in the page's own markup.
 */
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { allProviders } from "../../../src/checks/index.ts";
import { runAudit } from "../../../src/engine/index.ts";
import { serveFixture } from "../../../src/engine/testing/index.ts";

const MARKER = "synthetic private marker";
const LINK = `<a href="#"><span aria-hidden="true">${MARKER}</span></a>`;
const page = (body: string, script = ""): string =>
  `<!doctype html><html lang="fr"><title>Fixture</title><body>${body}${script ? `<script src="/${script}"></script>` : ""}</body></html>`;

interface Saved {
  saved: string;
  doc: { observations: Array<{ checkId: string; outcome: string; evidence: Array<{ snippet?: string; note?: string; redactions?: number }> }> };
}

async function savedRun(files: Record<string, string>): Promise<Saved> {
  const server = await serveFixture(files);
  const dir = mkdtempSync(join(tmpdir(), "rgaa-q62-"));
  try {
    const samplePath = join(dir, "sample.json");
    writeFileSync(
      samplePath,
      JSON.stringify({
        project: { name: "Synthetic fixture", ruleset: "rgaa-4.1.2", regime: "to_confirm", reportLanguage: "en" },
        pages: [{ id: "home", url: server.url("index.html"), kinds: ["home"] }],
      }),
    );
    const r = await runAudit({ samplePath, outDir: join(dir, "out"), providers: allProviders() });
    const saved = readFileSync(r.runFilePath ?? "", "utf8");
    return { saved, doc: JSON.parse(saved) as Saved["doc"] };
  } finally {
    await server.close();
    rmSync(dir, { recursive: true, force: true });
  }
}

const redactions = (d: Saved["doc"]): number => d.observations.flatMap((x) => x.evidence).reduce((s, e) => s + (e.redactions ?? 0), 0);

describe("axe snippets inside shadow trees of editable hosts (Q62)", () => {
  it("open shadow root of a role=textbox host, attached by a separate script: marker absent, redaction counted", async () => {
    const { saved, doc } = await savedRun({
      "index.html": page('<div id="editor" role="textbox"></div>', "shadow.js"),
      "shadow.js": `document.getElementById("editor").attachShadow({ mode: "open" }).innerHTML = ${JSON.stringify(LINK)};`,
    });
    expect(doc.observations.find((x) => x.checkId === "axe/link-name")?.outcome).toBe("fault");
    expect(saved).not.toContain(MARKER);
    expect(redactions(doc)).toBeGreaterThanOrEqual(1);
  });

  it("slotted: a link with the marker in the light DOM of a role=textbox host whose shadow root has a slot", async () => {
    const { saved, doc } = await savedRun({
      "index.html": page(`<div id="editor" role="textbox">${LINK}</div>`, "shadow.js"),
      "shadow.js": `document.getElementById("editor").attachShadow({ mode: "open" }).innerHTML = "<slot></slot>";`,
    });
    expect(doc.observations.find((x) => x.checkId === "axe/link-name")?.outcome).toBe("fault");
    expect(saved).not.toContain(MARKER);
    expect(redactions(doc)).toBeGreaterThanOrEqual(1);
  });

  it("nested: a shadow host inside a shadow tree of a contenteditable host", async () => {
    const { saved } = await savedRun({
      "index.html": page('<div id="outer" contenteditable="true"></div>', "shadow.js"),
      "shadow.js": `var a = document.getElementById("outer").attachShadow({ mode: "open" });
a.innerHTML = '<div id="inner"></div>';
a.getElementById("inner").attachShadow({ mode: "open" }).innerHTML = ${JSON.stringify(LINK)};`,
    });
    expect(saved).not.toContain(MARKER);
  });

  // One full audit per case: the three audits in one test took about 3.1 s
  // alone before the guard was wired (3b70566) and 3.7 s after step B, so
  // under a full parallel `pnpm test` they passed the 5 s default limit.
  it.each(['role="textbox"', 'role="searchbox"', 'contenteditable="true"'])("light-DOM %s fixture still masks", async (attrs) => {
    const { saved, doc } = await savedRun({ "index.html": page(`<div ${attrs}>${LINK}</div>`) });
    expect(saved, attrs).not.toContain(MARKER);
    expect(redactions(doc), attrs).toBeGreaterThanOrEqual(1);
  });

  it("twin: the same link outside any box keeps its text in axe/link-name, the copy inside a box is masked", async () => {
    const { doc } = await savedRun({ "index.html": page(`<div id="plain">${LINK}</div><div role="textbox">${LINK}</div>`) });
    const snippets = doc.observations.find((x) => x.checkId === "axe/link-name")?.evidence.map((e) => e.snippet ?? "") ?? [];
    expect(snippets.filter((s) => s.includes(MARKER)).length).toBe(1);
    expect(snippets.filter((s) => s.includes("[")).length).toBeGreaterThanOrEqual(1);
    expect(redactions(doc)).toBeGreaterThanOrEqual(1);
  });
});
