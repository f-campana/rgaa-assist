/** Shared by a single-format report and an audit of a newly saved run. */
import { realpathSync, statSync } from "node:fs";
import { dirname } from "node:path";
import { defaultReportLanguage, renderGridCsv } from "./grid-csv.ts";
import { renderReportHtml } from "./html.ts";
import { readRun } from "./input.ts";
import { refuse } from "./refusal.ts";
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
    return statSync(path).isFile() ? realpathSync.native(path) : undefined;
  } catch {
    return undefined;
  }
}

/**
 * Each reporter's failure messages describe that reporter alone. During an
 * audit run.json and possibly the grid have already been written. Keep the
 * specific reason and any cleanup notices, and scope the failure explicitly.
 */
function auditFailure(lines: readonly string[], output: OutputName): string[] {
  return [
    ...lines.map(line => line.replace(/ (?:Nothing was written|This reporter published nothing)\.$/u, "")),
    output === "grid.csv"
      ? "This audit did not publish grid.csv or report.html."
      : "This audit did not publish report.html.",
  ];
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
  const invalid = (message: string): Publication => ({
    exitCode: 2, lines: request === "audit" ? auditFailure([message], "grid.csv") : [message],
  });
  if (resolved === undefined) return invalid(refuse("run_unreadable").message);
  const input = readRun(resolved);
  if (!input.ok) return invalid(input.message);
  const folder = dirname(resolved);
  const lang = (request === "audit" ? undefined : request.lang) ?? defaultReportLanguage(input.run);
  const outputs = request === "audit" ? OUTPUT_NAMES : [request.output];
  const lines: string[] = [];
  for (const output of outputs) {
    const render = output === "grid.csv" ? renderGridCsv : renderReportHtml;
    let content: Uint8Array;
    try {
      content = new TextEncoder().encode(render(input.run, input.catalogue, lang));
    } catch {
      const failure = [`${output} could not be generated. This reporter published nothing.`];
      lines.push(...(request === "audit" ? auditFailure(failure, output) : failure));
      return { exitCode: 4, lines };
    }
    const result = writeOutput({ folder, output, content, fs });
    if (result.kind !== "published") {
      lines.push(...(request === "audit" ? auditFailure(result.lines, output) : result.lines));
      return { exitCode: result.exitCode, lines };
    }
    lines.push(...result.lines);
  }
  return { exitCode: 0, lines };
}
