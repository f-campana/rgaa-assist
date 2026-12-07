/**
 * Review F1 (steps 4 and 5): `fill`, and `press` with a locator, never type
 * into a password field (spec 7.2, Q17), through a saved `runAudit` run on a
 * synthetic local fixture.
 *
 * Every field of the fixture reports each `keydown`, `beforeinput` and
 * `input` event it receives to the fixture server, with a synchronous
 * request to `/typed/<field>/<event>` (the path names the field and the
 * event, never the value). "Nothing typed" is checked on that server-side
 * record. Cases:
 * - `fill` through `label[for=pw]` (Playwright retargets to the control);
 * - `fill` through the text of a label that wraps a password input;
 * - `fill` on a field that becomes a password field when it gets focus;
 * - `fill` on a password field of a page that patches the `type` getter and
 *   `getAttribute` in its own world;
 * - `press` with a locator on a password field;
 * - controls: `fill` and `press` on a plain text field still type.
 */
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { FILL_PASSWORD_REFUSED, PRESS_PASSWORD_REFUSED, runAudit } from "../../src/engine/index.ts";
import { serveFixture } from "../../src/engine/testing/index.ts";
import type { FixtureServer } from "../../src/engine/testing/index.ts";
import { RunFileSchema } from "../../src/schema/index.ts";
import type { RunFile, TargetExecution } from "../../src/schema/index.ts";

// Synthetic values: they must never be typed into a password field.
const MARKER = "qx130-never-typed";
const PLAIN = "qx131-plain";

const RECORDER = `
const rec = (id, kind) => { const x = new XMLHttpRequest(); x.open("GET", "/typed/" + id + "/" + kind, false); try { x.send(); } catch (e) {} };
for (const el of document.querySelectorAll("input")) for (const k of ["keydown", "beforeinput", "input"]) el.addEventListener(k, () => rec(el.id, k));
`;

const SITE = {
  "index.html": `<!doctype html><html lang="fr"><title>Connexion</title><main>
  <h1>Connexion</h1>
  <label for="pw">Mot de passe</label><input id="pw" type="password">
  <label>Code secret <input id="pw2" type="password"></label>
  <label for="flip">Identifiant</label><input id="flip">
  <label for="pw3">PIN</label><input id="pw3" type="password">
  <label for="plain">Nom</label><input id="plain">
  <p id="done" hidden>Saisi</p>
</main>
<script>${RECORDER}
  // Some login forms turn a field into a password field when it gets focus.
  document.getElementById("flip").addEventListener("focus", (e) => { e.target.type = "password"; });
  document.getElementById("plain").addEventListener("input", () => { document.getElementById("done").hidden = false; });
</script></html>`,
  "patched.html": `<!doctype html><html lang="fr"><title>Patché</title><main>
  <h1>Patché</h1>
  <label for="pwp">Mot de passe</label><input id="pwp" type="password">
  <p id="done" hidden>Saisi</p>
</main>
<script>${RECORDER}
  // A hostile page: in its own world, no input is a password field.
  const desc = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "type");
  Object.defineProperty(HTMLInputElement.prototype, "type", { configurable: true, get() { return "text"; }, set(v) { desc.set.call(this, v); } });
  const getAttribute = Element.prototype.getAttribute;
  Element.prototype.getAttribute = function (name) { return String(name).toLowerCase() === "type" ? null : getAttribute.call(this, name); };
</script></html>`,
};

let server: FixtureServer;
let dir: string | undefined;
let run: RunFile;
let messages: string[];

const target = (id: string): TargetExecution => {
  const t = run.targets.find((x) => x.targetId === id);
  if (t === undefined) throw new Error(`no target ${id}`);
  return t;
};
/** The events the server saw for one field. */
const typed = (field: string): string[] => server.requests.filter((r) => new URL(r).pathname.startsWith(`/typed/${field}/`));

