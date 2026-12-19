/** Shared by a single-format report and an audit of a newly saved run. */
import { statSync } from "node:fs";
import { dirname } from "node:path";
import { checkPath, nativePath } from "../native-path.ts";
import { defaultReportLanguage, renderGridCsv } from "./grid-csv.ts";
import { renderReportHtml } from "./html.ts";
import { readRun } from "./input.ts";
import { refusalMessage, type RefusalCode } from "./refusal.ts";
import type { Lang } from "./text.ts";
import { OUTPUT_NAMES, writeOutput, type OutputName, type WriteFs } from "./write.ts";

export interface Publication {
  exitCode: 0 | 2 | 4;
  lines: string[];
}

/**
 * Follow links before "..", including a final link to a run in another
 * folder. Check the original spelling too: realpath can discard a trailing
 * slash or "file/.." even though opening it would fail.
 */
function resolveRunPath(path: string): string | undefined {
  try {
    checkPath(path);
    return statSync(path).isFile() ? nativePath(path) : undefined;
  } catch {
    return undefined;
  }
}

function auditFailure(output: OutputName): string {
  return output === "grid.csv"
    ? "This audit did not publish grid.csv or report.html."
    : "This audit did not publish report.html.";
}

/**
 * Read and validate once, then publish in order. Never undo a publication.
 * A standalone report uses the original single-output messages verbatim.
 */
export function publishReports(
  path: string,
  request: { output: OutputName; lang?: Lang | undefined } | "audit",
  fs?: Partial<WriteFs>,
): Publication {
  const resolved = resolveRunPath(path);
  const scope = request === "audit" ? "audit" : "report";
  const invalid = (code: RefusalCode): Publication => {
    const lines = [refusalMessage(code, scope)];
    if (scope === "audit") lines.push(auditFailure("grid.csv"));
    return { exitCode: 2, lines };
  };
  if (resolved === undefined) return invalid("run_unreadable");
  const input = readRun(resolved);
  if (!input.ok) return invalid(input.code);
  const folder = dirname(resolved);
  const lang = (request === "audit" ? undefined : request.lang) ?? defaultReportLanguage(input.run);
  const outputs = request === "audit" ? OUTPUT_NAMES : [request.output];
  const lines: string[] = [];
  for (const output of outputs) {
    const render = output === "grid.csv" ? renderGridCsv : renderReportHtml;
    const result = writeOutput({
      folder, output, scope, fs,
      generate: () => new TextEncoder().encode(render(input.run, input.catalogue, lang)),
    });
    lines.push(...result.lines);
    if (result.kind !== "published") {
      if (scope === "audit") lines.push(auditFailure(output));
      return { exitCode: result.exitCode, lines };
    }
  }
  return { exitCode: 0, lines };
}
