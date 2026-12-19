import { realpathSync } from "node:fs";

/** Node encodes an unpaired surrogate as U+FFFD before the filesystem sees it. */
export function checkPath(path: string): void {
  if (/\p{Surrogate}/u.test(path)) throw new TypeError("Invalid Unicode in path.");
}

/**
 * A POSIX link can resolve to arbitrary bytes. Decoding with replacement would
 * let a later read or write silently select a different U+FFFD sibling.
 */
export function nativePath(path: string): string {
  checkPath(path);
  const bytes = realpathSync.native(path, { encoding: "buffer" });
  return new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(bytes);
}
