/**
 * Q85 (review R1): an area made editable by CSS alone (`-webkit-user-modify:
 * read-write` or `read-write-plaintext-only`, from a style attribute or a
 * stylesheet) is an editable box for the isolated-world guard, as a
 * contenteditable box is (design 3.4a): its content is withheld, and the html
 * composite replaces the box in place. Run against `87f50e8` (before Q85), the
 * style-attribute case saved its marker. Controls: `read-only` and no property
 * stay plain. Every case is a full saved `runAudit` on a synthetic fixture.
 */
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { allProviders } from "../../src/checks/index.ts";
import { runAudit } from "../../src/engine/index.ts";
import { serveFixture } from "../../src/engine/testing/index.ts";
import type { Evidence, RunFile } from "../../src/schema/index.ts";

const MARKER = "qxusermodifymarker5531";
const MASK = "[redacted]";
const LINK = `<a href="/"><span aria-hidden="true">${MARKER}</span></a>`;
const page = (head: string, body: string): string => `<!doctype html><html lang="fr"><head><title>Fixture</title>${head}</head><body>${body}</body></html>`;

async function savedRun(html: string): Promise<{ saved: string; run: RunFile }> {
  const server = await serveFixture({ "index.html": html });
  const dir = mkdtempSync(join(tmpdir(), "rgaa-q85-"));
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
    expect(r.exitCode).toBe(0);
    const saved = readFileSync(r.runFilePath ?? "", "utf8");
    return { saved, run: JSON.parse(saved) as RunFile };
  } finally {
    await server.close();
    rmSync(dir, { recursive: true, force: true });
  }
}

const nodeItems = (run: RunFile, checkId: string): Evidence[] =>
  (run.observations.find((o) => o.id === `home/initial:${checkId}`)?.evidence ?? []).filter((e) => e.kind === "dom_node");
/** The top document's html composite (axe bypass's item: the fixtures have no landmark or skip link). */
const htmlItem = (run: RunFile): Evidence[] => nodeItems(run, "axe/bypass").filter((e) => e.locator === "html:nth-of-type(1)");

function expectWithheld(saved: string, run: RunFile): void {
  expect(saved).not.toContain(MARKER);
  const custom = nodeItems(run, "custom/6-2-link-content-name");
  const axe = nodeItems(run, "axe/link-name");
  expect(custom).toHaveLength(1);
  expect(axe.length).toBeGreaterThanOrEqual(1);
  for (const e of [...custom, ...axe]) {
    expect([e.snippet, e.locator]).toEqual([MASK, MASK]);
    expect(e.redactions ?? 0).toBeGreaterThanOrEqual(1);
  }
  /* The composite replaces the box in place: the body's only child is the mask. */
  const html = htmlItem(run);
  expect(html).toHaveLength(1);
  expect(html[0]?.snippet).toContain(`<body>${MASK}</body>`);
  expect(html[0]?.redactions ?? 0).toBeGreaterThanOrEqual(1);
}

describe("Q85: an area editable by CSS -webkit-user-modify is an editable box", () => {
  it("(1) style attribute read-write: the link is withheld in axe link-name and custom 6.2, the box replaced in place in the html composite", async () => {
    const { saved, run } = await savedRun(page("", `<div style="-webkit-user-modify: read-write"><p>${LINK}</p></div>`));
    expectWithheld(saved, run);
  }, 120_000);

  it("(2) stylesheet rule read-write-plaintext-only: withheld the same way", async () => {
    const { saved, run } = await savedRun(page("<style>.ed { -webkit-user-modify: read-write-plaintext-only; }</style>", `<div class="ed"><p>${LINK}</p></div>`));
    expectWithheld(saved, run);
  }, 120_000);

  for (const [label, head, body] of [
    ["read-only", "", `<div style="-webkit-user-modify: read-only"><p>${LINK}</p></div>`],
    ["no property", "", `<div><p>${LINK}</p></div>`],
  ] as const) {
    it(`(3) control, ${label}: the link stays plain`, async () => {
      const { saved, run } = await savedRun(page(head, body));
      expect(saved).toContain(MARKER);
      expect(nodeItems(run, "custom/6-2-link-content-name").map((e) => [e.snippet, e.redactions])).toEqual([[LINK, 0]]);
      expect(htmlItem(run)[0]?.snippet).toContain(MARKER);
    }, 120_000);
  }
});
