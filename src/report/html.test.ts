/** Focused source checks. The independent privacy harness checks parsed DOM locations. */
import { describe, expect, it } from "vitest";
import { build, NONE, SEVERAL, type Run } from "../../tests/fixtures/grid-run.ts";
import { toBytes } from "../../tests/fixtures/report-run.ts";
import { renderReportHtml } from "./html.ts";
import { checkRun } from "./input.ts";
import { FIXED_TEXT, LANGS, WHAT_THIS_IS_NOT_TEXT, type Lang } from "./text.ts";

function html(run: Run, lang: Lang) {
  const checked = checkRun(toBytes(run));
  if (!checked.ok) throw new Error("HTML fixture refused");
  return renderReportHtml(checked.run, checked.catalogue, lang);
}

describe.each(LANGS)("report.html (%s)", lang => {
  it("preserves text boundaries, carriage returns and distinct null, null symbol and replacement characters", () => {
    const run = build(SEVERAL);
    run.sample.project.name = '</span><script>&lt;\r\n\0␀0�🚀';
    const report = html(run, lang);
    for (const name of ["s0-name", "s4-project-name"]) {
      expect(report.includes(`data-slot="${name}">&lt;/span&gt;&lt;script&gt;&amp;lt;&#13;\n␀0␀␀0�🚀</span>`)).toBe(true);
    }
    expect(report.includes('data-slot="s1-page[5]">&#13;CR</span>')).toBe(true);
    expect(report.includes("<script>")).toBe(false);
    expect(report.includes(WHAT_THIS_IS_NOT_TEXT[lang])).toBe(true);
    expect(report.includes(FIXED_TEXT.legendLetters[lang])).toBe(true);
  });

  it("renders withheld fields identically for different values and distinguishes absent fields from false", () => {
    const run = build(NONE);
    run.sample.session = { storageState: "/private/withheld" };
    const fill = { locator: "textbox", value: "withheld-text" };
    run.sample.pages[0].states[0].steps = [{ fill }];
    const before = html(run, lang);
    run.sample.session.storageState = "other";
    fill.value = "";
    expect(html(run, lang) === before).toBe(true);
    expect(before.includes("withheld")).toBe(false);
    expect(before.includes(FIXED_TEXT.valueNotShown[lang])).toBe(true);
    expect(before.includes(FIXED_TEXT.sessionFileNamed[lang])).toBe(true);
    expect(before.includes('data-slot="s5-target[0]-expect-before"')).toBe(false);
    expect(before.includes(`data-slot="s5-target[1]-expect-before">${FIXED_TEXT.no[lang]}</span>`)).toBe(true);
  });

  it("preserves array positions across different orders and renders a shared observation once per linking finding", () => {
    const run = build(NONE);
    run.reduced[0].criterionOnPageInProcess.reverse();
    run.observations.reverse();
    run.observations[1].evidence[0].note = "shared-note";
    run.observations[0].evidence[0].note = "no-block-note";
    run.findings[2].observations.push(run.observations[1].id);
    run.targets[2].sessionLoaded = true;
    const report = html(run, lang);
    const slots = [...report.matchAll(/data-slot="([^"]+)">shared-note<\/span>/g)].map(m => m[1]);
    expect(slots).toEqual([2, 6, 10, 14, 18, 22, 26, 30].map(f =>
      `s7-r[0]-p[1]-t[2]-f[${f}]-o[1]-e[0]-note`));
    expect(report.includes("no-block-note")).toBe(false);
    expect(report.includes('data-slot="s6-r[0]-c[3]-page">Za.b_c-</span>')).toBe(true);
    expect(report.includes('id="s7-r[0]-p[1]"')).toBe(true);
    // Eight failed tests, one page-index target, one execution and one eligible S7 target.
    expect(report.split(FIXED_TEXT.sessionNotice[lang])).toHaveLength(12);
    expect(report.includes('<p class="sessionLine">')).toBe(true);
  });

  it("provides unique destinations for all navigation and covers every catalogue-page pair, including G4", () => {
    const run = build(NONE);
    run.statements.notCovered.testsForReview = [{ test: "1.2.1", targetId: "p/initial", reason: "no_check" }];
    const report = html(run, lang);
    const ids = [...report.matchAll(/ id="([^"]+)"/g)].map(m => m[1]!);
    const destinations = new Set(ids);
    expect(destinations.size).toBe(ids.length);
    expect(ids.filter(id => id.startsWith("s6-i["))).toHaveLength(106 * 3);
    expect(destinations.has("s6-i[1]-j[2]")).toBe(true);
    expect(destinations.has("s7-r[0]-p[4]")).toBe(false);
    const links = [...report.matchAll(/ href="([^"]+)"/g)].map(m => m[1]!);
    expect(links).toContain("#s6-i[1]-j[2]");
    expect(links).toContain("#s1-review[0]");
    expect(links.every(link => link.startsWith("#") && destinations.has(link.slice(1)))).toBe(true);
  });

  it("keeps every occurrence when the same request repeats within and across lists", () => {
    const run = build(NONE);
    const pair = { test: "1.2.1", targetId: "0/initial" };
    const manual = { ...pair, reason: "not_enabled" };
    run.statements.notCovered.testsForReview = [manual, manual];
    run.statements.notCovered.testsNotTested = [{ ...pair, reason: "check_error" }];
    const report = html(run, lang);
    // Criterion 1.2 on page 0, target 0/initial. Its first finding follows 8 × 4 tests for 1.1.
    const record = "s7-r[0]-p[3]-t[4]-f[32]";
    expect(report.match(/class="taskStart">.*?<a href="([^"]+)"/)?.[1]).toBe("#s1-review[0]");
    expect(report.split(`href="#${record}"`)).toHaveLength(4);
    const row = report.slice(report.indexOf(`id="${record}"`)).split("</li>")[0]!;
    expect([...row.matchAll(/href="#(s1-[^"]+)"/g)].map(m => m[1])).toEqual([
      "s1-review[0]", "s1-review[1]", "s1-nottested[0]",
    ]);
    expect([...row.matchAll(/data-slot="count-order\[\d+\]">(\d+)/g)].map(m => m[1])).toEqual(["1", "2", "3"]);
  });

  it("links to context when an eligible page lacks the requested finding", () => {
    const run = build(NONE);
    const target = run.reduced[0].criterionOnTarget[4];
    const test = target.tests[0];
    target.tests = target.tests.slice(1);
    // The fixture interleaves three targets per test. Removing 1.2.1
    // moves 1.2.2 for this target from finding 35 to finding 34.
    expect(run.findings[32]).toMatchObject({ test: "1.2.1", targetId: "0/initial" });
    run.findings.splice(32, 1);
    expect(run.findings[34]).toMatchObject({ test: "1.2.2", targetId: "0/initial" });
    run.statements.notCovered.testsForReview = [{ test, targetId: target.targetId, reason: "no_check" }];
    const report = html(run, lang);
    expect(report.includes('href="#s6-i[1]-j[0]" class="taskRef"')).toBe(true);
    expect(report.includes('id="s7-r[0]-p[3]-t[4]-f[34]"')).toBe(true);
    expect(report.includes('id="s7-r[0]-p[3]-t[5]-f[32]"')).toBe(true);
    expect(report.includes('id="s7-r[0]-p[3]-t[4]-f[32]"')).toBe(false);
    expect(report.includes('class="returnHome"')).toBe(true);
  });

  it("withholds even a failed finding when neither result admits evidence", () => {
    const run = build(NONE);
    run.statements.notCovered.testsForReview = [{ test: "1.1.1", targetId: "Za.b_c-/initial", reason: "no_check" }];
    const reduced = run.reduced[0];
    for (const rows of [reduced.criterionOnPage, reduced.criterionOnPageInProcess]) {
      Object.assign(rows[1], { status: "not_tested", reasons: ["check_error"], complete: false });
    }
    const observation = run.observations[2];
    observation.outcome = "fault";
    observation.evidence[0].note = "excluded observation";
    const report = html(run, lang);
    expect(report.includes("excluded observation")).toBe(false);
    expect(report.includes('class="faultBlock"')).toBe(false);
    expect(report.includes('href="#s6-i[0]-j[1]" class="taskRef"')).toBe(true);
    observation.evidence[0].note = "different excluded observation";
    expect(html(run, lang) === report).toBe(true);
  });

  it("only attributes a process failure to a local failure with a fault observation", () => {
    const run = build(NONE);
    const steps = ["0", "Za.b_c-"];
    run.sample.processes = [{ id: "join", name: "Inscription", steps }];
    const reduced = run.reduced[0];
    for (const row of reduced.criterionOnPageInProcess) {
      if (!steps.includes(row.pageId)) continue;
      row.processes = ["join"];
      row.pages = steps;
      if (row.criterion === "1.1") row.status = "failed";
    }
    const observation = run.observations[2];
    const hasSource = () => {
      const report = html(run, lang);
      expect(report.includes('class="faultBlock"')).toBe(true);
      return ["related mapEffect", "related pageEffect", "where", "impact"]
        .map(name => report.includes(`class="${name}"`));
    };
    // These edits all pass the relationship checks. A saved failed finding alone is insufficient.
    expect(hasSource()).toEqual([false, false, false, false]);
    observation.outcome = "fault";
    expect(hasSource()).toEqual([true, true, true, true]);
    Object.assign(reduced.criterionOnPage[1], { status: "needs_review", reasons: ["not_enabled"] });
    expect(hasSource()).toEqual([false, false, false, false]);
  });

  it("preserves an empty failed record and its referring task", () => {
    const run = build(NONE);
    run.findings[2].observations = [];
    run.statements.notCovered.testsForReview = [{ test: "1.1.1", targetId: "Za.b_c-/initial", reason: "no_check" }];
    const report = html(run, lang);
    const id = "s7-r[0]-p[1]-t[2]-f[2]";
    expect(report.includes(`href="#${id}" class="taskRef"`)).toBe(true);
    const state = report.slice(report.indexOf(`id="${id}"`)).split("</section>")[0]!;
    expect(state.includes(lang === "fr" ? "Aucune observation enregistrée pour ce test."
      : "No observation was recorded for this test.")).toBe(true);
    expect(state.includes('href="#s1-review[0]"')).toBe(true);
  });
});
