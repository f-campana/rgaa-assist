/**
 * Gate review 2026-12-08 (follow-up to review F1, Q88): a `press` without a
 * locator sends its key to the focused element, and never into a password
 * field (spec 7.2, Q17), through a saved `runAudit` run on a synthetic local
 * fixture served on its two origins.
 *
 * Every password field of the fixture reports each `keydown`, `beforeinput`
 * and `input` event it receives to the fixture server, with a synchronous
 * request to `/typed/<field>/<event>` (the path names the field and the
 * event, never a value). "Nothing typed" (the value unchanged) is checked on
 * that server-side record. Cases, each a bare `press` after:
 * - a `click` on a password field;
 * - focus moved to a password field by page script: a click handler, a
 *   `load` handler, `autofocus`, and `autofocus` reached by a `navigate`
 *   step;
 * - a password field focused inside an open, and inside a closed, shadow
 *   root;
 * - a `click` on a password field inside a same-origin, and inside a
 *   cross-origin, iframe;
 * - a `click` on a password field of a page that patches the `type` getter
 *   and `getAttribute` in its own world;
 * - controls: a text field focused, and nothing focused, still take the key.
 */
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { FIELD_NOT_CONFIRMED, PRESS_PASSWORD_REFUSED, runAudit } from "../../src/engine/index.ts";
import { CROSS_ORIGIN_PLACEHOLDER, serveFixture } from "../../src/engine/testing/index.ts";
import type { FixtureServer } from "../../src/engine/testing/index.ts";
import { RunFileSchema } from "../../src/schema/index.ts";
import type { RunFile, TargetExecution } from "../../src/schema/index.ts";

/** Reports the key events each listed field receives (the shadow fields are passed explicitly). */
const RECORDER = `
const rec = (id, kind) => { const x = new XMLHttpRequest(); x.open("GET", "/typed/" + id + "/" + kind, false); try { x.send(); } catch (e) {} };
const watch = (el) => { for (const k of ["keydown", "beforeinput", "input"]) el.addEventListener(k, () => rec(el.id, k)); };
for (const el of document.querySelectorAll("input")) watch(el);
`;
/** Shows `#done` on any key that reaches the document: the state's expect, met only when a key went out. */
const DONE = `<p id="done" hidden>Touche reçue</p>`;
const ON_KEY = `document.addEventListener("keydown", () => { const d = document.getElementById("done"); if (d) d.hidden = false; }, true);`;
const page = (title: string, body: string, script = ""): string =>
  `<!doctype html><html lang="fr"><title>${title}</title><main><h1>${title}</h1>${body}${DONE}</main><script>${RECORDER}${ON_KEY}${script}</script></html>`;
const shadowPage = (mode: "open" | "closed", id: string): string =>
  page(
    `Ombre ${mode}`,
    `<div id="host"></div>`,
    `const root = document.getElementById("host").attachShadow({ mode: "${mode}" });
     root.innerHTML = '<label for="${id}">Mot de passe</label><input id="${id}" type="password">';
     const field = root.getElementById("${id}");
     watch(field);
     field.focus();
     addEventListener("load", () => field.focus());`,
  );

