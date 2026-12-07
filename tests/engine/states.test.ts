/**
 * M3 step 4: declared states, their steps and `expect` (spec 7.2 to 7.4),
 * through saved `runAudit` runs on a synthetic local fixture.
 *
 * Covers each step kind, an `expect` already true before the steps, a failing
 * step, states declared in reverse order (no inheritance), a delayed state,
 * the page's own `expect`, `fill` on a password field, and checks running on
 * the state reached after the steps.
 */
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { CheckProvider } from "../../src/checks/types.ts";
import { EXPECT_ALREADY_MET, FILL_PASSWORD_REFUSED, STEP_NOT_RUN, STEP_NOT_RUN_EXPECT_MET, runAudit } from "../../src/engine/index.ts";
import { serveFixture } from "../../src/engine/testing/index.ts";
import type { FixtureServer } from "../../src/engine/testing/index.ts";
import { RunFileSchema } from "../../src/schema/index.ts";
import type { RunFile, TargetExecution } from "../../src/schema/index.ts";

// Synthetic markers: typed by `fill` steps, they must appear nowhere in the output.
const FILL_MARKER = "qx070-filled-name";
const PASSWORD_MARKER = "qx075-password-value";

const SITE = {
  "index.html": `<!doctype html><html lang="fr"><head><title>Accueil</title>
<style>#narrow { display: none } @media (max-width: 500px) { #narrow { display: block } }</style></head>
<body><main>
  <h1>Accueil</h1>
  <button id="menu-btn" aria-expanded="false">Menu</button>
  <nav id="menu" hidden><a href="#un">Un</a><button id="sub-btn" aria-expanded="false">Sous-menu</button><ul id="sub" hidden><li>Deux</li></ul></nav>
  <label for="nom">Nom</label><input id="nom" name="nom">
  <button id="go">Valider</button>
  <p id="greeting" hidden>Merci</p>
  <label for="key">Touche</label><input id="key">
  <p id="pressed" hidden>Entrée reçue</p>
  <button id="slow">Lent</button><div id="late" hidden>Prêt</div>
  <label for="pw">Mot de passe</label><input id="pw" type="password">
  <p id="narrow">Étroit</p>
</main>
<script>
  const $ = (id) => document.getElementById(id);
  $("menu-btn").addEventListener("click", () => { $("menu").hidden = false; $("menu-btn").setAttribute("aria-expanded", "true"); });
  $("sub-btn").addEventListener("click", () => { $("sub").hidden = false; $("sub-btn").setAttribute("aria-expanded", "true"); });
  $("go").addEventListener("click", () => { if ($("nom").value.length > 0) $("greeting").hidden = false; });
  $("key").addEventListener("keydown", (e) => { if (e.key === "Enter") $("pressed").hidden = false; });
  $("slow").addEventListener("click", () => setTimeout(() => { $("late").hidden = false; }, 1500));
</script></body></html>`,
  "next.html": `<!doctype html><html lang="fr"><title>Suite</title><main><h1>Page suivante</h1></main>`,
};

/** What the test provider saw on each target: checks run after the steps, on the state reached. */
const seen = new Map<string, { menuVisible: boolean; subVisible: boolean; width: number; path: string; nameFilled: boolean }>();
const looker: CheckProvider = {
  name: "custom/looker",
  checks: [{ id: "custom/8-5-page-title-present", version: "0.0.1-test", defaultOptions: {} }],
  async run(ctx) {
    const page = ctx.page;
    seen.set(ctx.targetId, {
      menuVisible: await page.locator("#menu").isVisible().catch(() => false),
      subVisible: await page.locator("#sub").isVisible().catch(() => false),
      width: page.viewportSize()?.width ?? 0,
      path: new URL(page.url()).pathname,
      nameFilled: await page
        .locator("#nom")
        .evaluate((el) => (el as unknown as { value: string }).value.length > 0, undefined, { timeout: 200 })
        .catch(() => false),
    });
    return new Map();
  },
};

let server: FixtureServer;
let dir: string;
let result: Awaited<ReturnType<typeof runAudit>>;
let run: RunFile;

const target = (id: string): TargetExecution => {
  const t = run.targets.find((x) => x.targetId === id);
  if (t === undefined) throw new Error(`no target ${id}`);
  return t;
};

