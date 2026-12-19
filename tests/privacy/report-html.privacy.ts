/**
 * P8 qx259–276 (privacy design §§5.1–5.4). Every input goes through the real
 * CLI, once per format and language in separate controlled folders. H2 checks
 * every HTML output, including R6 (whole document) and R19 (catalogue).
 * The injected failures, refusals and races share the file-state suite.
 */
import { spawnSync } from "node:child_process";
import * as fs from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium, type Browser, type Page } from "playwright";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { FIXED_TEXT, type Lang } from "../../src/report/text.ts";
import { WRITE_MESSAGES } from "../../src/report/write.ts";
import { RunFileSchema, type SampleFile } from "../../src/schema/index.ts";
import { installCaptureGuard, takeCaptureCalls, uninstallCaptureGuard } from "./capture-guard.ts";
import { pairFixture, reportRows, sampleChanges, UNICODE_INPUT, type ReportFixture } from "./fixtures/report-html.ts";
import { firstFailingRule, readHarnessCatalogue } from "./report-consistency.ts";
import { expectedRows, FORMULA_FIRST, parseCsv } from "./report-csv-oracle.ts";
import { checkReportHtml, makeReportPage } from "./report-html-oracle.ts";
import { checkJourney } from "./report-journeys.ts";
import { describeHit, imagesUnder, prefixOf, searchBuffer } from "./search.ts";

const catalogue = readHarnessCatalogue();
const repo = join(import.meta.dirname, "../..");
const main = join(repo, "src/cli/main.ts");
let browser: Browser;
let page: Page;

beforeAll(async () => {
  installCaptureGuard();
  browser = await chromium.launch({ headless: true });
  page = await makeReportPage(browser);
});
afterAll(async () => {
  try {
    await browser?.close();
  } finally {
    uninstallCaptureGuard();
    expect(takeCaptureCalls()).toEqual([]);
  }
});

