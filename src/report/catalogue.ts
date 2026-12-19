/**
 * The reporter's narrow catalogue reader (report structure section 0,
 * review 5 point 5).
 *
 * It opens only `official/criteres.json`, never `glossaire.json` or
 * `methodologies.json`, and never calls `loadOfficialData()`. It checks the
 * file's sha256 against the value recorded in `official/SOURCE.md` (copied
 * here as a constant) and refuses with a fixed message if it differs. It then
 * yields the criterion ids in official order, each French title as published
 * (raw, untransformed), theme names and the test ids with their questions.
 */
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { refuse, type Refusal } from "./refusal.ts";

export const CATALOGUE_RULESET_ID = "rgaa-4.1.2";
export const CATALOGUE_VERSION = "4.1.2";
/** Commit recorded in `official/SOURCE.md`. */
export const CATALOGUE_SOURCE_COMMIT = "ca4019f95073b6cbd2482a16e9f12b52d8de678d";
/** sha256 of `criteres.json`, as recorded in `official/SOURCE.md`. */
export const CRITERES_SHA256 = "25f71c18150d15514253badd883d0c62e329bc3928814779dc4b41497002a13a";
/** The vendored criteria file. */
export const CRITERES_PATH = join(import.meta.dirname, "..", "rulesets", "rgaa-4.1.2", "official", "criteres.json");

export interface CatalogueCriterion {
  /** `<theme>.<criterion>`, such as `1.1`. */
  readonly id: string;
  /** The French title exactly as published. */
  readonly title: string;
  /** `<theme>.<criterion>.<test>`, in official order. */
  readonly tests: readonly string[];
}

export interface Catalogue {
  readonly rulesetId: typeof CATALOGUE_RULESET_ID;
  readonly version: typeof CATALOGUE_VERSION;
  readonly sourceCommit: typeof CATALOGUE_SOURCE_COMMIT;
  /** In official order. */
  readonly criteria: readonly CatalogueCriterion[];
  readonly themes: readonly string[];
  /** Original French test lines, indexed by full test id. */
  readonly questions: ReadonlyMap<string, readonly string[]>;
}

export type CatalogueResult = { readonly ok: true; readonly catalogue: Catalogue } | Refusal;

export interface CatalogueSource {
  /** Read this file instead of the vendored one (tests). */
  readonly path?: string;
  /** Use these bytes instead of reading a file (tests). */
  readonly bytes?: Uint8Array;
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

/**
 * Extract the catalogue from checked bytes. Returns `undefined` when the shape
 * is not the one expected; with the sha256 already matched this cannot happen
 * for the vendored file, so it is refused like a changed file.
 */
type Content = Pick<Catalogue, "criteria" | "themes" | "questions">;

function extract(bytes: Uint8Array): Content | undefined {
  let data: unknown;
  try {
    data = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
  } catch {
    return undefined;
  }
  if (!isRecord(data) || !Array.isArray(data.topics)) return undefined;
  const out: CatalogueCriterion[] = [];
  const themes: string[] = [];
  const questions = new Map<string, readonly string[]>();
  for (const [ti, topic] of data.topics.entries()) {
    if (!isRecord(topic) || topic.number !== ti + 1 || !Array.isArray(topic.criteria)) return undefined;
    if (typeof topic.topic !== "string") return undefined;
    themes.push(topic.topic);
    for (const [ci, entry] of topic.criteria.entries()) {
      const c = isRecord(entry) ? entry.criterium : undefined;
      if (!isRecord(c) || c.number !== ci + 1 || typeof c.title !== "string" || !isRecord(c.tests)) return undefined;
      const id = `${ti + 1}.${ci + 1}`;
      const tests: string[] = [];
      for (const [i, n] of Object.keys(c.tests).entries()) {
        if (n !== String(i + 1)) return undefined;
        const lines = c.tests[n];
        if (!Array.isArray(lines) || !lines.length || !lines.every(line => typeof line === "string")) return undefined;
        const test = `${id}.${n}`;
        tests.push(test);
        questions.set(test, lines);
      }
      if (tests.length === 0) return undefined;
      out.push({ id, title: c.title, tests });
    }
  }
  return out.length === 0 ? undefined : { criteria: out, themes, questions };
}

/** Read and check the bundled criteria catalogue. */
export function readCatalogue(source: CatalogueSource = {}): CatalogueResult {
  let bytes: Uint8Array;
  try {
    bytes = source.bytes ?? readFileSync(source.path ?? CRITERES_PATH);
  } catch {
    return refuse("catalogue_unreadable");
  }
  if (createHash("sha256").update(bytes).digest("hex") !== CRITERES_SHA256) return refuse("catalogue_changed");
  const content = extract(bytes);
  if (content === undefined) return refuse("catalogue_changed");
  return {
    ok: true,
    catalogue: {
      rulesetId: CATALOGUE_RULESET_ID,
      version: CATALOGUE_VERSION,
      sourceCommit: CATALOGUE_SOURCE_COMMIT,
      ...content,
    },
  };
}
