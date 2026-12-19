/** Shared CSV oracle for the two M4 suites (report structure §2, privacy design §§3.2 and 5.3).
 * Letters are specified by each fixture independently of the reporter and reducer.
 */
import { FIXED_TEXT, SAMPLE_UNVERIFIABLE_TEXT, type Lang } from "../../src/report/text.ts";
import { readHarnessCatalogue, titleAfterG5 } from "./report-consistency.ts";

type Any = Record<string, any>;
const CATALOGUE = readHarnessCatalogue();
export const FORMULA_FIRST = /^[=+\-@\t\r]/;

/** Expected grid letters per criterion, one per sample page in sample order; criteria not listed are NT. */
export type Letters = Record<string, string[]>;

// ---------------------------------------------------------------------------
// The CSV oracle (structure section 2; privacy design 3.2)
// ---------------------------------------------------------------------------

/** A strict RFC 4180 reader: BOM first, CRLF record ends, a final CRLF. Throws on anything else. */
export function parseCsv(buf: Buffer): { rows: string[][]; allQuoted: boolean } {
  if (!(buf[0] === 0xef && buf[1] === 0xbb && buf[2] === 0xbf)) throw new Error("csv: no UTF-8 BOM");
  // We consumed the signature ourselves. Preserve every subsequent U+FEFF.
  const s = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(buf.subarray(3));
  if (s.startsWith("\uFEFF")) throw new Error("csv: duplicate UTF-8 BOM");
  const rows: string[][] = [];
  let allQuoted = true;
  let i = 0;
  let row: string[] = [];
  while (i < s.length) {
    let field = "";
    if (s[i] === '"') {
      i += 1;
      for (;;) {
        if (i >= s.length) throw new Error("csv: unterminated quoted field");
        if (s[i] === '"') {
          if (s[i + 1] === '"') {
            field += '"';
            i += 2;
            continue;
          }
          i += 1;
          break;
        }
        field += s[i];
        i += 1;
      }
    } else {
      allQuoted = false;
      while (i < s.length && s[i] !== "," && s[i] !== "\r") {
        if (s[i] === '"' || s[i] === "\n") throw new Error("csv: quote or LF in an unquoted field");
        field += s[i];
        i += 1;
      }
    }
    row.push(field);
    if (s[i] === ",") {
      i += 1;
      if (i >= s.length) throw new Error("csv: a comma ends the file");
      continue;
    }
    if (s[i] === "\r" && s[i + 1] === "\n") {
      rows.push(row);
      row = [];
      i += 2;
      continue;
    }
    throw new Error("csv: a field is not followed by a comma or CRLF");
  }
  if (row.length !== 0) throw new Error("csv: the last record has no CRLF");
  return { rows, allQuoted };
}

/** Privacy design 3.2 item 2, for a cell whose value comes from `run.json` or the catalogue. */
const dyn = (v: string): string => (FORMULA_FIRST.test(v) ? `'${v}` : v);

