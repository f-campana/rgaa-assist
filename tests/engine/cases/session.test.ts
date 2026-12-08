/**
 * Engine cases of spec 10.2, session group: a state that navigates to an
 * account page, as saved `runAudit` runs (7.4, 8.7).
 *
 * The other session case (a public page examined with the saved session) and
 * the expired session are held by tests/engine/session.test.ts, "a valid saved
 * session" and "an expired session".
 *
 * Synthetic only: the storage-state file is written here, in a temporary
 * folder, and the local server accepts one invented cookie.
 */
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { CheckProvider } from "../../../src/checks/types.ts";
import { runAudit } from "../../../src/engine/index.ts";
import { RunFileSchema } from "../../../src/schema/index.ts";
import type { RunFile } from "../../../src/schema/index.ts";

const COOKIE = "qx8cookiename";
const SID = "qx8sidvalidcookievalue";

const html = (title: string, body: string): string =>
  `<!doctype html><html lang="fr"><head><title>${title}</title></head><body><main>${body}</main></body></html>`;

let server: Server;
let origin: string;
let dir: string;
/** Targets on which the provider ran, with the path reached. */
const examined: string[] = [];
const probe: CheckProvider = {
  name: "custom/probe",
  checks: [{ id: "custom/8-5-page-title-present", version: "0.0.1-stub", defaultOptions: {} }],
  async run(ctx) {
    examined.push(`${ctx.targetId} ${new URL(ctx.page.url()).pathname}`);
    return new Map();
  },
};

beforeAll(async () => {
  server = createServer((req, res) => {
    const path = new URL(req.url ?? "/", "http://x").pathname;
    const session = (req.headers.cookie ?? "").split(";").some((p) => p.trim() === `${COOKIE}=${SID}`);
    const send = (status: number, body: string, headers: Record<string, string> = {}): void => {
      res.writeHead(status, { "content-type": "text/html; charset=utf-8", ...headers });
      res.end(body);
    };
    if (path === "/account") {
      if (session) send(200, html("Mon compte", `<h1 id="account">Mon compte</h1>`));
      else send(302, "", { location: "/login" });
    } else if (path === "/login") send(200, html("Connexion", `<h1 id="login">Connexion</h1>`));
    else if (path === "/public") {
      send(200, html("Accueil", `<h1>Accueil</h1><a id="to-account" href="/account">Mon compte</a>`));
    } else send(404, html("Introuvable", "<p>Introuvable</p>"));
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  dir = mkdtempSync(join(tmpdir(), "rgaa-case-session-"));
  mkdirSync(join(dir, "auth"));
  writeFileSync(
    join(dir, "auth", "state.json"),
    JSON.stringify({
      cookies: [
        { name: COOKIE, value: SID, domain: "127.0.0.1", path: "/", expires: Math.floor(Date.now() / 1000) + 3600, httpOnly: true, secure: false, sameSite: "Lax" },
      ],
      origins: [],
    }),
  );
});

afterAll(async () => {
  await new Promise<void>((resolve) => server.close(() => resolve()));
  rmSync(dir, { recursive: true, force: true });
});

async function audit(name: string, page: Record<string, unknown>): Promise<{ run: RunFile; exitCode: number }> {
  const samplePath = join(dir, `${name}.json`);
  writeFileSync(
    samplePath,
    JSON.stringify({ project: { name: "Case fixture", ruleset: "rgaa-4.1.2" }, session: { storageState: "./auth/state.json" }, pages: [page] }),
  );
  const out = join(dir, `out-${name}`);
  const result = await runAudit({ samplePath, outDir: out, providers: [probe], timeouts: { settle: 500, step: 1_000, expect: 1_500 } });
  const run = RunFileSchema.parse(JSON.parse(readFileSync(join(out, "run.json"), "utf8")));
  return { run, exitCode: result.exitCode };
}

describe("engine cases 10.2: a state that navigates to an account page", () => {
  it("on a page examined with the session, the account page is examined with the session (sessionLoaded, 8.7)", async () => {
    examined.length = 0;
    const { run, exitCode } = await audit("authenticated", {
      id: "pub",
      url: `${origin}/public`,
      kinds: ["home"],
      authenticated: true,
      expect: { visible: "role=heading[name='Accueil']" },
      states: [{ id: "account", steps: [{ click: "#to-account" }], expect: { url: `${origin}/account`, visible: "#account" } }],
    });
    expect(exitCode).toBe(0);
    expect(run.targets.find((t) => t.targetId === "pub/account")).toMatchObject({
      sessionLoaded: true,
      established: true,
      effectiveUrl: `${origin}/account`,
      prerequisitesMet: ["state"],
    });
    expect(examined).toContain("pub/account /account");
    expect(run.findings.filter((f) => f.targetId === "pub/account").every((f) => f.reason !== "target_not_established")).toBe(true);
  });

  it("on a page examined without the session, no session is loaded: the login page is not examined, not_tested", async () => {
    examined.length = 0;
    const { run, exitCode } = await audit("public", {
      id: "pub",
      url: `${origin}/public`,
      kinds: ["home"],
      expect: { visible: "role=heading[name='Accueil']" },
      states: [{ id: "account", steps: [{ click: "#to-account" }], expect: { url: `${origin}/account`, visible: "#account" } }],
    });
    expect(exitCode).toBe(3);
    expect(run.targets.find((t) => t.targetId === "pub/account")).toMatchObject({
      sessionLoaded: false,
      established: false,
      effectiveUrl: `${origin}/login`,
    });
    expect(examined.filter((e) => e.startsWith("pub/account"))).toEqual([]);
    const findings = run.findings.filter((f) => f.targetId === "pub/account");
    expect(findings.length).toBeGreaterThan(0);
    for (const f of findings) expect(f).toMatchObject({ status: "not_tested", reason: "target_not_established", complete: false });
    // The step and expect timeouts add up to about 4 s alone; the 5 s default fails under full-suite load.
  }, 20_000);
});
