/**
 * M3 step 4: step and `expect` failures carry only fixed, engine-built text
 * (privacy design 5). Playwright's own messages quote the locator, the key,
 * the address and a call log with page markup; markers planted in each of
 * those must not reach the messages or the run file. Locators and step values
 * stay in the sample copy as written (spec 8.7), with query values masked;
 * page markup appears nowhere.
 */
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { runAudit } from "../../src/engine/index.ts";
import { refusedPort, serveFixture } from "../../src/engine/testing/index.ts";
import type { FixtureServer } from "../../src/engine/testing/index.ts";
import { RunFileSchema } from "../../src/schema/index.ts";
import type { RunFile, TargetExecution } from "../../src/schema/index.ts";

/** Markers in sample-written locators, keys and address paths: allowed in the sample copy only. */
const IN_SAMPLE = {
  navPath: "qx072-navigate-path",
  clickLocator: "qx071-missing-target",
  invalidLocator: "qx077-bad-selector",
  expectLocator: "qx078-expect-selector",
  key: "qx080-key-name",
} as const;
/** Markers in query values and page markup: allowed nowhere. */
const NOWHERE = {
  navQuery: "qx073-navigate-query",
  markup: "qx076-page-markup",
  fillMarkup: "qx081-fill-markup",
  statusQuery: "qx079-status-query",
  redirectQuery: "qx082-redirect-query",
} as const;

const SITE = {
  "index.html": `<!doctype html><html lang="fr"><title>Erreurs</title><main>
  <h1>Erreurs</h1>
  <button data-note="${NOWHERE.markup}" title="${NOWHERE.markup}">Doublon ${NOWHERE.markup}</button>
  <button data-note="${NOWHERE.markup}">Doublon ${NOWHERE.markup}</button>
  <p id="plain" data-note="${NOWHERE.fillMarkup}">Texte ${NOWHERE.fillMarkup}</p>
</main></html>`,
  "moving.html": `<!doctype html><html lang="fr"><title>Redirection</title><main><h1>Départ</h1></main>
<script>history.replaceState(null, "", "moving.html?sid=${NOWHERE.redirectQuery}")</script>`,
};

let server: FixtureServer;
let dir: string;
let result: Awaited<ReturnType<typeof runAudit>>;
let run: RunFile;
let outDir: string;

const target = (id: string): TargetExecution => {
  const t = run.targets.find((x) => x.targetId === id);
  if (t === undefined) throw new Error(`no target ${id}`);
  return t;
};

beforeAll(async () => {
  server = await serveFixture(SITE);
  dir = mkdtempSync(join(tmpdir(), "rgaa-states-errors-"));
  const port = await refusedPort();
  const page = server.url("index.html");
  const sample = {
    project: { name: "Errors fixture", ruleset: "rgaa-4.1.2" },
    pages: [
      {
        id: "home",
        url: page,
        kinds: ["home"],
        states: [
          {
            id: "refused",
            steps: [{ navigate: `http://127.0.0.1:${port}/${IN_SAMPLE.navPath}?ref=${NOWHERE.navQuery}` }],
            expect: { visible: "h2" },
          },
          { id: "missing", steps: [{ click: `#${IN_SAMPLE.clickLocator}` }], expect: { visible: "h2" } },
          { id: "strict", steps: [{ click: "text=Doublon" }], expect: { visible: "h2" } },
          { id: "invalid", steps: [{ click: `role=[[[${IN_SAMPLE.invalidLocator}` }], expect: { visible: "h2" } },
          { id: "expect-invalid", steps: [{ click: "h1" }], expect: { visible: `role=[[[${IN_SAMPLE.expectLocator}` } },
          { id: "status", steps: [{ navigate: server.url(`absent.html?token=${NOWHERE.statusQuery}`) }], expect: { visible: "h2" } },
          { id: "key", steps: [{ press: { key: IN_SAMPLE.key } }], expect: { visible: "h2" } },
          { id: "not-fillable", steps: [{ fill: { locator: "#plain", value: "x" } }], expect: { visible: "h2" } },
        ],
      },
      { id: "moving", url: server.url("moving.html"), kinds: ["contact"], expect: { url: server.url("moving.html") } },
    ],
  };
  const samplePath = join(dir, "sample.json");
  writeFileSync(samplePath, JSON.stringify(sample, null, 2));
  outDir = join(dir, "out");
  result = await runAudit({ samplePath, outDir, providers: [], timeouts: { settle: 300, step: 800, expect: 1_000 } });
  run = JSON.parse(readFileSync(result.runFilePath ?? "", "utf8")) as RunFile;
}, 120_000);

