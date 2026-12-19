/**
 * M4 H1/H2 for the original M3 audit rows (privacy design §§4, 5.2–5.3).
 * No evidence marker belongs anywhere in grid.csv. For the HTML positives,
 * pin the target, test, check, field and multiplicity before the DOM oracle
 * validates every full path. The row fixtures and their coverage links set
 * these permissions. No permissions come from a rendered report.
 */
import { lstatSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { Page } from "playwright";
import { runCli } from "../../src/cli/commands.ts";
import { RunFileSchema, type RunFile } from "../../src/schema/run.ts";
import type { Lang } from "../../src/report/text.ts";
import type { Row } from "./fixtures/types.ts";
import type { RunOutcome } from "./runner.ts";
import { checkReportHtml } from "./report-html-oracle.ts";
import { expectedRows, parseCsv } from "./report-csv-oracle.ts";
import { firstFailingRule, readHarnessCatalogue } from "./report-consistency.ts";
import { imagesUnder, prefixOf, searchBuffer } from "./search.ts";

const catalogue = readHarnessCatalogue();

// Test + provider + piece. A duplicated path below means two occurrences
// in one field. Axe's page-wide snippets can hold the very same marker as
// an element check. axe/region is unlinked and therefore has no S7 slot.
const orientation = (item = 0) => `13.9.1:axe/css-orientation-lock:${item}-snippet`;
const bypass = "12.7.1:axe/bypass:0-snippet";
const link = ["6.2.1:axe/link-name:0-snippet", "6.2.1:custom/6-2-link-content-name:0-snippet"];
const links = [orientation(), bypass, ...link];
const duplicate = [
  orientation(), orientation(),
  ...["fingerprint", "0-note", "0-snippet", "1-note", "1-snippet"].map(p => "8.2.1:custom/8-2-id-duplicate:" + p),
];
const field = [orientation(), "11.1.1:custom/11-1-field-label-mechanism:0-snippet"];
const label = [...field, "11.1.1:axe/label:0-snippet", "11.1.1:axe/label:fingerprint"];
const roleImage = [orientation(), "1.1.1:axe/role-img-alt:0-snippet", "1.1.1:axe/role-img-alt:fingerprint"];
const sources: Record<string, readonly string[]> = {
  qx200: [...links, "6.2.1:axe/link-name:fingerprint"],
  qx201: duplicate,
  qx202: [orientation(), "2.1.1:axe/frame-title:fingerprint", "2.1.1:axe/frame-title:0-snippet",
    "2.1.1:custom/2-1-frame-title-attribute:0-snippet"],
  qx203: [orientation(), "10.1.1:custom/10-1-presentation-elements:0-snippet"],
  qx204: [orientation(), bypass],
  qx205: field,
  qx206: duplicate,
  qx207: field,
  qx208: label,
  qx210: [...label, "11.1.1:custom/11-1-field-label-mechanism:fingerprint"],
  qx211: links,
  qx212: duplicate,
  qx214: roleImage,
  qx219: roleImage,
  qx219p: roleImage,
  qx230: links,
  qx234: links,
  qx238: links,
  qx083: [orientation(), ...link],
  // The M3 F2 limit. Only a separate element's existing evidence, never
  // the sample's fill.value. qx032d is an unlinked echo and stays absent.
  qx239: ["1.1.1:axe/image-alt:0-snippet", "1.1.1:axe/image-alt:fingerprint"],
};

// Other text explicitly planted in the same fixture with the same prefix.
// H2 checks every prefix, including these siblings of the named controls.
const companions: Record<string, string> = {
  qx203: "qx203-fontid", qx205: "qx205-fieldid", qx207: "qx207-fieldid",
  qx208: "qx208-fieldid", qx211: "qx211-linkid", qx212: "qx212-plaintext", qx214: "qx214-slotdata",
};

function sourcePlacements(row: Row, variant: string): Map<string, readonly string[]> {
  if (row.id === "qx073" && variant === "badlocator") {
    return new Map([["qx073-badlocator", ["s4-page[0]-state[0]-expect-visible"]]]);
  }
  const paths = row.id === "qx229" ? (variant === "nested" ? [orientation(2), ...link] : [orientation(1), bypass, ...link])
    : sources[row.id];
  if (!paths) {
    if (row.oracle.saved.kind === "text") throw new Error(`${row.id}: no report placement for a control`);
    return new Map();
  }
  const allowed = row.oracle.saved.kind === "fingerprints"
    ? [row.markers[variant === "a" ? 0 : 1]!]
    : row.id === "qx083" ? ["qx083-ordinary"] : row.markers;
  const result = new Map(allowed.map(marker => [marker, paths]));
  const companion = companions[row.id];
  if (companion) result.set(companion, row.id === "qx212" ? [orientation()] : paths);
  return result;
}

// On this fixture set two criteria with positive source controls have an
// unimplemented sibling check (1.1 input-image alternative, 11.1 label-for).
// Both levels are not_tested. The source must retain *all* its controls, but
// S7 must omit those two blocks. In particular qx239 has zero HTML locations.
// Keep this independent of both the reducer output and the rendered document.
const noBlock = new Map([
  ["1.1", "custom/1-1-input-image-no-alternative"],
  ["11.1", "custom/11-1-label-for-target"],
]);
function placements(row: Row, variant: string): Map<string, readonly string[]> {
  const visible = new Map<string, readonly string[]>();
  for (const [marker, paths] of sourcePlacements(row, variant)) {
    const shown = paths.filter(path => ![...noBlock.keys()].some(c => path.startsWith(c + ".")));
    if (shown.length) visible.set(marker, shown);
  }
  return visible;
}

function checkSource(row: Row, run: RunFile, allowed: Map<string, readonly string[]>): void {
  if (!allowed.size) return;
  const target = row.id === "qx239" ? "form/typed" : "home/initial";
  const byId = new Map(run.observations.map(o => [o.id, o]));
  for (const [marker, paths] of allowed) {
    for (const [criterion, missing] of noBlock) {
      if (!paths.some(path => path.startsWith(criterion + "."))) continue;
      const reduced = run.reduced[0]!;
      const onPage = { criterion, pageId: target.split("/")[0] };
      for (const entries of [reduced.criterionOnPage, reduced.criterionOnPageInProcess]) {
        const cell = entries.find(c => c.criterion === onPage.criterion && c.pageId === onPage.pageId);
        if (cell?.status !== "not_tested" || !cell.notRun.includes(missing)) {
          throw new Error(`${row.id}: expected excluded ${criterion} cell with missing check ${missing}`);
        }
      }
    }
    const found: string[] = [];
    function record(key: string, value: string | undefined) {
      if (value === undefined) return;
      for (let at = value.indexOf(marker); at !== -1; at = value.indexOf(marker, at + 1)) found.push(key);
    }
    record("s4-page[0]-state[0]-expect-visible", run.sample.pages[0]?.states[0]?.expect.visible);
    for (const finding of run.findings) {
      for (const id of new Set(finding.observations)) {
        const obs = byId.get(id)!;
        const key = `${finding.test}:${obs.checkId}:`;
        const before = found.length;
        record(key + "fingerprint", obs.fingerprint);
        for (const [index, e] of obs.evidence.entries()) {
          for (const piece of ["locator", "snippet", "note"] as const) record(`${key}${index}-${piece}`, e[piece]);
        }
        if (found.length !== before && (obs.targetId !== target || finding.targetId !== target)) {
          throw new Error(`${row.id}: marker on a different target`);
        }
      }
    }
    if (JSON.stringify(found.sort()) !== JSON.stringify([...paths].sort())) {
      throw new Error(`${row.id}: ${prefixOf(marker)} report source differs from its fixture (${found.join(", ")})`);
    }
  }
}

function sameGrid(csv: Buffer, run: RunFile, lang: Lang, row: Row): void {
  if (searchBuffer("grid.csv", csv, row.markers).length) throw new Error(`${row.id}: marker in grid`);
  const cells = parseCsv(csv);
  // All coverage disabled. Both needs_review and not_tested have the letter NT.
  if (!cells.allQuoted || JSON.stringify(cells.rows) !== JSON.stringify(expectedRows(run, lang, {}))) {
    throw new Error(`${row.id}: grid differs from expected cells`);
  }
}

// R11 pins the recipients independently of both the saved run and H2's
// projection. The public twin in qx083 must have no session notice. The
// account state in qx086 keeps its own notice after navigation.
async function checkSessionNotices(page: Page, row: Row, lang: Lang): Promise<void> {
  if (row.id !== "qx083" && row.id !== "qx086") return;
  // sortRunFile orders target ids by UTF-16 code unit. The account state
  // therefore precedes the initial state in both saved-order views.
  const expected = row.id === "qx083" ? ["home/initial"] : ["home/account", "home/initial"];
  const sentence = lang === "en" ? "The saved session was loaded into this target's context."
    : "La session enregistrée a été chargée dans le contexte de cette cible.";
  const has = page.getByText(sentence, { exact: true });
  const pages = await page.locator("#pages .pageTarget").filter({ has }).locator("h4").allTextContents();
  const targets = await page.locator("#executions > section").filter({ has }).locator('h3 [data-slot]').allTextContents();
  const counts = await page.locator('[data-slot^="count-sessions["]').allTextContents();
  if (pages.join() !== expected.join() || targets.join() !== expected.join() ||
      counts.join() !== [expected.length, expected.length].join()) {
    throw new Error(`${row.id}: session notice targets or counts`);
  }
}

/** Only a candidate for permission. checkAuditReports must also pass the
 * per-source check, exact decoded positions and counts and the H1 scan. */
export function mayAppearInHtml(row: Row, variant: string, marker: number, form: string): boolean {
  const values = placements(row, variant);
  const text = row.markers[marker]!;
  return values.has(text) || (form === "prefix" && [...values.keys()].some(v => prefixOf(v) === prefixOf(text)));
}

export async function checkAuditReports(page: Page, row: Row, outcome: RunOutcome): Promise<void> {
  const folder = join(outcome.dir, "out");
  if (row.oracle.runFile === "none") {
    if (outcome.runFileWritten) throw new Error(`${row.id}: run file on refusal`);
    return;
  }
  if (readdirSync(folder).sort().join() !== "evidence,grid.csv,report.html,run.json") throw new Error(`${row.id}: outputs`);
  const evidence = join(folder, "evidence");
  if (!lstatSync(evidence).isDirectory() || readdirSync(evidence).length) throw new Error(`${row.id}: evidence folder`);
  for (const file of ["run.json", "grid.csv", "report.html"]) {
    if (!lstatSync(join(folder, file)).isFile()) throw new Error(`${row.id}: unexpected output type`);
  }
  const run = RunFileSchema.parse(outcome.runJson);
  const broken = firstFailingRule(run, catalogue);
  if (broken) throw new Error(`${row.id}: engine run failed ${broken}`);
  const permissions = placements(row, outcome.variant);
  checkSource(row, run, sourcePlacements(row, outcome.variant));
  const allowed = [...permissions.keys()];
  const prefixes = new Set(allowed.map(prefixOf));
  // One prefix may label several independent controls. Never suppress the
  // other full markers because they share a prefix with an allowed value.
  const withheld = row.markers.filter(m => !prefixes.has(prefixOf(m)));
  const siblings = row.markers.filter(m => !permissions.has(m) && prefixes.has(prefixOf(m)));
  const checkHtml = async (buf: Buffer, lang: Lang) => {
    if (searchBuffer("report.html", buf, withheld).length || searchBuffer("report.html", buf, siblings).some(h => h.form !== "prefix")) {
      throw new Error(`${row.id}: withheld marker in HTML bytes`);
    }
    const html = new TextDecoder("utf-8", { fatal: true }).decode(buf);
    await checkReportHtml(page, html, run, lang, { allowed, withheld });
    await checkSessionNotices(page, row, lang);
    // These are all plain ASCII tokens. Even a control hidden by suppressing
    // an entire branch must fail, irrespective of how H2 derives its paths.
    for (const [marker, expected] of permissions) {
      if (html.split(marker).length - 1 !== expected.length) throw new Error(`${row.id}: report control count`);
    }
  };
  const lang = run.sample.project.reportLanguage;
  await checkHtml(readFileSync(join(folder, "report.html")), lang);
  sameGrid(readFileSync(join(folder, "grid.csv")), run, lang, row);

  // R11. Repeat the two session fixtures from the stored bytes in both
  // languages, without opening any session, account or fixture again.
  if (row.id !== "qx083" && row.id !== "qx086") return;
  for (const language of ["en", "fr"] as const) {
    for (const format of ["html", "csv"] as const) {
      const dir = join(outcome.dir, "repeat-" + language + "-" + format);
      mkdirSync(dir);
      const input = join(dir, "run.json");
      writeFileSync(input, readFileSync(join(folder, "run.json")));
      const messages: string[] = [];
      const save = (line: string) => messages.push(line);
      const code = await runCli(["report", input, "--format", format, "--lang", language], { out: save, err: save });
      const name = format === "html" ? "report.html" : "grid.csv";
      if (code !== 0 || messages.join("\n") !== `${name} was written.\nRun file: ${input}`) throw new Error("R11 CLI");
      if (imagesUnder("r11", dir).length || readdirSync(dir).sort().join() !== `evidence,${name},run.json`) throw new Error("R11 outputs");
      const bytes = readFileSync(join(dir, name));
      if (format === "html") await checkHtml(bytes, language);
      else sameGrid(bytes, run, language, row);
    }
  }
}
