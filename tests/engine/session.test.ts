/**
 * M3 step 5: the saved session (spec 7.1, 7.4, 8.7; privacy design C7, 4.9
 * and section 5), through the real `runAudit` and the CLI.
 *
 * Synthetic only: the storage-state files are written here, in a temporary
 * folder, and point at a local server that accepts one invented cookie. No
 * real saved session is read.
 */
import { createHash } from "node:crypto";
import { chmodSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import type { IncomingMessage, Server, ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { CheckProvider } from "../../src/checks/types.ts";
import { runCli } from "../../src/cli/main.ts";
import { SESSION_NOT_JSON, SESSION_NOT_LOADED, SESSION_WRONG_SHAPE, runAudit } from "../../src/engine/index.ts";
import { RunFileSchema } from "../../src/schema/index.ts";
import type { RunFile } from "../../src/schema/index.ts";

// ---------------------------------------------------------------------------
// Markers. Each is distinct, so a hit names its source.
// ---------------------------------------------------------------------------

const M = {
  /** The valid cookie's value: the server's accepted session. */
  sid: "qx5sidvalidcookievalue",
  /** The cookie's name. */
  cookieName: "qx5cookiename",
  /** A localStorage value. */
  storage: "qx5localstoragevalue",
  /** An expired session's cookie value: the server rejects it. */
  expired: "qx5expiredcookievalue",
  /** A rotated value the server sets in answer: it must never reach the file. */
  rotated: "qx5rotatedcookievalue",
  /** The temporary folder holding the inputs: a path segment the user did not write. */
  folder: "qx5folderbeyondpath",
  /** Text the login page shows: nothing is examined there. */
  login: "qx5loginpagetext",
  /** Error-file markers. */
  unreadable: "qx5unreadablecontent",
  badJson: "qx5badjsoncontent",
  badJsonCookie: "qx5badjsoncookievalue",
  shapeKey: "qx5shapetopkey",
  shapeCookie: "qx5shapecookievalue",
  shapeOrigin: "qx5shapeorigin",
  refusedName: "qx5refusedcookiename",
  refusedValue: "qx5refusedcookievalue",
} as const;

// ---------------------------------------------------------------------------
// A local server that checks the cookie.
// ---------------------------------------------------------------------------

interface Seen {
  path: string;
  /** The request carried the accepted session cookie. */
  session: boolean;
  /** The request carried any cookie at all. */
  anyCookie: boolean;
}

function cookieOf(req: IncomingMessage): string | undefined {
  const header = req.headers.cookie ?? "";
  for (const part of header.split(";")) {
    const [k, v] = part.trim().split("=");
    if (k === M.cookieName) return v;
  }
  return undefined;
}

const html = (title: string, body: string): string =>
  `<!doctype html><html lang="fr"><head><title>${title}</title></head><body><main>${body}</main></body></html>`;

function handle(seen: Seen[]) {
  return (req: IncomingMessage, res: ServerResponse): void => {
    const path = new URL(req.url ?? "/", "http://x").pathname;
    const session = cookieOf(req) === M.sid;
    seen.push({ path, session, anyCookie: (req.headers.cookie ?? "") !== "" });
    const send = (status: number, body: string, headers: Record<string, string> = {}): void => {
      res.writeHead(status, { "content-type": "text/html; charset=utf-8", ...headers });
      res.end(body);
    };
    if (path === "/account") {
      if (!session) {
        send(302, "", { location: "/login" });
        return;
      }
      // Rotates the session on every answer: the file must stay as it was.
      send(
        200,
        html(
          "Mon compte",
          `<h1 id="account">Mon compte</h1>
           <script>if (localStorage.getItem("pref") === "${M.storage}") document.querySelector("main").insertAdjacentHTML("beforeend", '<p id="storage-ok">Préférences</p>');</script>`,
        ),
        { "set-cookie": `${M.cookieName}=${M.rotated}; Path=/; HttpOnly` },
      );
      return;
    }
    if (path === "/login") {
      send(200, html("Connexion", `<h1 id="login">Connexion</h1><p>${M.login}</p>`));
      return;
    }
    if (path === "/public") {
      send(200, html("Accueil", session ? `<h1>Accueil</h1><p id="greeting">Bonjour</p>` : `<h1>Accueil</h1><p>Bienvenue</p>`));
      return;
    }
    send(404, html("Introuvable", "<p>Introuvable</p>"));
  };
}

// ---------------------------------------------------------------------------
// Storage-state files and samples
// ---------------------------------------------------------------------------

function storageState(cookieValue: string, overrides: Record<string, unknown> = {}): unknown {
  return {
    cookies: [
      {
        name: M.cookieName,
        value: cookieValue,
        domain: "127.0.0.1",
        path: "/",
        expires: Math.floor(Date.now() / 1000) + 3600,
        httpOnly: true,
        secure: false,
        sameSite: "Lax",
        ...overrides,
      },
    ],
    origins: [{ origin, localStorage: [{ name: "pref", value: M.storage }] }],
  };
}

/** A provider that examines nothing: the tests are about establishing targets. */
const quiet: CheckProvider = {
  name: "custom/quiet",
  checks: [{ id: "custom/8-5-page-title-present", version: "0.0.1-stub", defaultOptions: {} }],
  run: async () => new Map(),
};

let server: Server;
let origin: string;
const seen: Seen[] = [];
/** Inputs: the samples and the storage-state files. Excluded from the temp search, which looks for leaks. */
let inputs: string;
/** Outputs: one run folder per test. */
let outputs: string;

beforeAll(async () => {
  server = createServer(handle(seen));
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  inputs = mkdtempSync(join(tmpdir(), `rgaa-session-${M.folder}-`));
  mkdirSync(join(inputs, "auth"));
  outputs = mkdtempSync(join(tmpdir(), "rgaa-session-out-"));
});

afterAll(async () => {
  // Let the test folder be cleaned up whatever its modes.
  for (const name of readdirSync(join(inputs, "auth"))) chmodSync(join(inputs, "auth", name), 0o600);
  await new Promise<void>((resolve) => server.close(() => resolve()));
  rmSync(inputs, { recursive: true, force: true });
  rmSync(outputs, { recursive: true, force: true });
});

function writeInput(name: string, content: string | unknown): string {
  const p = join(inputs, name);
  writeFileSync(p, typeof content === "string" ? content : JSON.stringify(content, null, 2));
  return p;
}

/** A sample whose `session.storageState` is written relative to the sample's folder. */
function sample(name: string, statePath: string, pages: unknown[]): string {
  return writeInput(`${name}.json`, {
    project: { name: "Session fixture", ruleset: "rgaa-4.1.2" },
    session: { storageState: statePath },
    pages,
  });
}

const accountPage = () => ({
  id: "account",
  url: `${origin}/account`,
  kinds: ["service"],
  authenticated: true,
  expect: { url: `${origin}/account`, visible: "#storage-ok" },
});

// ---------------------------------------------------------------------------
// Searching every output for markers
// ---------------------------------------------------------------------------

function filesUnder(root: string): string[] {
  const out: string[] = [];
  const visit = (p: string): void => {
    let st;
    try {
      st = lstatSync(p);
    } catch {
      return; // removed meanwhile (another test's temporary folder)
    }
    out.push(p);
    if (st.isDirectory()) {
      let names: string[] = [];
      try {
        names = readdirSync(p);
      } catch {
        return;
      }
      for (const n of names) visit(join(p, n));
    }
  };
  visit(root);
  return out;
}

/** Every marker found, with where: in a text, a file name, or a file's bytes. */
function findMarkers(markers: readonly string[], texts: Record<string, string>, roots: readonly string[]): string[] {
  const hits: string[] = [];
  for (const [where, text] of Object.entries(texts)) {
    for (const m of markers) if (text.includes(m)) hits.push(`${m} in ${where}`);
  }
  for (const root of roots) {
    for (const file of filesUnder(root)) {
      for (const m of markers) if (file.includes(m)) hits.push(`${m} in the name ${file}`);
      let bytes: Buffer;
      try {
        const st = statSync(file);
        if (!st.isFile() || st.size > 50 * 1024 * 1024) continue;
        bytes = readFileSync(file);
      } catch {
        continue;
      }
      const latin1 = bytes.toString("latin1");
      const utf16 = bytes.toString("utf16le");
      for (const m of markers) if (latin1.includes(m) || utf16.includes(m)) hits.push(`${m} in ${file}`);
    }
  }
  return hits;
}

function tmpEntries(): Set<string> {
  return new Set(readdirSync(tmpdir()));
}

/** Temporary entries created since `before`, apart from the inputs folder. */
function newTmp(before: Set<string>): string[] {
  return [...tmpEntries()].filter((n) => !before.has(n)).map((n) => join(tmpdir(), n)).filter((p) => p !== inputs);
}

async function cli(...argv: string[]): Promise<{ code: number; out: string; err: string }> {
  const out: string[] = [];
  const err: string[] = [];
  const code = await runCli(argv, { out: (t) => out.push(t), err: (t) => err.push(t) });
  return { code, out: out.join("\n"), err: err.join("\n") };
}

const ALL_MARKERS = Object.values(M);

// ---------------------------------------------------------------------------
// The session loaded
// ---------------------------------------------------------------------------

describe("a valid saved session", () => {
  let result: Awaited<ReturnType<typeof runAudit>>;
  let run: RunFile;
  let statePath: string;
  let stateHash: string;
  let stateMtime: number;
  let tmpBefore: Set<string>;
  let out: string;

  beforeAll(async () => {
    statePath = writeInput("auth/state.json", storageState(M.sid));
    stateHash = createHash("sha256").update(readFileSync(statePath)).digest("hex");
    stateMtime = statSync(statePath).mtimeMs;
    const samplePath = sample("valid", "./auth/state.json", [
      accountPage(),
      // Case 10.2: a public page examined with the saved session.
      { id: "public", url: `${origin}/public`, kinds: ["home"], authenticated: true, expect: { visible: "#greeting" } },
      // The same address without the session: examined as a logged-out visitor.
      { id: "anon", url: `${origin}/public`, kinds: ["contact"] },
    ]);
    out = join(outputs, "valid");
    seen.length = 0;
    tmpBefore = tmpEntries();
    result = await runAudit({ samplePath, outDir: out, providers: [quiet], timeouts: { settle: 500, expect: 3_000 } });
    run = RunFileSchema.parse(JSON.parse(readFileSync(join(out, "run.json"), "utf8")));
  });

  it("reaches the authenticated page with the session, cookie and local storage included", () => {
    expect(result.exitCode).toBe(0);
    expect(run.targets.find((t) => t.targetId === "account/initial")).toMatchObject({
      sessionLoaded: true,
      established: true,
      effectiveUrl: `${origin}/account`,
      expect: { declared: true, met: true },
    });
    expect(seen.filter((s) => s.path === "/account").every((s) => s.session)).toBe(true);
  });

  it("examines a public page with the session, and the run file says so (case 10.2)", () => {
    expect(run.targets.find((t) => t.targetId === "public/initial")).toMatchObject({ sessionLoaded: true, established: true });
    expect(result.messages.some((m) => m.startsWith("public/initial: established;"))).toBe(true);
  });

  it("loads no session for a page not marked authenticated, even at the same address", () => {
    expect(run.targets.find((t) => t.targetId === "anon/initial")).toMatchObject({ sessionLoaded: false, established: true });
    const publicRequests = seen.filter((s) => s.path === "/public");
    expect(publicRequests.filter((s) => s.session)).toHaveLength(1);
    expect(publicRequests.filter((s) => !s.anyCookie)).toHaveLength(1);
  });

  it("never writes the file back, though the server rotated the session", () => {
    expect(createHash("sha256").update(readFileSync(statePath)).digest("hex")).toBe(stateHash);
    expect(statSync(statePath).mtimeMs).toBe(stateMtime);
    expect(readFileSync(statePath, "utf8")).not.toContain(M.rotated);
  });

  it("keeps the path as written in the sample copy, and no cookie, storage value or resolved path anywhere", () => {
    expect(run.sample.session).toEqual({ storageState: "./auth/state.json" });
    const hits = findMarkers(
      [M.sid, M.cookieName, M.storage, M.rotated, M.folder],
      { messages: result.messages.join("\n") },
      [out, ...newTmp(tmpBefore)],
    );
    expect(hits).toEqual([]);
  });
});

describe("an expired session (case 10.2)", () => {
  let result: Awaited<ReturnType<typeof runAudit>>;
  let run: RunFile;
  let out: string;
  let tmpBefore: Set<string>;

  beforeAll(async () => {
    writeInput("auth/expired.json", storageState(M.expired));
    const samplePath = sample("expired", "auth/expired.json", [accountPage()]);
    out = join(outputs, "expired");
    seen.length = 0;
    tmpBefore = tmpEntries();
    result = await runAudit({ samplePath, outDir: out, providers: [quiet], timeouts: { settle: 500, expect: 1_500 } });
    run = RunFileSchema.parse(JSON.parse(readFileSync(join(out, "run.json"), "utf8")));
  });

  it("loads the session, the server refuses it, and the login page is not examined in its place", () => {
    expect(seen.some((s) => s.path === "/account" && !s.session && s.anyCookie)).toBe(true);
    expect(result.exitCode).toBe(3);
    const target = run.targets.find((t) => t.targetId === "account/initial");
    expect(target).toMatchObject({
      sessionLoaded: true,
      established: false,
      effectiveUrl: `${origin}/login`,
      expect: { declared: true, metBeforeSteps: null, met: false },
    });
    expect(result.messages).toContain("account/initial: not established: the page's expect was not met within 1500 ms");
    expect(run.observations).toEqual([]);
  });

  it("gives not_tested, target_not_established, for every entry on the target", () => {
    const findings = run.findings.filter((f) => f.targetId === "account/initial");
    expect(findings.length).toBeGreaterThan(0);
    for (const f of findings) expect(f).toMatchObject({ status: "not_tested", reason: "target_not_established", complete: false });
    expect(run.statements.notCovered.targetsNotExamined).toEqual([{ targetId: "account/initial", reason: "target_not_established" }]);
  });

  it("leaves no cookie value and no login-page text in any output", () => {
    const hits = findMarkers(
      [M.expired, M.cookieName, M.storage, M.login, M.folder],
      { messages: result.messages.join("\n") },
      [out, ...newTmp(tmpBefore)],
    );
    expect(hits).toEqual([]);
  });
});

describe("a session Playwright refuses", () => {
  it("does not establish the target, with a fixed reason and nothing from the file", async () => {
    // Schema-valid, but Chromium refuses the cookie name.
    writeInput("auth/refused.json", storageState(M.refusedValue, { name: `a;${M.refusedName}` }));
    const samplePath = sample("refused", "auth/refused.json", [accountPage()]);
    const out = join(outputs, "refused");
    const tmpBefore = tmpEntries();
    const result = await runAudit({ samplePath, outDir: out, providers: [quiet], timeouts: { settle: 500, expect: 1_500 } });
    expect(result.exitCode).toBe(3);
    expect(result.messages).toContain(`account/initial: not established: ${SESSION_NOT_LOADED}`);
    const run = RunFileSchema.parse(JSON.parse(readFileSync(join(out, "run.json"), "utf8")));
    expect(run.targets[0]).toMatchObject({ sessionLoaded: false, established: false, steps: [] });
    expect(findMarkers([M.refusedName, M.refusedValue, M.storage, M.folder], { messages: result.messages.join("\n") }, [out, ...newTmp(tmpBefore)])).toEqual([]);
  });
});

// ---------------------------------------------------------------------------
// Files that cannot be used: invalid input, exit 2, path as written and a fixed reason
// ---------------------------------------------------------------------------

describe("a storage-state file that cannot be used", () => {
  const cases: { name: string; written: string; content?: string; mode?: number; message: string; markers: string[] }[] = [
    {
      name: "missing",
      written: "./auth/absent.json",
      message: `sample: session.storageState ("./auth/absent.json"): cannot read the file: ENOENT`,
      markers: [M.folder],
    },
    {
      name: "unreadable",
      written: "auth/unreadable.json",
      content: JSON.stringify(storageState(M.unreadable)).replace(M.cookieName, `${M.cookieName}${M.unreadable}`),
      mode: 0o000,
      message: `sample: session.storageState ("auth/unreadable.json"): cannot read the file: EACCES`,
      markers: [M.unreadable, M.cookieName, M.storage, M.folder],
    },
    {
      name: "invalid JSON",
      written: "auth/bad.json",
      // Truncated, with markers right where V8 quotes its excerpt.
      content: `{"cookies":[{"name":"${M.cookieName}","value":"${M.badJsonCookie}"}],"${M.badJson}": ${M.badJson}`,
      message: `sample: session.storageState ("auth/bad.json"): ${SESSION_NOT_JSON}`,
      markers: [M.badJson, M.badJsonCookie, M.cookieName, M.folder],
    },
    {
      name: "wrong shape",
      written: "auth/shape.json",
      content: JSON.stringify({
        cookies: [{ name: M.cookieName, value: M.shapeCookie, domain: "127.0.0.1", path: "/", sameSite: M.shapeCookie }],
        origins: [{ origin: M.shapeOrigin, localStorage: [{ name: M.shapeKey, value: 7 }] }],
        [M.shapeKey]: { [M.shapeKey]: M.shapeCookie },
      }),
      message: `sample: session.storageState ("auth/shape.json"): ${SESSION_WRONG_SHAPE}`,
      markers: [M.shapeKey, M.shapeCookie, M.shapeOrigin, M.cookieName, M.folder],
    },
  ];

  for (const c of cases) {
    it(`${c.name}: exit 2, a fixed message, nothing from the file in stdout, stderr, the run folder or temp`, async () => {
      if (c.content !== undefined) {
        const p = writeInput(c.written, c.content);
        if (c.mode !== undefined) chmodSync(p, c.mode);
      }
      const samplePath = sample(`error-${c.name.replace(/ /g, "-")}`, c.written, [accountPage()]);
      const out = join(outputs, `error-${c.name.replace(/ /g, "-")}`);
      const tmpBefore = tmpEntries();

      const direct = await runAudit({ samplePath, outDir: out, providers: [quiet] });
      expect(direct).toEqual({ exitCode: 2, messages: [c.message] });

      const r = await cli("audit", samplePath, "--out", out);
      expect(r.code).toBe(2);
      expect(r.err).toContain(c.message);
      expect(existsSync(out)).toBe(false);

      const hits = findMarkers(c.markers, { stdout: r.out, stderr: r.err, messages: direct.messages.join("\n") }, newTmp(tmpBefore));
      expect(hits).toEqual([]);
    });
  }

  // Review F3: the file is read only when a page is marked authenticated.
  it("a missing file is not read when no page is authenticated: no exit 2", async () => {
    const samplePath = sample("no-authenticated-page", "./auth/never-there.json", [{ id: "public", url: `${origin}/public`, kinds: ["home"] }]);
    const direct = await runAudit({ samplePath, outDir: join(outputs, "no-authenticated-page"), providers: [quiet] });
    // Exit 0: the one public page is established (HTTP 200) and the session file is never read.
    expect(direct.exitCode).toBe(0);
    expect(direct.messages.join("\n")).not.toContain("session.storageState");
  });

  it("the planted markers are really in the files (control)", () => {
    for (const [file, marker] of [
      ["auth/bad.json", M.badJson],
      ["auth/bad.json", M.badJsonCookie],
      ["auth/shape.json", M.shapeOrigin],
      ["auth/shape.json", M.shapeCookie],
    ] as const) {
      expect(readFileSync(join(inputs, file), "utf8")).toContain(marker);
    }
    // The search itself finds a marker where there is one.
    expect(findMarkers([M.shapeKey], {}, [join(inputs, "auth")]).length).toBeGreaterThan(0);
    expect(inputs).toContain(M.folder);
    expect(ALL_MARKERS.length).toBe(new Set(ALL_MARKERS).size);
  });
});
