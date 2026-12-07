/**
 * M3 step 4: text the tool types with `fill` stays in the sample copy, as
 * written (spec 8.7, design qx055), and reaches no other output.
 *
 * The real CLI is spawned (Node strip-only mode) with every provider, on a
 * synthetic local fixture, with its own temporary folder. Distinct markers
 * are typed into a field (whose value the page also reflects into its own
 * attributes), a textarea, a contenteditable box, an input in an open shadow
 * root, a `designMode` document in a frame, and a CSS
 * `-webkit-user-modify: read-write` box (which `fill` cannot type into). Each
 * marker is then searched, as UTF-8 and as UTF-16, in stdout, stderr, every
 * file of the run folder and every file left in the child's temporary folder.
 */
import { spawn } from "node:child_process";
import { mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { serveFixture } from "../../src/engine/testing/index.ts";
import type { FixtureServer } from "../../src/engine/testing/index.ts";
import { RunFileSchema } from "../../src/schema/index.ts";
import type { RunFile } from "../../src/schema/index.ts";

const ROOT = join(import.meta.dirname, "..", "..");
const MAIN = join(ROOT, "src", "cli", "main.ts");

const MARKERS = {
  input: "qx090-typed-in-input",
  textarea: "qx091-typed-in-textarea",
  editable: "qx092-typed-in-editable",
  shadow: "qx093-typed-in-shadow",
  designMode: "qx094-typed-in-designmode",
  cssBox: "qx095-typed-in-css-box",
} as const;
const PREFIXES = ["qx090", "qx091", "qx092", "qx093", "qx094", "qx095"];

const SITE = {
  "index.html": `<!doctype html><html lang="fr"><title>Saisie</title><main>
  <h1>Saisie</h1>
  <input id="name">
  <textarea id="comment"></textarea>
  <div id="editable" contenteditable="true"></div>
  <div id="host"></div>
  <iframe id="dm" title="Éditeur" src="editor.html"></iframe>
  <div id="cssbox" style="-webkit-user-modify: read-write">boîte</div>
  <button id="done-btn">Terminer</button>
  <p id="done" hidden>Terminé</p>
</main>
<script>
  const name = document.getElementById("name");
  // The page reflects the typed value into the field's own attributes (design 2.1).
  name.addEventListener("input", () => { name.setAttribute("value", name.value); name.title = name.value; });
  const root = document.getElementById("host").attachShadow({ mode: "open" });
  root.innerHTML = '<input id="inner">';
  document.getElementById("done-btn").addEventListener("click", () => { document.getElementById("done").hidden = false; });
</script></html>`,
  "editor.html": `<!doctype html><html lang="fr"><title>Éditeur</title><body><p>Éditeur</p>
<script>document.designMode = "on";</script></body></html>`,
};

let server: FixtureServer;
let work: string;
let childTmp: string;
let outDir: string;
let stdout = "";
let stderr = "";
let status: number | null = null;
let run: RunFile;

function spawnCli(args: string[], env: NodeJS.ProcessEnv): Promise<number | null> {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [MAIN, ...args], { cwd: ROOT, env, stdio: ["ignore", "pipe", "pipe"] });
    child.stdout.setEncoding("utf8").on("data", (d: string) => (stdout += d));
    child.stderr.setEncoding("utf8").on("data", (d: string) => (stderr += d));
    child.on("error", reject);
    child.on("close", (code) => resolve(code));
  });
}

/** Every file under `dir`, recursively. */
function filesUnder(dir: string): string[] {
  const out: string[] = [];
  const walk = (d: string): void => {
    let entries;
    try {
      entries = readdirSync(d, { withFileTypes: true });
    } catch {
      return;
    }
    for (const e of entries) {
      const p = join(d, e.name);
      if (e.isDirectory()) walk(p);
      else if (e.isFile()) out.push(p);
    }
  };
  walk(dir);
  return out;
}

/** Whether `needle` occurs in `bytes`, as UTF-8 or UTF-16LE. */
function contains(bytes: Buffer, needle: string): boolean {
  return bytes.includes(Buffer.from(needle, "utf8")) || bytes.includes(Buffer.from(needle, "utf16le"));
}

