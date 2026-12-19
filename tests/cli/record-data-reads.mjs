// Preloaded in the real CLI child before its first import (privacy B1).
// Observe public Node file reads, excluding module source and write-only opens.
import fs from "node:fs";
import { syncBuiltinESMExports } from "node:module";
import { fileURLToPath } from "node:url";
import { resolve } from "node:path";

const reads = new Set();
function observe(api, method) {
  const original = api[method];
  api[method] = function (path, ...args) {
    const flags = args[0];
    const writeOnly = method.startsWith("open") &&
      (typeof flags === "number" ? (flags & fs.constants.O_WRONLY) !== 0 : /^[wa][^+]*$/.test(flags));
    if (typeof path !== "number" && !writeOnly) {
      const file = path instanceof URL ? fileURLToPath(path) : resolve(String(path));
      if (!/\.[cm]?[jt]s$/.test(file)) reads.add(file);
    }
    return original.call(this, path, ...args);
  };
}
for (const method of ["readFile", "readFileSync", "open", "openSync", "createReadStream"]) observe(fs, method);
for (const method of ["readFile", "open"]) observe(fs.promises, method);
syncBuiltinESMExports();
process.on("exit", () => fs.writeSync(2, JSON.stringify([...reads])));
