/**
 * Writing and publishing one reporter output (piece P6; privacy design 3.3
 * steps 3 to 5 and 3.4 items 1 to 6). Steps 1 and 2 (validation, catalogue
 * match, C1 to C8) are the caller's (`readRun`), and must pass first.
 *
 * 3. Refuse if the output name exists as anything (`lstat`, no follow).
 * 4. Create `evidence/` with `mkdir`; if it exists, `lstat` it: a directory,
 *    not a link, and empty, else refuse.
 * 5. Generate output bytes, then create `.rgaa-assist-<output>-<pid>-<128-bit hex>.partial` exclusively
 *    (one retry with a fresh name), write, `fsync`, `link()` to the output
 *    name, then unlink the partial name.
 *
 * Ownership (3.4 item 4): the only entry this module ever removes is the
 * partial file it created, by the exact name it holds. It never deletes by
 * pattern; matching names are counted and reported, never removed.
 *
 * Every message is fixed text from the tables here or in `refusal.ts`. The
 * output name in a message is one of the fixed output names; no message
 * quotes `run.json` text or a path.
 */
import { randomBytes } from "node:crypto";
import * as nodeFs from "node:fs";
import { join } from "node:path";
import { failureMessage, refusalMessage, REFUSAL_EXIT_CODE, type RefusalCode, type Scope } from "./refusal.ts";

/** The reporter's output names. */
export type OutputName = "grid.csv" | "report.html";
export const OUTPUT_NAMES: readonly OutputName[] = ["grid.csv", "report.html"];

export const EVIDENCE_DIR = "evidence";

/** Exit code of a write failure after the checks passed (3.4 item 6). */
export const WRITE_FAILURE_EXIT_CODE = 4;

/** The fixed name pattern of a partial file, as messages show it. */
export function partialNamePattern(output: OutputName): string {
  return `.rgaa-assist-${output}-<pid>-<random>.partial`;
}

/** Matches partial file names of any output, exactly as this module creates them. */
const PARTIAL_NAME = /^\.rgaa-assist-(grid\.csv|report\.html)-[0-9]+-[0-9a-f]{32}\.partial$/;

export function isPartialName(name: string): boolean {
  return PARTIAL_NAME.test(name);
}

/** Fixed messages of step 5 and its notices. */
export const WRITE_MESSAGES = {
  published: (o: OutputName) => `${o} was written.`,
  /** 3.4 item 5 (R15). */
  cleanupFailedAfterPublish: (o: OutputName) =>
    `${o} was written and is complete, but one temporary name could not be removed. It matches ${partialNamePattern(o)} and can be deleted.`,
  /** 3.4 item 6. */
  writeFailed: (o: OutputName, scope: Scope = "report") => failureMessage(`${o} could not be written.`, scope),
  generationFailed: (o: OutputName, scope: Scope) => failureMessage(`${o} could not be generated.`, scope),
  /** 3.4 item 6, when removing its own partial file failed too. */
  partialLeftOver: (o: OutputName) =>
    `This reporter's temporary file could not be removed. It matches ${partialNamePattern(o)} and can be deleted.`,
  /** 3.3: a failure at step 5 may leave the `evidence/` this run created. */
  evidenceLeft: "This run created an empty evidence folder in the run folder and left it there.",
  /** 3.4 item 4. */
  matchingPartials: (count: number) =>
    `Found ${count} temporary name(s) matching .rgaa-assist-<output>-<pid>-<random>.partial. This reporter left them in place.`,
} as const;

/** The file operations step 3 to 5 use: the test seam for injected failures. */
export interface WriteFs {
  lstat(path: string): nodeFs.Stats;
  mkdir(path: string): void;
  readdir(path: string): string[];
  /** Exclusive create for writing (`O_CREAT | O_EXCL | O_WRONLY`). */
  openExclusive(path: string): number;
  write(fd: number, data: Uint8Array, offset: number): number;
  fsync(fd: number): void;
  close(fd: number): void;
  link(existing: string, created: string): void;
  unlink(path: string): void;
}

export const NODE_WRITE_FS: WriteFs = {
  lstat: (p) => nodeFs.lstatSync(p),
  mkdir: (p) => nodeFs.mkdirSync(p),
  readdir: (p) => nodeFs.readdirSync(p),
  openExclusive: (p) =>
    nodeFs.openSync(p, nodeFs.constants.O_CREAT | nodeFs.constants.O_EXCL | nodeFs.constants.O_WRONLY, 0o666),
  write: (fd, data, offset) => nodeFs.writeSync(fd, data, offset, data.length - offset),
  fsync: (fd) => nodeFs.fsyncSync(fd),
  close: (fd) => nodeFs.closeSync(fd),
  link: (a, b) => nodeFs.linkSync(a, b),
  unlink: (p) => nodeFs.unlinkSync(p),
};

export interface WriteOptions {
  /** The resolved run folder, which holds `run.json`. */
  readonly folder: string;
  readonly output: OutputName;
  readonly generate: () => Uint8Array;
  readonly scope?: Scope;
  /** Overrides of single operations (tests). */
  readonly fs?: Partial<WriteFs> | undefined;
  /** 16 random bytes, as hex (tests may fix it). */
  readonly randomHex?: () => string;
  readonly pid?: number;
}

/**
 * The outcome. `lines` are fixed messages in order; the CLI prints them
 * (stdout when published, stderr otherwise).
 */