beforeAll(async () => {
  server = await serveFixture(SITE);
  dir = mkdtempSync(join(tmpdir(), "rgaa-states-"));
  const sample = {
    project: { name: "States fixture", ruleset: "rgaa-4.1.2" },
    viewport: { width: 1024, height: 768 },
    pages: [
      {
        id: "home",
        url: server.url("index.html"),
        kinds: ["home"],
        expect: { visible: "role=heading[name='Accueil']" },
        // Declared in reverse order: the deeper state first. Each target starts from the page as loaded.
        states: [
          { id: "narrow", steps: [{ setViewport: { width: 375, height: 700 } }], expect: { visible: "#narrow" } },
          {
            id: "sub-open",
            steps: [{ click: "role=button[name='Menu']" }, { click: "#sub-btn" }],
            expect: { visible: "#sub" },
          },
          { id: "sub-only", steps: [{ click: "#sub-btn" }], expect: { visible: "#sub" } },
          { id: "menu-open", steps: [{ click: "role=button[name='Menu']" }], expect: { visible: "role=button[name='Menu'][expanded=true]" } },
          { id: "filled", steps: [{ fill: { locator: "#nom", value: FILL_MARKER } }, { click: "#go" }], expect: { visible: "#greeting" } },
          { id: "pressed", steps: [{ press: { key: "Enter", locator: "#key" } }], expect: { visible: "#pressed" } },
          { id: "pressed-focus", steps: [{ click: "#key" }, { press: { key: "Enter" } }], expect: { visible: "#pressed" } },
          { id: "navigated", steps: [{ navigate: server.url("next.html") }], expect: { url: server.url("next.html"), visible: "h1" } },
          { id: "delayed", steps: [{ click: "#slow" }], expect: { visible: "#late" } },
          { id: "already", steps: [{ click: "#go" }], expect: { visible: "role=main" } },
          { id: "failing", steps: [{ click: "#absent" }, { click: "#go" }], expect: { visible: "#greeting" } },
          { id: "never", steps: [{ click: "#go" }], expect: { visible: "#greeting" } },
          { id: "password", steps: [{ fill: { locator: "#pw", value: PASSWORD_MARKER } }], expect: { visible: "#greeting" } },
        ],
      },
      { id: "next", url: server.url("next.html"), kinds: ["contact"], expect: { url: server.url("next.html"), visible: "h1" } },
      { id: "wrong", url: server.url("next.html"), kinds: ["help"], expect: { visible: "#not-there" } },
    ],
  };
  const samplePath = join(dir, "sample.json");
  writeFileSync(samplePath, JSON.stringify(sample, null, 2));
  result = await runAudit({
    samplePath,
    outDir: join(dir, "out"),
    providers: [looker],
    timeouts: { settle: 500, step: 1_000, expect: 3_000 },
  });
  const text = readFileSync(result.runFilePath ?? "", "utf8");
  run = JSON.parse(text) as RunFile;
}, 180_000);

afterAll(async () => {
  await server.close();
  rmSync(dir, { recursive: true, force: true });
});