function publish(fixture: ReportFixture, format: "html" | "csv", lang: Lang): Buffer {
  const { run, allowed = [], withheld = [], pathMarker } = fixture;
  const output = format === "html" ? "report.html" : "grid.csv";
  const root = fs.mkdtempSync(join(tmpdir(), "qxr-"));
  const dir = join(root, pathMarker ?? "run");
  const input = join(dir, "run.json");
  const temp = join(root, "tmp");
  try {
    fs.mkdirSync(dir);
    fs.mkdirSync(temp);
    const json = JSON.stringify(run);
    fs.writeFileSync(input, json);
    const child = spawnSync(process.execPath, [main, "report", input, "--format", format, "--lang", lang], {
      cwd: repo, env: { ...process.env, TMPDIR: temp, TMP: temp, TEMP: temp }, timeout: 30_000,
    });
    if (child.error) throw child.error;
    expect(child.status).toBe(0);
    expect(child.stderr.length).toBe(0);
    expect(child.stdout.equals(Buffer.from(`${WRITE_MESSAGES.published(output)}\nRun file: ${input}\n`))).toBe(true);
    expect(searchBuffer("stdout", child.stdout, [...allowed, ...withheld]).map(describeHit)).toEqual([]);
    if (pathMarker) expect(searchBuffer("stdout", child.stdout, [pathMarker])).toHaveLength(1);

    // Check the whole controlled area before H1. Only the input may retain
    // withheld sample text. No partials or unaccounted outputs are permitted.
    expect(fs.readdirSync(root).sort()).toEqual([pathMarker ?? "run", "tmp"].sort());
    expect(fs.readdirSync(temp)).toEqual([]);
    expect(fs.readdirSync(dir).sort()).toEqual(["evidence", output, "run.json"].sort());
    expect(fs.lstatSync(join(dir, "evidence")).isDirectory()).toBe(true);
    expect(fs.readdirSync(join(dir, "evidence"))).toEqual([]);
    expect(fs.lstatSync(input).isFile()).toBe(true);
    expect(fs.readFileSync(input, "utf8") === json).toBe(true);
    const path = join(dir, output);
    expect(fs.lstatSync(path).isFile()).toBe(true);
    const bytes = fs.readFileSync(path);
    const absent = [...withheld, ...(pathMarker ? [pathMarker] : []), ...(format === "csv" ? allowed : [])];
    expect(searchBuffer(output, bytes, absent).map(describeHit)).toEqual([]);
    return bytes;
  } finally {
    try {
      // R9 includes both outputs, run.json, private temp and any failed publication.
      expect(imagesUnder("fixture", root)).toEqual([]);
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  }
}

async function checkPair(fixture: ReportFixture, lang: Lang, expectedParsed = fixture.run) {
  const { run, allowed = [], withheld = [], pathMarker } = fixture;
  // Validate the exact input but keep the fixture's original strings for
  // both the CLI and H2. Schema parsing can normalize valid URL whitespace.
  const source = JSON.stringify(run);
  expect(RunFileSchema.parse(JSON.parse(source))).toEqual(expectedParsed);
  expect(firstFailingRule(run, catalogue)).toBeUndefined();
  // Positive controls: no absent input marker can pass a non-disclosure check.
  for (const m of [...allowed, ...withheld]) expect(source.includes(m), prefixOf(m)).toBe(true);

  const csv = publish(fixture, "csv", lang);
  const grid = parseCsv(csv);
  expect(grid.allQuoted).toBe(true);
  expect(grid.rows).toEqual(expectedRows(run, lang, fixture.letters));
  expect(catalogue).toHaveLength(106);
  for (const [title] of grid.rows.slice(-106)) expect(FORMULA_FIRST.test(title!)).toBe(false);

  const bytes = publish(fixture, "html", lang);
  const html = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(bytes);
  await checkReportHtml(page, html, run, lang, { allowed, withheld: [...withheld, ...(pathMarker ? [pathMarker] : [])] });
  for (const m of allowed) expect(html.includes(m), prefixOf(m)).toBe(true);
  return { bytes, html, csv };
}

/** Extra R21 check after both full document checks. Mask only the stated
 * slot contents, require each to change, then compare every remaining byte.
 */
function compareSlots(before: string, after: string, slots: string[]): void {
  for (const slot of slots) {
    const mask = (html: string) => {
      const start = `data-slot="${slot}">`;
      const index = html.indexOf(start);
      expect(index, slot).toBeGreaterThan(-1);
      const from = index + start.length;
      const to = html.indexOf("<", from);
      return { masked: html.slice(0, from) + html.slice(to), value: html.slice(from, to) };
    };
    const a = mask(before);
    const b = mask(after);
    expect(a.value !== b.value, slot).toBe(true);
    before = a.masked;
    after = b.masked;
  }
  expect(before === after, "no changes outside the stated slots").toBe(true);
}

// Changing just the page id or step id can also remove the page from a
// process. Check the original relationship, the map and both consequences
// of the edit independently of the full template comparison.
async function checkMembership(pageId: string, step: string): Promise<void> {
  const member = pageId === step;
  const read = (selector: string) => page.locator(selector).allTextContents();
  expect(await read('[data-slot="s4-page[0]-id"]')).toEqual([pageId]);
  expect(await read('[data-slot="s4-process[0]-step[0]"]')).toEqual([step]);
  expect(await read(".journey ol .mapName")).toEqual(member ? [pageId] : []);
  expect(await read(".journey ol .mapMissing strong")).toEqual(member ? [] : [step]);
  expect(await read(".journey ul.separate .mapName")).toEqual(member ? [] : [pageId]);
  expect(await read(".pagePanel .belongs span")).toEqual(member ? ["Process"] : []);
  expect(await read('[data-slot="ux-missing"]')).toEqual([member ? "0" : "1"]);
  expect(await read("#missing > p")).toEqual(member ? [] : [step + " · Process"]);
}

// Insert the saved text *after* constructing the schema-defaulted sample.
const urlFields: [string, (sample: SampleFile, value: string) => void][] = [
  ["s4-page[0]-url", (s, v) => { s.pages[0]!.url = v; }],
  ["s4-page[0]-expect-url", (s, v) => { s.pages[0]!.expect!.url = v; }],
  ["s4-page[0]-state[0]-expect-url", (s, v) => { s.pages[0]!.states[0]!.expect.url = v; }],
  ["s4-page[0]-state[0]-step[0]-url", (s, v) => { s.pages[0]!.states[0]!.steps[0] = { navigate: v }; }],
  ["s4-document[0]-url", (s, v) => { s.documents[0]!.url = v; }],
];

for (const lang of ["en", "fr"] as const) {
  describe(`HTML and CSV privacy, R6/R9/R19 on every row (${lang})`, () => {
    for (const [name, make] of reportRows) {
      it(name, async () => {
        const fixture = make();
        const { html, csv } = await checkPair(fixture, lang);
        if (fixture.journey) await checkJourney(page, lang, fixture.journey);
        for (const [marker, count] of Object.entries(fixture.occurrenceCounts ?? {})) {
          expect(html.split(marker).length - 1, prefixOf(marker)).toBe(count);
        }
        if (fixture.unicode) {
          // HTML cannot parse U+0000. Its reversible display must distinguish
          // U+FFFD, literal U+2400 followed by 0, and a real NUL.
          const displayed = "CRLF\r\nCR\rLF\nNUL␀0 replacement� symbol␀␀0 emoji😀";
          expect(await page.locator('[data-slot="s1-page[0]"]').textContent()).toBe(displayed);
          expect(csv.includes(Buffer.from(UNICODE_INPUT))).toBe(true);
        }
      });
    }
  });

  describe(`qx271–272 (R21) one sample field at a time (${lang})`, () => {
    let base: Awaited<ReturnType<typeof checkPair>>;
    let outside: Awaited<ReturnType<typeof checkPair>>;
    beforeAll(async () => {
      base = await checkPair(pairFixture(), lang);
      await checkMembership("home", "home");
      outside = await checkPair(pairFixture(undefined, undefined, true), lang);
      await checkMembership("home", "outside");
    }, 60_000);

    for (const [slot, set] of urlFields) {
      it(`preserves the saved URL in ${slot}`, async () => {
        const fixture = pairFixture();
        const plain = "https://example.invalid/abc";
        const original = "  \thttps://example.invalid/a\r\nb\tc \n";
        set(fixture.run.sample, plain);
        const first = await checkPair(fixture, lang);
        const normalized = structuredClone(fixture.run);
        set(fixture.run.sample, original);
        const second = await checkPair(fixture, lang, normalized);
        expect(await page.locator(`[data-slot="${slot}"]`).textContent()).toBe(original);
        const refs = slot === "s4-document[0]-url" ? ["ref-document[0]-use[0]"] : [];
        compareSlots(first.html, second.html, [slot, ...refs]);
        expect(second.csv.equals(first.csv)).toBe(true);
      });
    }

    for (const [path, value, ...slots] of sampleChanges) {
      it(path + (value === undefined ? " absent" : ""), async () => {
        const other = await checkPair(pairFixture(path, value), lang);
        // Only a page id can influence this fixture's CSV (the column header).
        expect(other.csv.equals(base.csv)).toBe(path !== "pages.0.id");
        if (path === "pages.0.id" || path === "processes.0.steps.0") {
          const pageId = path === "pages.0.id" ? "other" : "home";
          await checkMembership(pageId, path === "pages.0.id" ? "home" : "other");
          // Repeat the same one-field edit with an already absent step.
          // The map stays structurally identical, so account for every byte.
          const stable = await checkPair(pairFixture(path, value, true), lang);
          await checkMembership(pageId, path === "pages.0.id" ? "outside" : "other");
          expect(stable.csv.equals(outside.csv)).toBe(path !== "pages.0.id");
          compareSlots(outside.html, stable.html, slots);
        } else if (value === undefined) {
          const expected = base.html.replace(FIXED_TEXT.sessionFileNamed[lang], FIXED_TEXT.sessionFileNone[lang]);
          expect(expected !== base.html && other.html === expected).toBe(true);
        } else if (slots.length === 0) {
          expect(other.bytes.equals(base.bytes)).toBe(true);
        } else if (path.endsWith(".steps.1")) {
          // Changing the action changes the operand label and path. The
          // operand text and all other bytes must remain identical.
          const prefix = slots[0]!.slice(0, -"-action".length);
          const operand = (label: string, key: string) => `<dt>${label}</dt><dd><span data-slot="${prefix}-${key}">`;
          const expected = base.html.replace(operand(lang === "fr" ? "Sélecteur" : "Locator", "locator"), operand("URL", "url"));
          expect(expected !== base.html).toBe(true);
          compareSlots(expected, other.html, slots);
        } else {
          compareSlots(base.html, other.html, slots);
        }
      });
    }
  });
}