/** Reviewed text for the limits of the report and every reason used in these fixtures. */
const CLAIM = {
  en: "This report is not a compliance declaration and cannot be used as one. A conformance statement requires a complete audit by a competent person, inside the organisation or outside it.",
  fr: "Ce rapport n’est pas une déclaration de conformité et ne peut pas en tenir lieu. Une déclaration de conformité exige un audit complet, réalisé par une personne compétente, interne ou externe à l’organisation.",
};
const REASONS: Record<string, Record<Lang, string>> = {
  no_check: { en: "No check exists for this test.", fr: "Aucune vérification n’existe pour ce test." },
  alternative_unresolved: {
    en: "A requirement is unresolved: no check could settle it.",
    fr: "Une exigence reste non résolue : aucune vérification n’a pu la trancher.",
  },
  checks_disagree: { en: "Checks disagree.", fr: "Les vérifications se contredisent." },
  prerequisite_unmet: {
    en: "A prerequisite was not met for this target in this run.",
    fr: "Un prérequis n’était pas rempli pour cette cible lors de cette exécution.",
  },
  model_disabled: { en: "The model check is turned off.", fr: "La vérification par modèle est désactivée." },
  judgment_required: { en: "The test needs human judgment.", fr: "Le test demande un jugement humain." },
  not_enabled: {
    en: "The tool's checks for this test are not enabled to decide it.",
    fr: "Les vérifications de l’outil pour ce test ne sont pas activées pour le trancher.",
  },
  assistive_tech_required: {
    en: "Needs testing with a screen reader or other assistive technology.",
    fr: "Demande un test avec un lecteur d’écran ou une autre technologie d’assistance.",
  },
  scope_unreadable: {
    en: "Part of the page could not be read, such as a frame.",
    fr: "Une partie de la page n’a pas pu être lue, par exemple un cadre.",
  },
  check_error: { en: "A check ended with an error.", fr: "Une vérification s’est terminée en erreur." },
  target_not_established: { en: "The target could not be established.", fr: "La cible n’a pas pu être établie." },
  expect_already_met: {
    en: "The expected state was already met before the steps ran.",
    fr: "L’état attendu était déjà atteint avant l’exécution des étapes.",
  },
  cannot_tell: { en: "A check could not tell.", fr: "Une vérification n’a pas pu conclure." },
  missing_observation: {
    en: "An observation the test needs is missing.",
    fr: "Une observation nécessaire au test est manquante.",
  },
};

/** The whole expected grid, built from the fixture, the catalogue and section 2. */
export function expectedRows(run: Any, lang: Lang, letters: Letters): string[][] {
  const t = (k: keyof typeof FIXED_TEXT): string => FIXED_TEXT[k][lang];
  const label = (r: string): string => REASONS[r]![lang];
  const { covered, notCovered } = run.statements;
  const none = t("none");
  const rows: string[][] = [];
  rows.push([t("coveredHeading")]);
  rows.push([t("rulesetId"), dyn(covered.ruleset.id)]);
  rows.push([t("rulesetVersion"), dyn(covered.ruleset.version)]);
  for (const p of covered.pagesExamined) rows.push([t("pageExamined"), dyn(p)]);
  for (const id of covered.targetsExamined) rows.push([t("targetExamined"), dyn(id)]);
  rows.push([t("testsDecided"), String(covered.testsDecided), t("testsDecidedNote")]);
  rows.push([t("notCoveredHeading")]);
  if (notCovered.testsForReview.length === 0) rows.push([t("testForReview"), none]);
  for (const e of notCovered.testsForReview) rows.push([t("testForReview"), dyn(e.test), dyn(e.targetId), e.reason, label(e.reason)]);
  if (notCovered.testsNotTested.length === 0) rows.push([t("testNotTested"), none]);
  for (const e of notCovered.testsNotTested) rows.push([t("testNotTested"), dyn(e.test), dyn(e.targetId), e.reason, label(e.reason)]);
  if (notCovered.targetsNotExamined.length === 0) rows.push([t("targetNotExamined"), none]);
  for (const e of notCovered.targetsNotExamined) rows.push([t("targetNotExamined"), dyn(e.targetId), e.reason, label(e.reason)]);
  for (const sentence of SAMPLE_UNVERIFIABLE_TEXT) rows.push([t("sampleUnverifiableHeading"), sentence[lang]]);
  rows.push([t("whatThisIsNotHeading"), CLAIM[lang]]);
  for (const k of ["legendLetters", "legendNt", "legendSharedElements", "legendWhereDetails"] as const) rows.push([t("legendHeading"), t(k)]);
  const pages: string[] = run.sample.pages.map((p: Any) => p.id);
  rows.push(["Critères", "Éléments transverses", ...pages.map(dyn)]);
  for (const c of CATALOGUE) {
    const l = letters[c.id] ?? pages.map(() => "NT");
    if (l.length !== pages.length) throw new Error("letters per page");
    rows.push([dyn(`${c.id} ${titleAfterG5(c.title)}`), "NT", ...l]);
  }
  return rows;
}
