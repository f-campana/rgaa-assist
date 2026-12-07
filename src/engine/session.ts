/**
 * The saved session (spec 7.1, 7.4, 8.7; privacy design C7 and section 5).
 *
 * `session.storageState` names a Playwright storage-state file the user
 * created. The engine reads it once, at the start of the run, keeps it in
 * memory only, and hands it to Playwright as an object for the contexts of
 * pages marked `authenticated`. It is never copied, never logged and never
 * written back: the engine never calls `context.storageState()`.
 *
 * A file that is missing, unreadable, not JSON or not a storage state is
 * invalid input (exit 2). The message names the field, the path as the user
 * wrote it in the sample and a fixed reason: never the resolved path, the
 * file's content, a parser excerpt or a cookie name or value.
 */
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { z } from "zod";
import type { SampleFile } from "../schema/index.ts";

/** What Playwright accepts as `storageState` (1.64.1), and nothing else. */
const CookieSchema = z.object({
  name: z.string(),
  value: z.string(),
  domain: z.string().min(1),
  path: z.string().min(1),
  expires: z.number(),
  httpOnly: z.boolean(),
  secure: z.boolean(),
  sameSite: z.enum(["Strict", "Lax", "None"]),
});

/** An origin as Playwright navigates to it to restore storage: `http(s)://host[:port]`, nothing more. */
const OriginSchema = z.string().refine((o) => {
  try {
    const u = new URL(o);
    return (u.protocol === "http:" || u.protocol === "https:") && u.origin === o;
  } catch {
    return false;
  }
});

/**
 * Unknown keys are dropped, not refused: a file written by another
 * Playwright version may carry more; only cookies and local storage are
 * passed on. So unknown keys such as `indexedDB` (Playwright 1.51+) and a
 * cookie's `partitionKey` are dropped: a login that depends on them is not
 * restored, the page's `expect` fails and the target is not established
 * (fails closed, review F5).
 */
const StorageStateSchema = z.object({
  cookies: z.array(CookieSchema),
  origins: z.array(
    z.object({
      origin: OriginSchema,
      localStorage: z.array(z.object({ name: z.string(), value: z.string() })),
    }),
  ),
});

export type StorageState = z.infer<typeof StorageStateSchema>;

export type SessionReadResult =
  | { ok: true; storageState?: StorageState }
  | { ok: false; messages: string[] };

/** The reasons a storage-state file is refused (fixed text). */
export const SESSION_NOT_JSON = "not valid JSON";
export const SESSION_WRONG_SHAPE = "not a Playwright storage-state file (cookies and origins)";

/** A Node error code such as `ENOENT`; anything else is not echoed. */
function errorCode(e: unknown): string {
  const code = (e as NodeJS.ErrnoException | null)?.code;
  return typeof code === "string" && /^E[A-Z0-9]{1,20}$/.test(code) ? code : "read error";
}

/**
 * Read the sample's storage-state file, when the sample names one and at
 * least one page is marked `authenticated` (review F3: a credential file the
 * run does not need is not read, and a broken one does not stop the run). A
 * relative path is resolved against the sample file's folder. The message
 * shows the path only as written in the sample.
 */
export function readSession(sample: SampleFile, samplePath: string): SessionReadResult {
  const written = sample.session?.storageState;
  if (written === undefined) return { ok: true };
  if (!sample.pages.some((page) => page.authenticated)) return { ok: true };
  const field = `session.storageState (${JSON.stringify(written)})`;
  let bytes: Buffer;
  try {
    bytes = readFileSync(resolve(dirname(samplePath), written));
  } catch (e) {
    return { ok: false, messages: [`sample: ${field}: cannot read the file: ${errorCode(e)}`] };
  }
  let json: unknown;
  try {
    json = JSON.parse(bytes.toString("utf8")) as unknown;
  } catch {
    return { ok: false, messages: [`sample: ${field}: ${SESSION_NOT_JSON}`] };
  }
  const parsed = StorageStateSchema.safeParse(json);
  // The issues are not echoed: their paths and messages can carry the file's keys and values.
  if (!parsed.success) return { ok: false, messages: [`sample: ${field}: ${SESSION_WRONG_SHAPE}`] };
  return { ok: true, storageState: parsed.data };
}