beforeAll(async () => {
  server = await serveFixture(SITE);
  work = mkdtempSync(join(tmpdir(), "rgaa-fill-"));
  childTmp = mkdtempSync(join(tmpdir(), "rgaa-fill-tmp-"));
  outDir = join(work, "out");
  const sample = {
    project: { name: "Fill fixture", ruleset: "rgaa-4.1.2" },
    pages: [
      {
        id: "form",
        url: server.url("index.html"),
        kinds: ["home"],
        states: [
          {
            id: "typed",
            steps: [
              { fill: { locator: "#name", value: MARKERS.input } },
              { fill: { locator: "#comment", value: MARKERS.textarea } },
              { fill: { locator: "#editable", value: MARKERS.editable } },
              { fill: { locator: "#inner", value: MARKERS.shadow } },
              { fill: { locator: "#dm >> internal:control=enter-frame >> body", value: MARKERS.designMode } },
              { click: "#done-btn" },
            ],
            expect: { visible: "#done" },
          },
          {
            id: "css-box",
            steps: [{ fill: { locator: "#cssbox", value: MARKERS.cssBox } }],
            expect: { visible: "#done" },
          },
        ],
      },
    ],
  };
  const samplePath = join(work, "sample.json");
  writeFileSync(samplePath, JSON.stringify(sample, null, 2));
  status = await spawnCli(["audit", samplePath, "--out", outDir], { ...process.env, TMPDIR: childTmp, TMP: childTmp, TEMP: childTmp });
  run = JSON.parse(readFileSync(join(outDir, "run.json"), "utf8")) as RunFile;
}, 240_000);

afterAll(async () => {
  await server.close();
  // Either folder may be unset if beforeAll failed early.
  for (const d of [work, childTmp]) if (d !== undefined) rmSync(d, { recursive: true, force: true });
});

describe("fill values in every output channel", () => {
  it("runs the audit with every provider and establishes the typed state", () => {
    expect(status).toBe(3);
    const parsed = RunFileSchema.safeParse(run);
    expect(parsed.success ? [] : parsed.error.issues).toEqual([]);
    const typed = run.targets.find((t) => t.targetId === "form/typed");
    expect(typed?.established).toBe(true);
    expect(typed?.steps.map((s) => [s.action, s.ok])).toEqual([
      ["fill", true],
      ["fill", true],
      ["fill", true],
      ["fill", true],
      ["fill", true],
      ["click", true],
    ]);
    const box = run.targets.find((t) => t.targetId === "form/css-box");
    expect(box?.steps).toEqual([{ action: "fill", ok: false, error: "the element cannot be filled" }]);
    expect(stdout).toContain("form/css-box: not established: step 1 (fill) failed: the element cannot be filled");
  });

  it("examines the typed state: checks report the typed elements, with protected pieces withheld", () => {
    const evidence = run.observations.filter((o) => o.targetId === "form/typed").flatMap((o) => o.evidence);
    expect(evidence.length).toBeGreaterThan(0);
    expect(evidence.some((e) => (e.snippet ?? "").includes("[redacted]") && (e.redactions ?? 0) > 0)).toBe(true);
  });

  it("keeps each fill value as written in the sample copy (spec 8.7, design qx055)", () => {
    const sampleCopy = Buffer.from(JSON.stringify(run.sample), "utf8");
    for (const marker of Object.values(MARKERS)) expect(contains(sampleCopy, marker), marker).toBe(true);
  });

  it("finds no marker anywhere else: stdout, stderr, the run file outside the sample copy, other run-folder files, the temporary folder", () => {
    const runJson = join(outDir, "run.json");
    const { sample: _sample, ...outsideSample } = JSON.parse(readFileSync(runJson, "utf8")) as RunFile;
    // The run file's raw bytes, with the sample copy removed: the only place a fill value may appear.
    const raw = readFileSync(runJson, "utf8");
    const sampleText = JSON.stringify(run.sample, null, 2).split("\n").join("\n  ");
    const rawWithoutSample = raw.replace(sampleText, "");
    expect(rawWithoutSample.length).toBeLessThan(raw.length);
    const channels: Array<[string, Buffer]> = [
      ["stdout", Buffer.from(stdout, "utf8")],
      ["stderr", Buffer.from(stderr, "utf8")],
      ["run file outside the sample copy (parsed)", Buffer.from(JSON.stringify(outsideSample), "utf8")],
      ["run file outside the sample copy (raw bytes)", Buffer.from(rawWithoutSample, "utf8")],
      ...filesUnder(outDir)
        .filter((p) => p !== runJson)
        .map((p): [string, Buffer] => [`run folder: ${p.slice(outDir.length)}`, readFileSync(p)]),
      ...filesUnder(childTmp)
        .filter((p) => statSync(p).size < 50_000_000)
        .map((p): [string, Buffer] => [`temporary folder: ${p.slice(childTmp.length)}`, readFileSync(p)]),
    ];
    expect(channels.length).toBeGreaterThan(3);
    const hits: string[] = [];
    for (const [where, bytes] of channels) {
      for (const needle of [...Object.values(MARKERS), ...PREFIXES]) if (contains(bytes, needle)) hits.push(`${needle} in ${where}`);
    }
    // Diagnostics name the marker and the place, never the surrounding bytes.
    expect(hits).toEqual([]);
  });
});
