/**
 * M4 P10. Run alone with node scripts/check-report-working-set.ts.
 * Only the fixed, synthetic working set reviewed for local URLs. Each ordinary
 * audit gets a fresh output directory. Compare saved results with M3 step 11
 * and read back BOTH reports before discarding the per-case files.
 */
import assert from "node:assert/strict";
import { lstatSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { allProviders } from "../src/checks/index.ts";
import { launchBrowser, runAudit } from "../src/engine/index.ts";
import { serveFixture } from "../src/engine/testing/index.ts";
import { loadCorpus } from "../src/evaluation/corpus.ts";
import { loadRgaa412 } from "../src/rulesets/rgaa-4.1.2/index.ts";
import { RunFileSchema, caseMatches } from "../src/schema/index.ts";
import { expectedRows, parseCsv } from "../tests/privacy/report-csv-oracle.ts";
import { checkReportHtml, makeReportPage } from "../tests/privacy/report-html-oracle.ts";

const corpus = loadCorpus(join(import.meta.dirname, "..", "corpus", "working"));
assert.equal(corpus.hash, "c08d0a84f8199c78b592478cb79e54eee6bcf1fda3a458332551e21478ab6544",
  "Working fixtures changed. Review their local origins and baseline before running.");
assert.equal(corpus.cases.length, 97);
const baseline = {
  matched: 97, evidence: 8868, redactions: 278, snippets: 84, locators: 80, maskedItems: 109,
  withheldNotes: 55, withheldFingerprints: 1, unknownContext: 0, errors: 0,
  csv: 97, html: 97,
};
const counts = {
  matched: 0, evidence: 0, redactions: 0, snippets: 0, locators: 0, maskedItems: 0,
  withheldNotes: 0, withheldFingerprints: 0, unknownContext: 0, errors: 0,
  csv: 0, html: 0,
};
const start = performance.now();
const plugin = loadRgaa412();
const providers = allProviders();
const browser = await launchBrowser();
try {
  const page = await makeReportPage(browser);
  for (const [index, fixture] of corpus.cases.entries()) {
    const c = fixture.case;
    assert.equal(c.kind, "test");
    const entry = plugin.coverage.entries.get(c.test);
    assert(entry && entry.candidate !== "none");
    const lang = index % 2 === 0 ? "en" : "fr";
    const dir = mkdtempSync(join(tmpdir(), "rgaa-p10-"));
    try {
      const samplePath = join(dir, "sample.json");
      const outDir = join(dir, "out");
      const server = await serveFixture(fixture.dir);
      try {
        writeFileSync(samplePath, JSON.stringify({
          project: { name: "Synthetic working case", ruleset: "rgaa-4.1.2", reportLanguage: lang },
          pages: [{ id: c.id, url: server.url(c.files[0]!), kinds: ["home"] }],
        }));
        const result = await runAudit({ samplePath, outDir, providers });
        assert.equal(result.exitCode, 0, c.id + " audit or publication failed");
      } finally {
        await server.close();
      }
      assert.deepEqual(readdirSync(outDir).sort(), ["evidence", "grid.csv", "report.html", "run.json"]);
      assert(lstatSync(join(outDir, "evidence")).isDirectory());
      assert.deepEqual(readdirSync(join(outDir, "evidence")), []);
      for (const name of ["run.json", "grid.csv", "report.html"]) assert(lstatSync(join(outDir, name)).isFile());
      const run = RunFileSchema.parse(JSON.parse(readFileSync(join(outDir, "run.json"), "utf8")));
      assert.equal(run.targets.length, 1);
      const target = run.targets[0]!;
      assert(target.established && target.targetId === c.id + "/initial");
      assert.equal(run.effectiveLevels.length, 1);
      const levels = run.effectiveLevels[0]!.levels;
      assert.equal(levels.length, 258);
      assert(levels.every(l => l.enabled === "none" && l.effective === "none"));
      assert.equal(run.statements.covered.testsDecided, 0);
      assert.equal(run.evidenceFiles.length, 0);
      for (const link of entry.links) assert(run.observations.some(o => o.checkId === link.check), c.id);
      // Match the evaluation harness. The candidate copy exists only in memory.
      const derived = plugin.deriveFindings({
        target, observations: run.observations,
        entries: [{ entry: { ...entry, enabled: entry.candidate }, level: entry.candidate }],
      });
      assert(derived.ok && derived.findings.length === 1, c.id);
      const f = derived.findings[0]!;
      assert(caseMatches(c.expected[entry.candidate], {
        kind: "finding", status: f.status, complete: f.complete,
        ...(f.reason === undefined ? {} : { reason: f.reason }),
      }), c.id + " changed outcome");
      counts.matched++;
      for (const obs of run.observations) {
        if (obs.outcome === "error") counts.errors++;
        if (obs.evidence[0]?.note?.includes("withheld fingerprint part(s)")) counts.withheldFingerprints++;
        for (const e of obs.evidence) {
          counts.evidence++;
          counts.redactions += e.redactions ?? 0;
          const snippet = e.snippet?.includes("[redacted]");
          const locator = e.locator?.includes("[redacted]");
          if (snippet) counts.snippets++;
          if (locator) counts.locators++;
          if (snippet || locator) counts.maskedItems++;
          if (e.note?.includes("fields withheld.")) counts.withheldNotes++;
          if (e.note?.includes("context could not be established")) counts.unknownContext++;
        }
      }
      const grid = parseCsv(readFileSync(join(outDir, "grid.csv")));
      assert(grid.allQuoted);
      assert.deepEqual(grid.rows, expectedRows(run, lang, {}), c.id + " CSV differs");
      counts.csv++;
      await checkReportHtml(page, readFileSync(join(outDir, "report.html"), "utf8"), run, lang);
      counts.html++;
      if (counts.html % 10 === 0) console.log(counts.html + " / 97 paired reports checked");
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }
} finally {
  await browser.close();
}
console.log(JSON.stringify({ hash: corpus.hash, counts, seconds: Math.round(performance.now() - start) / 1000 }));
assert.deepEqual(counts, baseline);
