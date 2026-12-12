# M4 report structure

> **Status, 2026-12-12: Codex HOLD** on this draft (`docs/m4/codex-review4-structure-and-privacy-2026-12-12.md`). Stopped under Q97: not revised; the next step is Fabien's.

**2026-12-12, M3 orchestrator, under Q97.** This is a design only; the build waits for Fabien. It says what `grid.csv` and `report.html` show, and where, derived from spec 2, 8.4, 8.5, 11 and 12 and the run schema (`src/schema/run.ts`, `src/schema/statements.ts`). The privacy design (`docs/m4/privacy-design.md`, revision 4) takes its slot map from this document. Points the spec leaves open are in section 6 for Fabien.

## 1. The chain from a grid cell to evidence

Every result shown comes from `run.json`. Nothing is recomputed. Each link below is a field of the run file.

1. **Grid cell** = one `reduced[r].criterionOnPageInProcess` entry, the level-3 result (spec 8.4, 12 "process-aware page result"), with identity (`reduced[r].ruleset`, `criterion`, `pageId`).
2. **The page's own result** beside it = the `criterionOnPage` entry with the same (ruleset, criterion, pageId), the level-2 result (8.4: "the page's own result is kept beside it").
3. **Per target** = the `criterionOnTarget` entries with the same (ruleset, criterion) and a `targetId` in the level-2 entry's `targets` (level 1).
4. **Per test** = each `findings[f]` with the same `ruleset`, a `test` in the level-1 entry's `tests`, and the same `targetId`.
5. **Observations** = `observations[o]` whose `id` is in `findings[f].observations`.
6. **Evidence** = `observations[o].evidence[e]`.

So every piece of evidence shown sits under exactly one (criterion, page, target, test, observation) path. An observation linked by two findings (two tests sharing a check) is shown under each finding, as the run file links it. The report never places evidence by matching ids itself beyond these fields.

A level-3 result for a process page draws on other pages (`pages`, `missingSteps`). The cell links to those pages' level-2 results and doesn't repeat their evidence.

## 2. `grid.csv` (spec 12)

1. **Opening rows:** the three statements, then the legend, one cell per row, in the chosen language:
   - the covered statement (ruleset id and version, pages examined, targets examined, tests decided);
   - the not-covered statement (counts of tests for review, not tested and targets not examined, with a pointer to the HTML and JSON for the lists, plus the four fixed "cannot verify" sentences);
   - the "what this is not" sentence;
   - the legend: C, NC, NA, NT are local automated results, not audit conclusions, and NT covers both `needs_review` and `not_tested`, which the JSON and HTML keep apart (spec 2.8, 12).
2. **Header row:** "Critères", "Éléments transverses", then one column per sample page in sample order, headed by its page id (D5a).
3. **One row per criterion** of the ruleset, in ruleset order: the criterion id and French title, "NT" under "Éléments transverses", then per page the letter of its level-3 result: `passed` C, `failed` NC, `not_applicable` NA, `needs_review` or `not_tested` NT. A criterion with no level-3 entry for a page (the page wasn't examined for it) is NT.
4. Reasons, completeness and `notRun` aren't in the grid (it is ARA-shaped). The legend points to the HTML for them.

## 3. `report.html` sections, in order

| # | Section | Content | Source |
|---|---|---|---|
| S1 | Statements | The three statements in full: the covered values; the lists of tests for review and not tested (test, target, reason) and targets not examined (target, reason); the four "cannot verify" sentences; "what this is not" | `statements` |
| S2 | Legend | Status words and letters; that aggregates describe what was examined (spec 2.6) | fixed |
| S3 | Run | Manifest: tool, ruleset (id, version, source commit), axe, Playwright and browser versions, OS, locale, start and end times | `manifest` |
| S4 | Sample | Project; pages (id, URL, kinds, states with their steps: action, locator, value); services; processes; documents listed as work for the human; sample warnings with every field | sanitised sample, `sampleWarnings` |
| S5 | Targets | Per target: id, requested and effective URL, viewport requested and applied, established, session notice if `sessionLoaded`, steps (action, ok, error), `expect`; targets not established with their reason | `targets` |
| S6 | Grid | Per criterion and page: the level-3 status, every reason in `reasons` (as a list), complete or not, `notRun` (as a list), `missingSteps` and the pages reduced over; beside it the level-2 status, reasons and completeness | `reduced` levels 3 and 2 |
| S7 | Criteria needing a look | For each criterion whose level-3 result on some page is `failed` or `needs_review`: per page, per target (level 1: status, reasons, complete, `notRun`), per finding (test, status, reason, complete, `notRun`), per linked observation (check, outcome, fingerprint), its evidence items (kind, locator, snippet, note, redaction count) | `reduced` level 1, `findings`, `observations` |

S7 shows evidence only along the chain of section 1. `not_tested` criteria appear in S6 with their reasons but carry no evidence section (spec 12 names "failed or reviewed"). Grouping repeated faults by fingerprint is display only (8.5).

## 4. Statements and legend in every output

- `run.json` already carries `statements` (spec 8.8).
- `grid.csv` opens with them (2.1).
- `report.html` opens with them (S1).
- The fixed sentences come from `src/schema/statements.ts` (English) and their French counterparts, which the build adds once, beside the English, and tests as a pair.

## 5. Languages

- `--lang en|fr` (spec 11.1) chooses every fixed string: statements' sentences, legend, labels, section titles, the session notice.
- Criterion titles are always in French as published (spec 12).
- Values from `run.json` are never translated.
- The default when `--lang` is absent is in section 6.

## 6. For Fabien (not decided here)

- **G1. The sample-level result (level 4).** The run file stores it (8.4). Spec 12 doesn't list it among the report's contents, and spec 2.6 says an aggregate describes only what was examined. **Recommended:** not shown in v1, so no per-criterion line for the whole sample can read like a verdict.
- **G2. Default language.** Spec 11.1 makes `--lang` optional without naming a default. **Recommended:** French, the language of the RGAA and of the grid's titles.
- **G3. `not_tested` and evidence.** Spec 12 shows evidence for failed or reviewed criteria. **Recommended:** as written; `not_tested` gets reasons in S6 but no evidence section.
- **G4. Pages not examined for a criterion** (no level-3 entry). **Recommended:** NT in the grid, and in S6 "not examined" without a reason code, since the run file holds none.