export type WriteResult =
  | { readonly kind: "published"; readonly exitCode: 0; readonly lines: readonly string[] }
  | { readonly kind: "refused"; readonly code: RefusalCode; readonly exitCode: typeof REFUSAL_EXIT_CODE; readonly lines: readonly string[] }
  | { readonly kind: "failed"; readonly exitCode: typeof WRITE_FAILURE_EXIT_CODE; readonly lines: readonly string[] };

function errCode(e: unknown): string | undefined {
  return typeof e === "object" && e !== null && "code" in e ? String((e as { code: unknown }).code) : undefined;
}

/** Steps 3 to 5 for one output. Call only after steps 1 and 2 passed. */
export function writeOutput(options: WriteOptions): WriteResult {
  const fs: WriteFs = { ...NODE_WRITE_FS, ...options.fs };
  const { folder, output, scope = "report" } = options;
  const pid = options.pid ?? process.pid;
  const randomHex = options.randomHex ?? (() => randomBytes(16).toString("hex"));
  const outputPath = join(folder, output);
  const notices: string[] = [];
  let evidenceCreated = false;

  const refused = (code: RefusalCode): WriteResult => {
    const lines = [...notices, refusalMessage(code, scope)];
    if (evidenceCreated) lines.push(WRITE_MESSAGES.evidenceLeft);
    return { kind: "refused", code, exitCode: REFUSAL_EXIT_CODE, lines };
  };
  const failed = (partialLeft: boolean, message = WRITE_MESSAGES.writeFailed(output, scope)): WriteResult => {
    const lines = [...notices, message];
    if (partialLeft) lines.push(WRITE_MESSAGES.partialLeftOver(output));
    if (evidenceCreated) lines.push(WRITE_MESSAGES.evidenceLeft);
    return { kind: "failed", exitCode: WRITE_FAILURE_EXIT_CODE, lines };
  };

  // Count before output-state refusals (3.4 item 4), including after a
  // kill between link and unlink. A matching name may still be in use.
  try {
    const count = fs.readdir(folder).filter(isPartialName).length;
    if (count > 0) notices.push(WRITE_MESSAGES.matchingPartials(count));
  } catch {
    return failed(false);
  }

  // Step 3: the output name must not exist as anything (Q96 b).
  try {
    fs.lstat(outputPath);
    return refused("output_exists");
  } catch (e) {
    if (errCode(e) !== "ENOENT") return failed(false);
  }

  // Step 4: create `evidence/`, or accept an existing empty directory that is not a link.
  const evidencePath = join(folder, EVIDENCE_DIR);
  try {
    fs.mkdir(evidencePath);
    evidenceCreated = true;
  } catch (e) {
    if (errCode(e) !== "EEXIST") return failed(false);
    try {
      const st = fs.lstat(evidencePath);
      if (st.isSymbolicLink() || !st.isDirectory()) return refused("evidence_unusable");
      if (fs.readdir(evidencePath).length !== 0) return refused("evidence_unusable");
    } catch {
      return failed(false);
    }
  }

  // Step 5: render and encode after the checks, before opening a partial.
  let content: Uint8Array;
  try {
    content = options.generate();
  } catch {
    return failed(false, WRITE_MESSAGES.generationFailed(output, scope));
  }

  // Exclusive create, one retry with a fresh name.
  let partialPath: string | undefined;
  let fd: number | undefined;
  for (let attempt = 0; attempt < 2 && fd === undefined; attempt++) {
    let candidate: string;
    try {
      candidate = join(folder, `.rgaa-assist-${output}-${pid}-${randomHex()}.partial`);
    } catch {
      return failed(false);
    }
    try {
      fd = fs.openExclusive(candidate);
      partialPath = candidate;
    } catch (e) {
      if (errCode(e) !== "EEXIST") return failed(false);
    }
  }
  if (fd === undefined || partialPath === undefined) return refused("partial_name_taken");
  const ownPartial: string = partialPath;

  /** Removes this process's own partial file by its exact name. True when it is gone. */
  const removeOwnPartial = (): boolean => {
    try {
      fs.unlink(ownPartial);
      return true;
    } catch {
      return false;
    }
  };

  let open = true;
  try {
    let offset = 0;
    while (offset < content.length) {
      const written = fs.write(fd, content, offset);
      if (written <= 0) throw new Error("Write made no progress");
      offset += written;
    }
    fs.fsync(fd);
    open = false;
    fs.close(fd);
  } catch {
    if (open) {
      try {
        fs.close(fd);
      } catch {
        // The descriptor is released at exit; the partial file is removed below.
      }
    }
    return failed(!removeOwnPartial());
  }

  try {
    fs.link(ownPartial, outputPath);
  } catch (e) {
    const left = !removeOwnPartial();
    if (errCode(e) === "EEXIST") {
      const r = refused("output_exists_at_publish");
      return left ? { ...r, lines: [...r.lines, WRITE_MESSAGES.partialLeftOver(output)] } : r;
    }
    return failed(left);
  }

  // Published. A failed cleanup is not a failure (3.4 item 5, R15).
  if (!removeOwnPartial()) {
    return { kind: "published", exitCode: 0, lines: [...notices, WRITE_MESSAGES.cleanupFailedAfterPublish(output)] };
  }
  return { kind: "published", exitCode: 0, lines: [...notices, WRITE_MESSAGES.published(output)] };
}
