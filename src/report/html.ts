/** A self-contained report of an accepted run. No file, network or browser access.
 * See report structure §3 and privacy design §§3.1, 5.1. */
import type { RunFile } from "../schema/run.ts";
import type { Catalogue } from "./catalogue.ts";
import { fields, escapeText } from "./html-fields.ts";
import { inventory, executions } from "./html-inventory.ts";
import { results } from "./html-results.ts";
import { REPORT_CSS } from "./html-style.ts";
import { REPORT_CSP } from "./html-text.ts";
import {
  REASON_LABELS, SAMPLE_UNVERIFIABLE_TEXT, STATUS_LABELS, STATUS_LETTERS, WHAT_THIS_IS_NOT_TEXT, type Lang,
} from "./text.ts";

function statements(run: RunFile, lang: Lang): string {
  const { field, label, list, reason, slot, values } = fields(lang);
  const { covered, notCovered } = run.statements;
  const count = run.targets.filter(t => t.sessionLoaded).length;
  function entry(id: string, record: typeof notCovered.testsForReview[number]
    | typeof notCovered.testsNotTested[number] | typeof notCovered.targetsNotExamined[number]) {
    return ("test" in record ? `${label("test")} ${slot(`${id}-test`, record.test)} · ` : "")
      + `${label("target")} ${slot(`${id}-target`, record.targetId)} · ${reason(`${id}-reason`, record.reason)}`;
  }
  return `<h3>${label("coveredHeading")}</h3><dl>`
    + field("rulesetId", "s1-ruleset-id", covered.ruleset.id)
    + field("rulesetVersion", "s1-ruleset-version", covered.ruleset.version)
    + values("pageExamined", "s1-page", covered.pagesExamined)
    + values("targetExamined", "s1-target", covered.targetsExamined)
    + field("testsDecided", "s1-tests-decided", covered.testsDecided)
    + `<dt>${label("sessionCount")}</dt><dd>${count}</dd></dl>`
    + `<p>${label("testsDecidedNote")}</p><h3>${label("notCoveredHeading")}</h3>`
    + `<p><a href="#limits">${label("skip")}</a></p>`
    + `<h4>${label("testForReview")}</h4>${list("s1-review", notCovered.testsForReview, entry)}`
    + `<h4>${label("testNotTested")}</h4>${list("s1-nottested", notCovered.testsNotTested, entry)}`
    + `<h4>${label("targetNotExamined")}</h4>${list("s1-notexamined", notCovered.targetsNotExamined, entry)}`
    + `<h4 id="limits">${label("sampleUnverifiableHeading")}</h4><ul>`
    + SAMPLE_UNVERIFIABLE_TEXT.map(s => `<li>${escapeText(s[lang])}</li>`).join("")
    + `</ul><h3>${label("whatThisIsNotHeading")}</h3><p class="notice">${escapeText(WHAT_THIS_IS_NOT_TEXT[lang])}</p>`;
}

function legend(lang: Lang): string {
  const { label } = fields(lang);
  return `<p>${label("legendLetters")}</p><p>${label("legendNt")}</p><p>${label("legendAggregates")}</p>`
    + `<h3>${label("statuses")}</h3><dl>`
    + Object.entries(STATUS_LABELS).map(([code, name]) =>
      `<dt>${STATUS_LETTERS[code as keyof typeof STATUS_LABELS]} · <code>${code}</code></dt><dd>${escapeText(name[lang])}</dd>`).join("")
    + `</dl><h3>${label("reasons")}</h3><dl>`
    + Object.entries(REASON_LABELS).map(([code, name]) =>
      `<dt><code>${code}</code></dt><dd>${escapeText(name[lang])}</dd>`).join("")
    + `</dl><p>${label("encoding")}</p>`;
}

function manifest(m: RunFile["manifest"], lang: Lang): string {
  const { field } = fields(lang);
  return `<dl>${field("tool", "s3-tool", m.toolVersion)}</dl>`
    + m.rulesets.map((ruleset, i) => {
      const id = `s3-ruleset[${i}]`;
      return `<dl id="${id}">` + field("rulesetId", `${id}-id`, ruleset.id)
        + field("rulesetVersion", `${id}-version`, ruleset.version)
        + field("commit", `${id}-commit`, ruleset.sourceCommit) + "</dl>";
    }).join("")
    + "<dl>" + field("axe", "s3-axe", m.versions.axeCore)
    + field("playwright", "s3-playwright", m.versions.playwright)
    + field("browser", "s3-browser", m.versions.browser)
    + field("os", "s3-os", m.os) + field("locale", "s3-locale", m.locale)
    + field("start", "s3-start", m.startedAt) + field("end", "s3-end", m.endedAt) + "</dl>";
}

export function renderReportHtml(run: RunFile, catalogue: Catalogue, lang: Lang): string {
  const { label } = fields(lang);
  const { grid, details } = results(run, catalogue, lang);
  const sections = [
    [label("s1Title"), statements(run, lang)],
    [label("s2Title"), legend(lang)],
    [label("s3Title"), manifest(run.manifest, lang)],
    [label("s4Title"), inventory(run, lang)],
    [label("s5Title"), executions(run.targets, lang)],
    [label("s6Title"), `<p>${label("gridGuide")}</p>${grid}`],
    [label("s7Title"), details],
  ] as const;
  return `<!doctype html><html lang="${lang}"><head><meta http-equiv="Content-Security-Policy" content="${REPORT_CSP}">`
    + `<meta charset="utf-8"><title>${label("title")} · rgaa-assist</title><style>${REPORT_CSS}</style></head>`
    + `<body><header><p>rgaa-assist</p><h1>${label("title")}</h1>`
    + `<nav id="contents" aria-label="${label("contents")}"><ol>`
    + sections.map(([title], i) => `<li><a href="#s${i + 1}">${title}</a></li>`).join("")
    + "</ol></nav></header><main>"
    + sections.map(([title, body], i) =>
      `<section id="s${i + 1}"><h2>${i + 1} · ${title}</h2><a href="#contents">${label("back")}</a>${body}</section>`).join("")
    + "</main><footer>RGAA 4.1.2, DINUM · Licence Ouverte 2.0</footer></body></html>";
}
