/**
 * Q70 (design 4.10), engine behaviour: with `capture.screenshots: true` (and
 * `capture.mask` set) on every page, `runAudit` writes no image file in the
 * run folder or in the temporary folder, whether the target was established
 * (with a synthetic saved session) or not. The run file carries one
 * `capture_setting_ignored` warning per page that writes a capture setting,
 * and none for a page that writes none (Q80 item 4).
 *
 * The image scan is this file's own: file names with an image extension, and
 * file contents with a PNG, JPEG, GIF or WebP signature. It covers the run
 * folder and the temporary entries created during the run. It cannot show
 * that no image exists anywhere else on the system (design 4.10).
 */
import { lstatSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { CheckProvider } from "../../src/checks/types.ts";
import { runAudit } from "../../src/engine/index.ts";
import { serveFixture } from "../../src/engine/testing/index.ts";
import type { FixtureServer } from "../../src/engine/testing/index.ts";
import { RunFileSchema } from "../../src/schema/index.ts";
import type { RunFile } from "../../src/schema/index.ts";

const quiet: CheckProvider = {
  name: "custom/quiet",
  checks: [{ id: "custom/8-5-page-title-present", version: "0.0.1-stub", defaultOptions: {} }],
  run: async () => new Map(),
};

const IMAGE_EXT = /\.(png|jpe?g|gif|webp|bmp|avif|heic|tiff?|svg|webm|mp4|zip|har)$/i;

function isImage(b: Buffer): boolean {
  const starts = (sig: number[], at = 0): boolean => sig.every((v, i) => b[at + i] === v);
  return (
    starts([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]) || // PNG
    starts([0xff, 0xd8, 0xff]) || // JPEG
    starts([0x47, 0x49, 0x46, 0x38]) || // GIF
    (starts([0x52, 0x49, 0x46, 0x46]) && starts([0x57, 0x45, 0x42, 0x50], 8)) // WebP
  );
}

/** Image files under `root`, by name or by signature. Entries that vanish meanwhile are skipped. */
function imagesUnder(root: string): string[] {
  const hits: string[] = [];
  const visit = (p: string): void => {
    let st;
    try {
      st = lstatSync(p);
    } catch {
      return;
    }
    if (st.isDirectory()) {
      let names: string[] = [];
      try {
        names = readdirSync(p);
      } catch {
        return;
      }
      for (const n of names) visit(join(p, n));
    } else if (st.isFile()) {
      if (IMAGE_EXT.test(p)) hits.push(p);
      else if (st.size < 100 * 1024 * 1024) {
        try {
          if (isImage(readFileSync(p))) hits.push(p);
        } catch {
          /* unreadable: skipped */
        }
      }
    }
  };
  visit(root);
  return hits;
}

const SITE = {
  "index.html": `<!doctype html><html lang="fr"><title>Accueil</title><main><h1>Accueil</h1></main>`,
};

let server: FixtureServer;
let dir: string;
beforeAll(async () => {
  server = await serveFixture(SITE);
  dir = mkdtempSync(join(tmpdir(), "rgaa-nocap-in-"));
});
afterAll(async () => {
  await server.close();
  // The samples, the session file and the run folders are ours: leave nothing in system temp.
  rmSync(dir, { recursive: true, force: true });
});

function tmpEntries(): Set<string> {
  return new Set(readdirSync(tmpdir()));
}
/** Temporary entries created since `before`, apart from this file's inputs and outputs. */
function newTmp(before: Set<string>, ...except: string[]): string[] {
  return [...tmpEntries()].filter((n) => !before.has(n)).map((n) => join(tmpdir(), n)).filter((p) => !except.includes(p));
}

function writeSample(name: string, pages: unknown[], extra: Record<string, unknown> = {}): string {
  const p = join(dir, `${name}.json`);
  writeFileSync(p, JSON.stringify({ project: { name: "No capture fixture", ruleset: "rgaa-4.1.2" }, pages, ...extra }, null, 2));
  return p;
}

const withCapture = { screenshots: true, mask: ["h1"] };

async function audit(name: string, samplePath: string): Promise<{ run: RunFile; out: string; leaks: string[] }> {
  const out = join(dir, `out-${name}`);
  const before = tmpEntries();
  const result = await runAudit({ samplePath, outDir: out, providers: [quiet], timeouts: { settle: 500, expect: 1_500, navigation: 5_000 } });
  expect([0, 3]).toContain(result.exitCode);
  const run = RunFileSchema.parse(JSON.parse(readFileSync(join(out, "run.json"), "utf8")));
  const leaks = [...imagesUnder(out), ...newTmp(before, dir).flatMap(imagesUnder)];
  return { run, out, leaks };
}

describe("Q70: nothing captured, whatever the target and the capture settings", () => {
  it("an established target with capture.screenshots true: no image file, one warning", async () => {
    const { run, leaks } = await audit("plain", writeSample("plain", [{ id: "home", url: server.url("index.html"), kinds: ["home"], capture: withCapture }]));
    expect(run.targets.every((t) => t.established)).toBe(true);
    expect(leaks).toEqual([]);
    expect(run.evidenceFiles).toEqual([]);
    expect(run.sampleWarnings).toContainEqual({ code: "capture_setting_ignored", page: "home" });
  });

  it("a target that was not established (404) with capture.screenshots true: no image file", async () => {
    const { run, leaks } = await audit("gone", writeSample("gone", [{ id: "gone", url: server.url("gone.html"), kinds: ["contact"], capture: withCapture }]));
    expect(run.targets.map((t) => t.established)).toEqual([false]);
    expect(leaks).toEqual([]);
    expect(run.evidenceFiles).toEqual([]);
    expect(run.sampleWarnings).toContainEqual({ code: "capture_setting_ignored", page: "gone" });
  });

  it("an unreachable target (connection refused): no image file", async () => {
    const { run, leaks } = await audit("refused", writeSample("refused", [{ id: "off", url: "http://127.0.0.1:1/", kinds: ["contact"], capture: withCapture }]));
    expect(run.targets.map((t) => t.established)).toEqual([false]);
    expect(leaks).toEqual([]);
  });

  it("a synthetic saved session, authenticated page, capture.screenshots true: no image file", async () => {
    mkdirSync(join(dir, "auth"), { recursive: true });
    const state = {
      cookies: [{ name: "synthetic_nocap", value: "synthetic-value", domain: "127.0.0.1", path: "/", expires: Math.floor(Date.now() / 1000) + 3600, httpOnly: true, secure: false, sameSite: "Lax" }],
      origins: [{ origin: server.mainOrigin, localStorage: [{ name: "pref", value: "synthetic" }] }],
    };
    writeFileSync(join(dir, "auth", "state.json"), JSON.stringify(state));
    const { run, leaks } = await audit(
      "session",
      writeSample("session", [{ id: "account", url: server.url("index.html"), kinds: ["service"], authenticated: true, expect: { visible: "h1" }, capture: withCapture }], {
        session: { storageState: "./auth/state.json" },
      }),
    );
    expect(run.targets.map((t) => ({ established: t.established, sessionLoaded: t.sessionLoaded }))).toEqual([{ established: true, sessionLoaded: true }]);
    expect(leaks).toEqual([]);
    expect(run.evidenceFiles).toEqual([]);
  });
});

describe("Q70: the capture-setting warning (Q80 item 4)", () => {
  it("warns once per page that writes a setting, true or false or mask alone, and not for a page that writes none", async () => {
    const url = server.url("index.html");
    const { run } = await audit(
      "warn",
      writeSample("warn", [
        { id: "a", url, kinds: ["home"], capture: { screenshots: true } },
        { id: "b", url, kinds: ["contact"], capture: { screenshots: false } },
        { id: "c", url, kinds: ["legal_notice"], capture: { mask: ["h1"] } },
        { id: "d", url, kinds: ["random"], capture: {} },
        { id: "e", url, kinds: ["random"] },
      ]),
    );
    expect(run.sampleWarnings.filter((w) => w.code === "capture_setting_ignored")).toEqual([
      { code: "capture_setting_ignored", page: "a" },
      { code: "capture_setting_ignored", page: "b" },
      { code: "capture_setting_ignored", page: "c" },
    ]);
  });

  it("adds no capture warning when no page writes a capture setting", async () => {
    const { run } = await audit("none", writeSample("none", [{ id: "home", url: server.url("index.html"), kinds: ["home"] }]));
    expect(run.sampleWarnings.some((w) => w.code === "capture_setting_ignored")).toBe(false);
  });
});

describe("Q70: the image scan itself", () => {
  it("finds an image by signature and by extension, so a clean result means something", () => {
    // Planted in a git-ignored folder of the repo, never under os.tmpdir(): the
    // privacy suite's no-image scan covers system temp and would find these
    // planted images. Removed in `finally`, so a failing assertion leaves none.
    const base = join(import.meta.dirname, ".nocap-probe");
    mkdirSync(base, { recursive: true });
    const probe = mkdtempSync(join(base, "p-"));
    try {
      writeFileSync(join(probe, "noext"), Buffer.from("89504e470d0a1a0a00", "hex"));
      writeFileSync(join(probe, "shot.png"), "not an image");
      writeFileSync(join(probe, "text.txt"), "hello");
      expect(imagesUnder(probe).map((p) => p.slice(probe.length + 1)).sort()).toEqual(["noext", "shot.png"]);
    } finally {
      rmSync(base, { recursive: true, force: true });
    }
  });
});