afterAll(async () => {
  await server.close();
  rmSync(dir, { recursive: true, force: true });
});

describe("step and expect errors carry fixed text only", () => {
  it("writes a valid run file", () => {
    const parsed = RunFileSchema.safeParse(run);
    expect(parsed.success ? [] : parsed.error.issues).toEqual([]);
    expect(result.exitCode).toBe(3);
  });

  it("gives a fixed message per failure class", () => {
    const failed = (id: string) => target(`home/${id}`).steps[0];
    expect(failed("refused")).toEqual({ action: "navigate", ok: false, error: "the connection was refused" });
    expect(failed("missing")).toEqual({ action: "click", ok: false, error: "the element was not ready within 800 ms" });
    expect(failed("strict")).toEqual({ action: "click", ok: false, error: "the locator matched more than one element" });
    expect(failed("invalid")).toEqual({ action: "click", ok: false, error: "the locator is not valid" });
    expect(failed("status")).toEqual({ action: "navigate", ok: false, error: "the navigation response has status 404" });
    expect(failed("key")).toEqual({ action: "press", ok: false, error: "the key is not recognised" });
    expect(failed("not-fillable")).toEqual({ action: "fill", ok: false, error: "the element cannot be filled" });
    expect(target("home/expect-invalid")).toMatchObject({ established: false, steps: [], expect: { declared: true, metBeforeSteps: null, met: null } });
    expect(target("moving/initial")).toMatchObject({ established: false, expect: { declared: true, metBeforeSteps: null, met: false } });
    expect(target("moving/initial").effectiveUrl).toBe(`${server.mainOrigin}/moving.html?sid=[redacted]`);

    expect(result.messages.filter((m) => m.includes("not established"))).toEqual([
      "home/refused: not established: step 1 (navigate) failed: the connection was refused",
      "home/missing: not established: step 1 (click) failed: the element was not ready within 800 ms",
      "home/strict: not established: step 1 (click) failed: the locator matched more than one element",
      "home/invalid: not established: step 1 (click) failed: the locator is not valid",
      "home/expect-invalid: not established: the state's expect could not be evaluated: the locator is not valid",
      "home/status: not established: step 1 (navigate) failed: the navigation response has status 404",
      "home/key: not established: step 1 (press) failed: the key is not recognised",
      "home/not-fillable: not established: step 1 (fill) failed: the element cannot be filled",
      "moving/initial: not established: the page's expect was not met within 1000 ms",
    ]);
  });

  it("keeps every marker out of the messages and out of the run file outside the sample copy", () => {
    const { sample: _sample, ...rest } = run;
    const outside = JSON.stringify(rest);
    const messages = result.messages.join("\n");
    for (const marker of [...Object.values(IN_SAMPLE), ...Object.values(NOWHERE), "qx07", "qx08"]) {
      expect(outside.includes(marker), marker).toBe(false);
      expect(messages.includes(marker), marker).toBe(false);
    }
  });

  it("keeps locators and paths as written in the sample copy, but no query value and no page markup", () => {
    const files = ["grid.csv", "report.html", "run.json"];
    expect(readdirSync(outDir).sort()).toEqual(["evidence", ...files]);
    expect(readdirSync(join(outDir, "evidence"))).toEqual([]);
    for (const file of files) {
      const whole = readFileSync(join(outDir, file), "utf8");
      for (const marker of Object.values(NOWHERE)) expect(whole.includes(marker), marker).toBe(false);
    }
    const sampleCopy = JSON.stringify(run.sample);
    for (const marker of Object.values(IN_SAMPLE)) expect(sampleCopy.includes(marker), marker).toBe(true);
  });
});