beforeAll(async () => {
  server = await serveFixture(SITE);
  dir = mkdtempSync(join(tmpdir(), "rgaa-fill-pw-"));
  const base = dir;
  const fill = (locator: string, value = MARKER) => ({ fill: { locator, value } });
  const sample = {
    project: { name: "Password fixture", ruleset: "rgaa-4.1.2" },
    pages: [
      {
        id: "login",
        url: server.url("index.html"),
        kinds: ["home"],
        states: [
          { id: "via-label", steps: [fill("label[for=pw]")], expect: { visible: "#done" } },
          { id: "via-wrapping-label", steps: [fill("text=Code secret")], expect: { visible: "#done" } },
          { id: "flip-on-focus", steps: [fill("#flip")], expect: { visible: "#done" } },
          { id: "press-password", steps: [{ press: { locator: "#pw3", key: "a" } }], expect: { visible: "#done" } },
          { id: "plain-fill", steps: [fill("#plain", PLAIN)], expect: { visible: "#done" } },
          { id: "plain-press", steps: [{ press: { locator: "#plain", key: "a" } }], expect: { visible: "#done" } },
        ],
      },
      {
        id: "patched",
        url: server.url("patched.html"),
        kinds: ["contact"],
        states: [{ id: "direct", steps: [fill("#pwp")], expect: { visible: "#done" } }],
      },
    ],
  };
  const samplePath = join(base, "sample.json");
  writeFileSync(samplePath, JSON.stringify(sample, null, 2));
  const result = await runAudit({ samplePath, outDir: join(base, "out"), providers: [], timeouts: { settle: 300, step: 2_000, expect: 1_000 } });
  messages = result.messages;
  run = JSON.parse(readFileSync(result.runFilePath ?? "", "utf8")) as RunFile;
}, 180_000);

afterAll(async () => {
  await server.close();
  if (dir !== undefined) rmSync(dir, { recursive: true, force: true });
});

describe("no typing into a password field (7.2, Q17, review F1)", () => {
  it("writes a valid run file", () => {
    const parsed = RunFileSchema.safeParse(run);
    expect(parsed.success ? [] : parsed.error.issues).toEqual([]);
  });

  it.each([
    ["login/via-label", "pw"],
    ["login/via-wrapping-label", "pw2"],
    ["login/flip-on-focus", "flip"],
    ["patched/direct", "pwp"],
  ])("%s: refuses the fill, types nothing, and leaves the target not established", (id, field) => {
    expect(typed(field)).toEqual([]);
    expect(target(id)).toMatchObject({ established: false, steps: [{ action: "fill", ok: false, error: FILL_PASSWORD_REFUSED }] });
    expect(messages).toContain(`${id}: not established: step 1 (fill) failed: ${FILL_PASSWORD_REFUSED}`);
  });

  it("refuses a press on a password field and types nothing", () => {
    expect(typed("pw3")).toEqual([]);
    expect(target("login/press-password")).toMatchObject({
      established: false,
      steps: [{ action: "press", ok: false, error: PRESS_PASSWORD_REFUSED }],
    });
  });

  it("still fills and presses into a plain text field (control)", () => {
    expect(target("login/plain-fill")).toMatchObject({ established: true, steps: [{ action: "fill", ok: true }] });
    expect(target("login/plain-press")).toMatchObject({ established: true, steps: [{ action: "press", ok: true }] });
    expect(typed("plain").map((r) => new URL(r).pathname)).toEqual(
      expect.arrayContaining(["/typed/plain/beforeinput", "/typed/plain/input", "/typed/plain/keydown"]),
    );
  });

  it("keeps the values out of the run file outside the sample copy and out of the messages", () => {
    const { sample: _sample, ...rest } = run;
    for (const marker of [MARKER, PLAIN, "qx130", "qx131"]) {
      expect(JSON.stringify(rest).includes(marker), marker).toBe(false);
      expect(messages.join("\n").includes(marker), marker).toBe(false);
    }
  });
});