describe("declared states (7.2 to 7.4)", () => {
  it("writes a valid run file with one target per page and per state, and exits 3", () => {
    const parsed = RunFileSchema.safeParse(run);
    expect(parsed.success ? [] : parsed.error.issues).toEqual([]);
    expect(result.exitCode).toBe(3);
    expect(run.targets.map((t) => t.targetId)).toEqual(
      [
        "home/initial",
        "home/narrow",
        "home/sub-open",
        "home/sub-only",
        "home/menu-open",
        "home/filled",
        "home/pressed",
        "home/pressed-focus",
        "home/navigated",
        "home/delayed",
        "home/already",
        "home/failing",
        "home/never",
        "home/password",
        "next/initial",
        "wrong/initial",
      ].sort(),
    );
  });

  it("establishes a state through each step kind, meets `state`, and checks the state reached", () => {
    for (const id of ["menu-open", "filled", "pressed", "pressed-focus", "navigated", "narrow", "sub-open"]) {
      const t = target(`home/${id}`);
      expect(t.established, id).toBe(true);
      expect(t.prerequisitesMet, id).toEqual(["state"]);
      expect(t.expect, id).toEqual({ declared: true, metBeforeSteps: false, met: true });
      expect(t.steps.every((s) => s.ok && s.error === undefined), id).toBe(true);
    }
    expect(target("home/filled").steps.map((s) => s.action)).toEqual(["fill", "click"]);
    expect(target("home/pressed").steps.map((s) => s.action)).toEqual(["press"]);
    expect(target("home/pressed-focus").steps.map((s) => s.action)).toEqual(["click", "press"]);
    expect(target("home/navigated").steps.map((s) => s.action)).toEqual(["navigate"]);
    expect(target("home/navigated").effectiveUrl).toBe(server.url("next.html"));
    expect(target("home/narrow").steps.map((s) => s.action)).toEqual(["setViewport"]);
    expect(target("home/narrow").viewport).toEqual({ requested: { width: 375, height: 700 }, applied: { width: 375, height: 700 } });

    // Checks ran after the steps, on the state reached.
    expect(seen.get("home/menu-open")).toMatchObject({ menuVisible: true, subVisible: false, width: 1024 });
    expect(seen.get("home/sub-open")).toMatchObject({ menuVisible: true, subVisible: true });
    expect(seen.get("home/filled")?.nameFilled).toBe(true);
    expect(seen.get("home/navigated")?.path).toBe("/next.html");
    expect(seen.get("home/narrow")?.width).toBe(375);
    const observed = new Set(run.observations.map((o) => o.targetId));
    expect(observed.has("home/menu-open")).toBe(true);
  });

  it("checks the page's own expect after loading, on the initial target", () => {
    expect(target("home/initial")).toMatchObject({
      established: true,
      prerequisitesMet: [],
      steps: [],
      expect: { declared: true, metBeforeSteps: null, met: true },
    });
    expect(target("next/initial")).toMatchObject({ established: true, expect: { declared: true, metBeforeSteps: null, met: true } });
    expect(target("wrong/initial")).toMatchObject({ established: false, expect: { declared: true, metBeforeSteps: null, met: false } });
    expect(result.messages).toContain("wrong/initial: not established: the page's expect was not met within 3000 ms");
    expect(seen.has("wrong/initial")).toBe(false);
  });

  it("inherits nothing between states, whatever the declared order", () => {
    // The state declared after `sub-open` does not find the menu open: its click cannot happen.
    const subOnly = target("home/sub-only");
    expect(subOnly.established).toBe(false);
    expect(subOnly.steps).toEqual([{ action: "click", ok: false, error: "the element was not ready within 1000 ms" }]);
    // `narrow` came first; later states have the sample's viewport again.
    for (const id of ["sub-open", "menu-open", "delayed"]) {
      expect(target(`home/${id}`).viewport, id).toEqual({ requested: { width: 1024, height: 768 }, applied: { width: 1024, height: 768 } });
    }
    expect(seen.get("home/menu-open")?.width).toBe(1024);
    // `filled` typed a value; no other target sees it.
    expect(seen.get("home/menu-open")?.nameFilled).toBe(false);
    expect(seen.get("home/pressed")?.nameFilled).toBe(false);
  });

  it("waits for a delayed state up to the expect time limit", () => {
    expect(target("home/delayed")).toMatchObject({ established: true, expect: { declared: true, metBeforeSteps: false, met: true } });
  });

  it("gives expect_already_met when the state's expect holds before the steps, and runs no step", () => {
    const t = target("home/already");
    // Review F4: the declared steps are listed as not run.
    expect(t).toMatchObject({
      established: false,
      steps: [{ action: "click", ok: false, error: STEP_NOT_RUN_EXPECT_MET }],
      prerequisitesMet: [],
      expect: { declared: true, metBeforeSteps: true, met: null },
    });
    expect(result.messages).toContain(`home/already: not established: ${EXPECT_ALREADY_MET}`);
    const findings = run.findings.filter((f) => f.targetId === "home/already");
    expect(findings.length).toBeGreaterThan(0);
    expect(findings.every((f) => f.status === "not_tested" && f.reason === "expect_already_met" && !f.complete)).toBe(true);
    expect(run.statements.notCovered.targetsNotExamined).toContainEqual({ targetId: "home/already", reason: "expect_already_met" });
    expect(seen.has("home/already")).toBe(false);
  });

  it("gives target_not_established on a failing step, records the rest as not run, and examines nothing", () => {
    const t = target("home/failing");
    expect(t).toMatchObject({ established: false, prerequisitesMet: [], expect: { declared: true, metBeforeSteps: false, met: null } });
    expect(t.steps).toEqual([
      { action: "click", ok: false, error: "the element was not ready within 1000 ms" },
      { action: "click", ok: false, error: STEP_NOT_RUN },
    ]);
    expect(result.messages).toContain("home/failing: not established: step 1 (click) failed: the element was not ready within 1000 ms");
    expect(run.observations.some((o) => o.targetId === "home/failing")).toBe(false);
    const findings = run.findings.filter((f) => f.targetId === "home/failing");
    expect(findings.every((f) => f.status === "not_tested" && f.reason === "target_not_established")).toBe(true);
    expect(run.statements.notCovered.targetsNotExamined).toContainEqual({ targetId: "home/failing", reason: "target_not_established" });
  });

  it("gives target_not_established when the state's expect is not met after the steps", () => {
    expect(target("home/never")).toMatchObject({
      established: false,
      steps: [{ action: "click", ok: true }],
      expect: { declared: true, metBeforeSteps: false, met: false },
    });
    expect(result.messages).toContain("home/never: not established: the state's expect was not met within 3000 ms after the steps");
  });

  it("refuses to fill a password field (7.2)", () => {
    expect(target("home/password")).toMatchObject({
      established: false,
      steps: [{ action: "fill", ok: false, error: FILL_PASSWORD_REFUSED }],
    });
    expect(result.messages).toContain(`home/password: not established: step 1 (fill) failed: ${FILL_PASSWORD_REFUSED}`);
  });

  it("keeps fill values as written in the sample copy only (8.7, qx055), and nowhere else", () => {
    const home = run.sample.pages.find((p) => p.id === "home");
    const fills = (home?.states ?? []).flatMap((s) => s.steps).filter((s) => "fill" in s);
    expect(fills).toEqual([{ fill: { locator: "#nom", value: FILL_MARKER } }, { fill: { locator: "#pw", value: PASSWORD_MARKER } }]);
    const { sample: _sample, ...rest } = run;
    const outside = JSON.stringify(rest);
    for (const marker of [FILL_MARKER, PASSWORD_MARKER, "qx070", "qx075"]) {
      expect(outside.includes(marker), marker).toBe(false);
      expect(result.messages.join("\n").includes(marker), marker).toBe(false);
    }
  });
});
