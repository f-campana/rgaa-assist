/**
 * Q86 step 1: does any path hand `src/engine/sanitise.ts` a CSS-editable
 * area's content that the main guard has not already withheld? The
 * sanitiser's markup-box rule (`snippet`) is reached only through the guard
 * (`derivePiece` in `editable-context.ts`, after `verdict`/`outer`); the run
 * file, target and error paths call `url`/`text` on engine strings. This test
 * records every string any sanitiser receives during a full saved `runAudit`
 * and asserts that a marker living only inside a CSS-editable area (style
 * attribute, and stylesheet rule) never reaches one. The control
 * (`read-only`) shows the recorder sees the marker when the area is plain.
 */
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";

const seen: string[] = [];
vi.mock("../../src/engine/sanitise.ts", async (importOriginal) => {
  const real = await importOriginal<typeof import("../../src/engine/sanitise.ts")>();
  return {
    ...real,
    createSanitiser: (safe?: readonly string[]) => {
      const s = real.createSanitiser(safe);
      return {
        safeQueryParams: s.safeQueryParams,
        url: (v: string) => (seen.push(v), s.url(v)),
        text: (v: string) => (seen.push(v), s.text(v)),
        snippet: (v: string) => (seen.push(v), s.snippet(v)),
      };
    },
  };
});

const { allProviders } = await import("../../src/checks/index.ts");
const { runAudit } = await import("../../src/engine/index.ts");
const { serveFixture } = await import("../../src/engine/testing/index.ts");

const MARKER = "qxsanitiseroute8642";
const LINK = `<a href="/"><span aria-hidden="true">${MARKER}</span></a>`;
const page = (head: string, body: string): string => `<!doctype html><html lang="fr"><head><title>Fixture</title>${head}</head><body>${body}</body></html>`;

async function run(html: string): Promise<{ saved: string; reached: boolean }> {
  seen.length = 0;
  const server = await serveFixture({ "index.html": html });
  const dir = mkdtempSync(join(tmpdir(), "rgaa-q86-"));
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
    return { saved: readFileSync(r.runFilePath ?? "", "utf8"), reached: seen.some((v) => v.includes(MARKER)) };
  } finally {
    await server.close();
    rmSync(dir, { recursive: true, force: true });
  }
}

describe("Q86 step 1: no path hands the sanitiser a CSS-editable area's content", () => {
  for (const [label, head, body] of [
    ["style attribute read-write", "", `<div style="-webkit-user-modify: read-write"><p>${LINK}</p></div>`],
    ["stylesheet rule read-write", "<style>.ed { -webkit-user-modify: read-write; }</style>", `<div class="ed"><p>${LINK}</p></div>`],
  ] as const) {
    it(`${label}: the marker reaches no sanitiser input and no saved byte`, async () => {
      const { saved, reached } = await run(page(head, body));
      expect(reached).toBe(false);
      expect(saved).not.toContain(MARKER);
    }, 120_000);
  }

  it("control, read-only: the recorder sees the marker", async () => {
    const { saved, reached } = await run(page("", `<div style="-webkit-user-modify: read-only"><p>${LINK}</p></div>`));
    expect(reached).toBe(true);
    expect(saved).toContain(MARKER);
  }, 120_000);
});
