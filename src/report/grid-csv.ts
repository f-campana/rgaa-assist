/**
 * The content of `grid.csv` (report structure section 2; privacy design 3.2).
 *
 * A pure function of an accepted run (`checkRun`: schema, catalogue match and
 * C1 to C8 already passed), the catalogue and the report language. It writes
 * nothing: writing and publishing are elsewhere (P6, P7).
 *
 * Rows, in order: the covered statement, the not-covered statement, "what
 * this is not", the legend, the header, one row per catalogue criterion in
 * official order. Fixed text comes from `text.ts` only. Values from `run.json`
 * are written as they are, never translated.
 *
 * CSV rules (privacy design 3.2): UTF-8 with a BOM; every cell quoted, quotes
 * doubled (RFC 4180), rows ended by CRLF; a cell whose value comes from
 * `run.json` or the catalogue and starts with `=`, `+`, `-`, `@`, tab or CR
 * gets one leading `'`, and nothing else in any value changes.
 */
import type { RunFile } from "../schema/run.ts";
import type { Status } from "../schema/common.ts";
import type { Catalogue } from "./catalogue.ts";
import {
  FIXED_TEXT,
  GRID_HEADER,
  REASON_LABELS,
  SAMPLE_UNVERIFIABLE_TEXT,
  SHARED_ELEMENTS_CELL,
  STATUS_LETTERS,
  WHAT_THIS_IS_NOT_TEXT,
  catalogueTitleText,
  type Lang,
  type ReasonCode,
} from "./text.ts";

/** U+FEFF, written first so spreadsheets read the file as UTF-8. */
export const CSV_BOM = "﻿";
const ROW_END = "\r\n";

/** The first characters that a spreadsheet may read as a formula (Q96 a). */
const FORMULA_START = /^[=+\-@\t\r]/;

/** A cell of fixed text from `text.ts`, written as it is. */
interface FixedCell {
  readonly fixed: string;
}
/** A cell whose value comes from `run.json` or the catalogue: the formula rule applies. */
interface DynamicCell {
  readonly value: string;
}
type Cell = FixedCell | DynamicCell;

const fixed = (s: string): Cell => ({ fixed: s });
const dyn = (s: string): Cell => ({ value: s });

/** The formula rule of privacy design 3.2: one leading `'`, nothing else changed. */
export function guardFormula(value: string): string {
  return FORMULA_START.test(value) ? `'${value}` : value;
}

function quote(s: string): string {
  return `"${s.replaceAll('"', '""')}"`;
}

function cellText(c: Cell): string {
  return "fixed" in c ? c.fixed : guardFormula(c.value);
}

/**
 * G2 (a): the report language when `--lang` is absent is the sample's
 * `project.reportLanguage`, which the sample schema defaults to `en`.
 */
export function defaultReportLanguage(run: RunFile): Lang {
  return run.sample.project.reportLanguage ?? "en";
}

/** The first cell of a criterion row: the id and its French title after G5 (a). */
export function criterionCellValue(id: string, title: string): string {
  return `${id} ${catalogueTitleText(title)}`;
}

/** The grid letter of a level-3 status (section 2 item 6); G4: no level-3 entry is NT. */
function letter(status: Status | undefined): string {
  return STATUS_LETTERS[status ?? "not_tested"];
}

function rows(run: RunFile, catalogue: Catalogue, lang: Lang): Cell[][] {
  const t = (k: keyof typeof FIXED_TEXT) => FIXED_TEXT[k][lang];
  const reason = (r: ReasonCode) => REASON_LABELS[r][lang];
  const { covered, notCovered } = run.statements;
  const out: Cell[][] = [];

  // 1. Covered statement.
  out.push([fixed(t("coveredHeading"))]);
  out.push([fixed(t("rulesetId")), dyn(covered.ruleset.id)]);
  out.push([fixed(t("rulesetVersion")), dyn(covered.ruleset.version)]);
  if (covered.pagesExamined.length === 0) out.push([fixed(t("pageExamined")), fixed(t("none"))]);
  for (const p of covered.pagesExamined) out.push([fixed(t("pageExamined")), dyn(p)]);
  if (covered.targetsExamined.length === 0) out.push([fixed(t("targetExamined")), fixed(t("none"))]);
  for (const id of covered.targetsExamined) out.push([fixed(t("targetExamined")), dyn(id)]);
  out.push([fixed(t("testsDecided")), dyn(String(covered.testsDecided)), fixed(t("testsDecidedNote"))]);

  // 2. Not-covered statement.
  out.push([fixed(t("notCoveredHeading"))]);
  if (notCovered.testsForReview.length === 0) out.push([fixed(t("testForReview")), fixed(t("none"))]);
  for (const e of notCovered.testsForReview) {
    out.push([fixed(t("testForReview")), dyn(e.test), dyn(e.targetId), dyn(e.reason), fixed(reason(e.reason))]);
  }
  if (notCovered.testsNotTested.length === 0) out.push([fixed(t("testNotTested")), fixed(t("none"))]);
  for (const e of notCovered.testsNotTested) {
    out.push([fixed(t("testNotTested")), dyn(e.test), dyn(e.targetId), dyn(e.reason), fixed(reason(e.reason))]);
  }
  if (notCovered.targetsNotExamined.length === 0) out.push([fixed(t("targetNotExamined")), fixed(t("none"))]);
  for (const e of notCovered.targetsNotExamined) {
    out.push([fixed(t("targetNotExamined")), dyn(e.targetId), dyn(e.reason), fixed(reason(e.reason))]);
  }
  for (const s of SAMPLE_UNVERIFIABLE_TEXT) out.push([fixed(t("sampleUnverifiableHeading")), fixed(s[lang])]);

  // 3. What this is not.
  out.push([fixed(t("whatThisIsNotHeading")), fixed(WHAT_THIS_IS_NOT_TEXT[lang])]);

  // 4. Legend.
  for (const k of ["legendLetters", "legendNt", "legendSharedElements", "legendWhereDetails"] as const) {
    out.push([fixed(t("legendHeading")), fixed(t(k))]);
  }

  // 5. Header.
  const pages = run.sample.pages.map((p) => p.id);
  out.push([fixed(GRID_HEADER.criteria), fixed(GRID_HEADER.sharedElements), ...pages.map(dyn)]);

  // 6. One row per catalogue criterion, in official order.
  const level3 = new Map<string, Status>();
  for (const r of run.reduced) {
    if (r.ruleset !== catalogue.rulesetId) continue;
    for (const e of r.criterionOnPageInProcess) level3.set(`${e.criterion}\u0000${e.pageId}`, e.status);
  }
  for (const c of catalogue.criteria) {
    out.push([
      dyn(criterionCellValue(c.id, c.title)),
      fixed(SHARED_ELEMENTS_CELL),
      ...pages.map((p) => fixed(letter(level3.get(`${c.id}\u0000${p}`)))),
    ]);
  }
  return out;
}

/** The whole `grid.csv` content, BOM first. Encode it as UTF-8 to write it. */
export function renderGridCsv(run: RunFile, catalogue: Catalogue, lang: Lang): string {
  const body = rows(run, catalogue, lang)
    .map((row) => row.map((c) => quote(cellText(c))).join(",") + ROW_END)
    .join("");
  return CSV_BOM + body;
}
