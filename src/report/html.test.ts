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
    expect(report.includes('data-slot="s4-project-name">&lt;/span&gt;&lt;script&gt;&amp;lt;&#13;\n␀0␀␀0�🚀</span>')).toBe(true);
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
    expect(report.includes('href="#s7-r[0]-p[1]"')).toBe(true);
    expect(report.split(FIXED_TEXT.sessionNotice[lang])).toHaveLength(3); // S5 and S7
  });

  it("provides unique destinations for all navigation and covers every catalogue-page pair, including G4", () => {
    const report = html(build(NONE), lang);
    const ids = [...report.matchAll(/ id="([^"]+)"/g)].map(m => m[1]!);
    const destinations = new Set(ids);
    expect(destinations.size).toBe(ids.length);
    expect(ids.filter(id => id.startsWith("s6-i["))).toHaveLength(106 * 3);
    expect(destinations.has("s6-i[1]-j[2]")).toBe(true);
    expect(destinations.has("s7-r[0]-p[4]")).toBe(false);
    const links = [...report.matchAll(/ href="([^"]+)"/g)].map(m => m[1]!);
    expect(links).toContain("#s6-i[1]-j[1]");
    expect(links.every(link => link.startsWith("#") && destinations.has(link.slice(1)))).toBe(true);
  });
});
