/**
 * Fixed text of the reports, in both report languages (report structure 4, 5).
 *
 * Every string here is fixed: it never holds a value from `run.json` or the
 * catalogue. Each one is a pair, `en` and `fr`, so a missing language is a
 * type error. The English statement sentences are imported from
 * `src/schema/statements.ts`, never copied.
 *
 * Criterion titles are not here: they are always the catalogue's French text,
 * after the G5 (a) transform below.
 */
import type { NeedsReviewReason, NotTestedReason, Status } from "../schema/common.ts";
import { SAMPLE_UNVERIFIABLE, WHAT_THIS_IS_NOT, type Statements } from "../schema/statements.ts";

export const LANGS = ["en", "fr"] as const;
export type Lang = (typeof LANGS)[number];

/** One fixed string in every report language. */
export type Pair = { readonly [L in Lang]: string };

/** The reason codes of `statements.notCovered.targetsNotExamined`. */
export type TargetNotExaminedReason = Statements["notCovered"]["targetsNotExamined"][number]["reason"];

/** Every reason code a report can show a label for. */
export type ReasonCode = NeedsReviewReason | NotTestedReason | TargetNotExaminedReason;

// ---------------------------------------------------------------------------
// Statements (spec 2.3, 7.5)
// ---------------------------------------------------------------------------

/** "What this is not", English from `statements.ts`. */
export const WHAT_THIS_IS_NOT_TEXT: Pair = {
  en: WHAT_THIS_IS_NOT,
  fr: "Ce rapport n’est pas une déclaration de conformité et ne peut pas en tenir lieu. Une déclaration de conformité exige un audit complet, réalisé par une personne compétente, interne ou externe à l’organisation.",
};

/** The four "cannot verify" sentences, in the order of `SAMPLE_UNVERIFIABLE`. */
export const SAMPLE_UNVERIFIABLE_TEXT: readonly [Pair, Pair, Pair, Pair] = [
  { en: SAMPLE_UNVERIFIABLE[0], fr: "Si les services et processus déclarés sont bien tous ceux du site." },
  { en: SAMPLE_UNVERIFIABLE[1], fr: "Si les pages marquées distinct_template représentent la diversité du site." },
  { en: SAMPLE_UNVERIFIABLE[2], fr: "Si les pages marquées random ont été choisies au hasard." },
  { en: SAMPLE_UNVERIFIABLE[3], fr: "Tout ce qui concerne les documents listés." },
];

// ---------------------------------------------------------------------------
// Labels and other fixed strings
// ---------------------------------------------------------------------------

export const FIXED_TEXT = {
  // Statement labels (structure section 2, items 1 to 3; S1).
  coveredHeading: { en: "What was covered", fr: "Ce qui a été couvert" },
  rulesetId: { en: "Ruleset id", fr: "Identifiant du référentiel" },
  rulesetVersion: { en: "Ruleset version", fr: "Version du référentiel" },
  pageExamined: { en: "Page examined", fr: "Page examinée" },
  targetExamined: { en: "Target examined", fr: "Cible examinée" },
  testsDecided: { en: "Tests decided", fr: "Tests tranchés" },
  testsDecidedNote: {
    en: "A count of the distinct tests that got passed, failed or not applicable on at least one examined target. It is never a share of a total.",
    fr: "Nombre de tests distincts ayant obtenu réussi, échoué ou non applicable sur au moins une cible examinée. Ce n’est jamais une part d’un total.",
  },
  notCoveredHeading: { en: "What was not covered", fr: "Ce qui n’a pas été couvert" },
  testForReview: { en: "Test left for review", fr: "Test laissé à une vérification humaine" },
  testNotTested: { en: "Test not tested", fr: "Test non testé" },
  targetNotExamined: { en: "Target not examined", fr: "Cible non examinée" },
  sampleUnverifiableHeading: {
    en: "What the sample check cannot verify",
    fr: "Ce que le contrôle de l’échantillon ne peut pas vérifier",
  },
  whatThisIsNotHeading: { en: "What this is not", fr: "Ce que ce rapport n’est pas" },
  /** An empty not-covered list, so it is never mistaken for a missing one. */
  none: { en: "None", fr: "Néant" },

  // Legend (structure section 2 item 4; S2).
  legendHeading: { en: "Legend", fr: "Légende" },
  legendLetters: {
    en: "C, NC, NA and NT are local automated results, not audit conclusions.",
    fr: "C, NC, NA et NT sont des résultats automatisés locaux, pas des conclusions d’audit.",
  },
  legendNt: {
    en: "NT covers both needs review and not tested, which the JSON and HTML reports keep apart.",
    fr: "NT regroupe « à vérifier » et « non testé », que les rapports JSON et HTML distinguent.",
  },
  legendSharedElements: {
    en: "“Éléments transverses” is always NT, because the tool does not assess shared elements separately.",
    fr: "« Éléments transverses » vaut toujours NT, car l’outil n’évalue pas les éléments transverses séparément.",
  },
  legendWhereDetails: {
    en: "Reasons, completeness and evidence are in the HTML report and the JSON run file.",
    fr: "Les raisons, la complétude et les preuves figurent dans le rapport HTML et le fichier JSON de l’exécution.",
  },
  legendAggregates: {
    en: "A result for a page or a process describes what was examined. It does not establish that the sample is adequate.",
    fr: "Un résultat pour une page ou un processus décrit ce qui a été examiné. Il n’établit pas que l’échantillon est adéquat.",
  },

  // Section titles of report.html (structure section 3).
  s1Title: { en: "Statements", fr: "Énoncés" },
  s2Title: { en: "Legend", fr: "Légende" },
  s3Title: { en: "Run", fr: "Exécution" },
  s4Title: { en: "Sample", fr: "Échantillon" },
  s5Title: { en: "Targets", fr: "Cibles" },
  s6Title: { en: "Grid", fr: "Grille" },
  s7Title: { en: "Criteria needing a look", fr: "Critères à examiner" },

  // Session notice (privacy design O11).
  sessionNotice: {
    en: "The saved session was loaded into this target's context.",
    fr: "La session enregistrée a été chargée dans le contexte de cette cible.",
  },

  // Other fixed strings of section 3.
  /** G4: no level-3 entry for (criterion, page). */
  notExamined: { en: "not examined", fr: "non examiné" },
  /** A declared process step that is not a sample page (C6, review 5 point 1). */
  notInSample: { en: "not in the sample", fr: "hors de l’échantillon" },
  /** G9 (b): stands in for every `fill` value. */
  valueNotShown: { en: "value not shown", fr: "valeur non affichée" },
  /** G8 (a): `session.storageState` present; the path is never shown. */
  sessionFileNamed: { en: "a saved session file is named", fr: "un fichier de session enregistrée est indiqué" },
  /** G8 (a): `session.storageState` absent. */
  sessionFileNone: { en: "none", fr: "aucun" },
  notSet: { en: "not set", fr: "non renseigné" },
  yes: { en: "yes", fr: "oui" },
  no: { en: "no", fr: "non" },
  noEffectInV1: { en: "no effect in v1 (Q70)", fr: "sans effet en v1 (Q70)" },
  focusedElement: { en: "focused element", fr: "élément ayant le focus" },
  documentsForHuman: {
    en: "The tool does not examine these documents; they are left to a person.",
    fr: "L’outil n’examine pas ces documents ; leur vérification revient à une personne.",
  },
} as const satisfies Record<string, Pair>;