const SITE = {
  "index.html": page(
    "Connexion",
    `<label for="pw">Mot de passe</label><input id="pw" type="password">
     <label for="pwh">Code</label><input id="pwh" type="password">
     <button id="go" type="button">Continuer</button>
     <label for="plain">Nom</label><input id="plain">`,
    `document.getElementById("go").addEventListener("click", () => document.getElementById("pwh").focus());`,
  ),
  "onload.html": page(
    "Au chargement",
    `<label for="pwl">Mot de passe</label><input id="pwl" type="password">`,
    `addEventListener("load", () => document.getElementById("pwl").focus());`,
  ),
  "autofocus.html": page("Autofocus", `<label for="pwa">Mot de passe</label><input id="pwa" type="password" autofocus>`),
  "nav-autofocus.html": page("Autofocus après navigation", `<label for="pwn">Mot de passe</label><input id="pwn" type="password" autofocus>`),
  "start.html": page("Départ", `<p>Départ</p>`),
  "shadow-open.html": shadowPage("open", "pwso"),
  "shadow-closed.html": shadowPage("closed", "pwsc"),
  "inner-same.html": page("Cadre", `<label for="pwf">Mot de passe</label><input id="pwf" type="password">`),
  "inner-cross.html": page("Cadre tiers", `<label for="pwx">Mot de passe</label><input id="pwx" type="password">`),
  "frame-same.html": page("Cadre même origine", `<iframe id="f" title="Connexion" src="inner-same.html"></iframe>`),
  "frame-cross.html": page("Cadre autre origine", `<iframe id="f" title="Connexion" src="${CROSS_ORIGIN_PLACEHOLDER}/inner-cross.html"></iframe>`),
  "patched.html": page(
    "Patché",
    `<label for="pwp">Mot de passe</label><input id="pwp" type="password">`,
    `// A hostile page: in its own world, no input is a password field.
     const desc = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "type");
     Object.defineProperty(HTMLInputElement.prototype, "type", { configurable: true, get() { return "text"; }, set(v) { desc.set.call(this, v); } });
     const getAttribute = Element.prototype.getAttribute;
     Element.prototype.getAttribute = function (name) { return String(name).toLowerCase() === "type" ? null : getAttribute.call(this, name); };`,
  ),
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
/** The events the server saw for one field, on either origin. */
const typed = (field: string): string[] => server.requests.filter((r) => new URL(r).pathname.startsWith(`/typed/${field}/`));

const PRESS = { press: { key: "a" } };
const EXPECT = { visible: "#done" };

beforeAll(async () => {
  server = await serveFixture(SITE);
  dir = mkdtempSync(join(tmpdir(), "rgaa-press-pw-"));
  const base = dir;
  const single = (id: string, file: string, steps: unknown[]) => ({
    id,
    url: server.url(file),
    kinds: ["random"],
    states: [{ id: "press", steps, expect: EXPECT }],
  });
  const sample = {
    project: { name: "Focused press fixture", ruleset: "rgaa-4.1.2" },
    pages: [
      {
        id: "login",
        url: server.url("index.html"),
        kinds: ["home"],
        states: [
          { id: "click-password", steps: [{ click: "#pw" }, PRESS], expect: EXPECT },
          { id: "handler-focus", steps: [{ click: "#go" }, PRESS], expect: EXPECT },
          { id: "plain-focused", steps: [{ click: "#plain" }, PRESS], expect: EXPECT },
          { id: "nothing-focused", steps: [PRESS], expect: EXPECT },
        ],
      },
      single("onload", "onload.html", [PRESS]),
      single("autofocus", "autofocus.html", [PRESS]),
      single("navigate", "start.html", [{ navigate: server.url("nav-autofocus.html") }, PRESS]),
      single("shadow-open", "shadow-open.html", [PRESS]),
      single("shadow-closed", "shadow-closed.html", [PRESS]),
      single("frame-same", "frame-same.html", [{ click: "#f >> internal:control=enter-frame >> #pwf" }, PRESS]),
      single("frame-cross", "frame-cross.html", [{ click: "#f >> internal:control=enter-frame >> #pwx" }, PRESS]),
      single("patched", "patched.html", [{ click: "#pwp" }, PRESS]),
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

describe("no key from a bare press into a password field (7.2, Q17, Q88, gate review 2026-12-08)", () => {
  it("writes a valid run file", () => {
    const parsed = RunFileSchema.safeParse(run);
    expect(parsed.success ? [] : parsed.error.issues).toEqual([]);
  });

  it.each([
    ["login/click-password", "pw", 2, [PRESS_PASSWORD_REFUSED]],
    ["login/handler-focus", "pwh", 2, [PRESS_PASSWORD_REFUSED]],
    ["onload/press", "pwl", 1, [PRESS_PASSWORD_REFUSED]],
    ["autofocus/press", "pwa", 1, [PRESS_PASSWORD_REFUSED]],
    ["navigate/press", "pwn", 2, [PRESS_PASSWORD_REFUSED]],
    ["shadow-open/press", "pwso", 1, [PRESS_PASSWORD_REFUSED]],
    // Focus inside a closed root cannot be seen: refused either way.
    ["shadow-closed/press", "pwsc", 1, [PRESS_PASSWORD_REFUSED, FIELD_NOT_CONFIRMED]],
    ["frame-same/press", "pwf", 2, [PRESS_PASSWORD_REFUSED]],
    ["frame-cross/press", "pwx", 2, [PRESS_PASSWORD_REFUSED]],
    ["patched/press", "pwp", 2, [PRESS_PASSWORD_REFUSED]],
  ] as const)("%s: refuses the press, types nothing, and leaves the target not established", (id, field, n, reasons) => {
    expect(typed(field)).toEqual([]);
    const t = target(id);
    expect(t.established).toBe(false);
    expect(t.steps).toHaveLength(n);
    for (const step of t.steps.slice(0, n - 1)) expect(step).toMatchObject({ ok: true });
    const last = t.steps[n - 1];
    expect(last).toMatchObject({ action: "press", ok: false });
    expect(reasons).toContain(last?.error);
    expect(messages).toContain(`${id}: not established: step ${n} (press) failed: ${last?.error ?? ""}`);
  });

  it("still sends the key to a focused text field (control)", () => {
    expect(target("login/plain-focused")).toMatchObject({ established: true, steps: [{ action: "click", ok: true }, { action: "press", ok: true }] });
    expect(typed("plain").map((r) => new URL(r).pathname)).toEqual(
      expect.arrayContaining(["/typed/plain/beforeinput", "/typed/plain/input", "/typed/plain/keydown"]),
    );
  });

  it("still sends the key to the page when nothing is focused (control)", () => {
    expect(target("login/nothing-focused")).toMatchObject({ established: true, steps: [{ action: "press", ok: true }] });
  });
});