export type FixedKey = keyof typeof FIXED_TEXT;

/** Status words (S2). The JSON value is shown beside them, never replaced. */
export const STATUS_LABELS = {
  passed: { en: "passed", fr: "réussi" },
  failed: { en: "failed", fr: "échoué" },
  not_applicable: { en: "not applicable", fr: "non applicable" },
  needs_review: { en: "needs review", fr: "à vérifier" },
  not_tested: { en: "not tested", fr: "non testé" },
} as const satisfies Record<Status, Pair>;

/** Grid letters (structure section 2 item 6). The same in both languages, as in ARA's grid. */
export const STATUS_LETTERS = {
  passed: "C",
  failed: "NC",
  not_applicable: "NA",
  needs_review: "NT",
  not_tested: "NT",
} as const satisfies Record<Status, string>;

/**
 * The grid's fixed header cells and the transverse cell. French in both
 * languages: spec 12 names the columns "Critères" and "Éléments transverses".
 */
export const GRID_HEADER = { criteria: "Critères", sharedElements: "Éléments transverses" } as const;
export const SHARED_ELEMENTS_CELL = "NT";

/** One label per reason code. A code missing here is a type error. */
export const REASON_LABELS = {
  no_check: { en: "No check exists for this test.", fr: "Aucune vérification n’existe pour ce test." },
  not_enabled: {
    en: "The tool's checks for this test are not enabled to decide it.",
    fr: "Les vérifications de l’outil pour ce test ne sont pas activées pour le trancher.",
  },
  judgment_required: { en: "The test needs human judgment.", fr: "Le test demande un jugement humain." },
  alternative_unresolved: {
    en: "A requirement is unresolved: no check could settle it.",
    fr: "Une exigence reste non résolue : aucune vérification n’a pu la trancher.",
  },
  cannot_tell: { en: "A check could not tell.", fr: "Une vérification n’a pas pu conclure." },
  checks_disagree: { en: "Checks disagree.", fr: "Les vérifications se contredisent." },
  prerequisite_unmet: {
    en: "A prerequisite was not met for this target in this run.",
    fr: "Un prérequis n’était pas rempli pour cette cible lors de cette exécution.",
  },
  assistive_tech_required: {
    en: "Needs testing with a screen reader or other assistive technology.",
    fr: "Demande un test avec un lecteur d’écran ou une autre technologie d’assistance.",
  },
  model_disabled: { en: "The model check is turned off.", fr: "La vérification par modèle est désactivée." },
  target_not_established: { en: "The target could not be established.", fr: "La cible n’a pas pu être établie." },
  expect_already_met: {
    en: "The expected state was already met before the steps ran.",
    fr: "L’état attendu était déjà atteint avant l’exécution des étapes.",
  },
  check_error: { en: "A check ended with an error.", fr: "Une vérification s’est terminée en erreur." },
  missing_observation: {
    en: "An observation the test needs is missing.",
    fr: "Une observation nécessaire au test est manquante.",
  },
  scope_unreadable: {
    en: "Part of the page could not be read, such as a frame.",
    fr: "Une partie de la page n’a pas pu être lue, par exemple un cadre.",
  },
} as const satisfies Record<ReasonCode, Pair>;

export function fixedText(lang: Lang, key: FixedKey): string {
  return FIXED_TEXT[key][lang];
}

export function reasonLabel(lang: Lang, reason: ReasonCode): string {
  return REASON_LABELS[reason][lang];
}

// ---------------------------------------------------------------------------
// G5 (a): catalogue titles
// ---------------------------------------------------------------------------

const MARKDOWN_ANCHOR_LINK = /\[([^\]]*)\]\(#[^)]*\)/g;

/**
 * Reduce each Markdown link `[text](#anchor)` in a catalogue title to its
 * text, changing nothing else (G5 a). For catalogue titles only, never for
 * values from `run.json`.
 */
export function catalogueTitleText(title: string): string {
  return title.replace(MARKDOWN_ANCHOR_LINK, "$1");
}
