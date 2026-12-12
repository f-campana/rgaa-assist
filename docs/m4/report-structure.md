# M4 report structure

> **Status, 2026-12-12: Codex HOLD** on revision 2 (`docs/m4/codex-review5-structure-and-privacy-2026-12-12.md`). Stopped under Q98: not revised; the next step is Fabien's.

> **Revision 2, 2026-12-12 (Q98).** Revised against Codex's review 4 (`docs/m4/codex-review4-structure-and-privacy-2026-12-12.md`) and Fabien's Q98 choice of a bundled criteria catalogue. Section 7 answers each point of review 4 that concerns this document. Revision 1 is in git at `191be7f`.

**2026-12-12, M4 orchestrator, under Q98.** This is a design only; the build waits for Fabien. It says what `grid.csv` and `report.html` show, and where, derived from spec 2, 8.4, 8.5, 11 and 12, the run schema (`src/schema/run.ts`, `src/schema/statements.ts`, `src/schema/sample.ts`) and the bundled catalogue (section 0). The privacy design (`docs/m4/privacy-design.md`, revision 5) takes its slot map from this document. Points the spec leaves open, and new product choices, are in section 6 for Fabien.

## 0. Inputs (Q98)

The reporter reads exactly two things:

1. **`run.json`**, validated against the run schema. Every result, reason, warning, statement and sample value shown comes from it. Nothing is recomputed.
2. **The bundled criteria catalogue.** This is the official data already vendored with the tool: the RGAA 4.1.2 plug-in's `official` data (`src/rulesets/rgaa-4.1.2/official/criteres.json`, loaded by `loadOfficialData()`; source, commit and sha256 in `official/SOURCE.md`). The reporter uses from it only: the plug-in's ruleset id (`rgaa-4.1.2`) and version (`4.1.2`), the criterion ids in official order, each criterion's French title as published, and each criterion's test ids. It is public RGAA text (Licence Ouverte 2.0, attribution "RGAA 4.1.2, DINUM"), part of the tool's source, never page content. The run format does not change.

**Version match.** Before writing anything, the reporter checks that `statements.covered.ruleset.id` and every `manifest.rulesets[].id`, `reduced[].ruleset` and `findings[].ruleset` equal the catalogue's id, and that `statements.covered.ruleset.version` and every `manifest.rulesets[].version` equal its version. On any mismatch it refuses with a fixed message and exit 2, and writes nothing (privacy design 3.4 order). The message names neither value: the ruleset text in `run.json` is untrusted. Whether `manifest.rulesets[].sourceCommit` must also equal the catalogue's recorded commit is option G6.

**What the catalogue supplies, and what it does not.** It supplies the list and order of grid rows and each row's title. It supplies no status: a criterion with no level-3 entry for a page is shown as G4 says, never inferred. The claim "nothing is recomputed" means no result is derived by the reporter; the row list and titles come from the catalogue, and nothing else does.

**A run that names what the catalogue lacks**, such as a criterion or test id not in it, or two entries with the same identity at one level, is schema-valid but cannot be placed. This is option G7.

## 1. The chain from a grid cell to evidence

Every result shown comes from `run.json`. Each link below is a field of the run file. Indexes are positions in the run file's arrays, so each one names one record.

1. **Level 3, grid cell:** `reduced[r].criterionOnPageInProcess[c]`, identity (`reduced[r].ruleset`, `criterion`, `pageId`) (spec 8.4, 12).
2. **Level 2, the page's own result:** `reduced[r].criterionOnPage[p]` with the same `criterion` and `pageId` (8.4: "the page's own result is kept beside it").
3. **Level 1, per target:** `reduced[r].criterionOnTarget[t]` with the same `criterion` and a `targetId` in `criterionOnPage[p].targets`.
4. **Finding:** `findings[f]` with `ruleset` equal to `reduced[r].ruleset`, `test` in `criterionOnTarget[t].tests`, and `targetId` equal to `criterionOnTarget[t].targetId`.
5. **Observation:** `observations[o]` whose `id` is in `findings[f].observations`.
6. **Evidence:** `observations[o].evidence[e]`.

**The full path of a value** is (r, p, t, f, o, e): ruleset, then the level-2 entry (which fixes criterion and page), the level-1 entry (target), the finding, the observation and the evidence item. Every S7 slot name carries its full path (privacy design 5.1), so two placements of one value never share a slot name.

**Where each finding is shown.** A finding has one test and one target. The test belongs to one criterion (catalogue) and the target to one page, so in a consistent run a finding sits under exactly one (r, p, t). It is shown once, in that page's own block, and never copied under another page's block.

**An observation linked by several findings** (tests sharing a check, possibly of different criteria) is shown under each of them, as the run file links it. Each copy has its own full path, because f, and possibly p and t, differ.

**Process pages.** A level-3 result for a page in a process reduces over other pages (`pages`, `missingSteps`). Its cell shows those page ids and links to them; it does not repeat their evidence (section 3, S7 links).

## 2. `grid.csv` (spec 12)

Every standalone output carries the three statements in full (spec 2.3). The grid therefore lists every item, not counts. Rows are written in this order. Fixed labels are in the chosen language. Values from `run.json` are written as they are, under the privacy design's CSV rules (3.2). Reason codes are written as in `run.json`, followed by their fixed label in the chosen language.

1. **Covered statement.**
   - One label row ("What was covered"), then one row each for: the ruleset id; the ruleset version; each page examined (`pagesExamined[i]`); each target examined (`targetsExamined[i]`); the number of tests decided (`testsDecided`), with the fixed note that it is a count, never shown against a total.
2. **Not-covered statement.**
   - One label row ("What was not covered").
   - One row per test left for review: label, `testsForReview[i].test`, `.targetId`, `.reason`, the reason's fixed label.
   - One row per test not tested: label, `testsNotTested[i].test`, `.targetId`, `.reason`, its fixed label.
   - One row per target not examined: label, `targetsNotExamined[i].targetId`, `.reason`, its fixed label.
   - When a list is empty, one row saying so in fixed text ("None"), so an empty list is never mistaken for a missing one.
   - The four fixed "cannot verify" sentences (`sampleUnverifiable`), one row each, in the chosen language.
3. **"What this is not"**, one row, in the chosen language.
4. **Legend**, one row per item: C, NC, NA and NT are local automated results, not audit conclusions; NT covers both `needs_review` and `not_tested`, which the JSON and HTML keep apart (spec 2.8, 12); "Éléments transverses" is always NT because the tool does not assess shared elements separately; reasons, completeness and evidence are in the HTML report and the JSON.
5. **Header row:** "Critères", "Éléments transverses", then one column per sample page in sample order (`sample.pages[i].id`, D5a).
6. **One row per catalogue criterion**, in official order: first cell the criterion id and its French title from the catalogue; "NT" under "Éléments transverses"; then per page the letter of the level-3 entry for (catalogue id, criterion, page): `passed` C, `failed` NC, `not_applicable` NA, `needs_review` or `not_tested` NT. With no level-3 entry for that page: NT (G4).

The not-covered rows can be long. That is the price of making the CSV standalone, as spec 2.3 asks; the alternative (counts with a pointer) is what review 4 rejected.

## 3. `report.html` sections, in order

| # | Section | Content | Source |
|---|---|---|---|
| S1 | Statements | The three statements in full: covered (ruleset id and version, each page and target examined, tests decided); not covered (each test for review and not tested with target and reason, each target not examined with reason, "None" for an empty list, the four "cannot verify" sentences); "what this is not" | `statements` |
| S2 | Legend | Status words and letters; reason codes with their labels; that aggregates describe what was examined (spec 2.6) | fixed |
| S3 | Run | Manifest: tool version; per ruleset id, version and source commit; axe, Playwright and browser versions; OS; locale; start and end times | `manifest` |
| S4 | Sample | Every sample field in the inventory below; sample warnings with every field | sanitised sample, `sampleWarnings` |
| S5 | Targets | Per target: id, requested and effective URL, viewport requested and applied (width and height each), session notice if `sessionLoaded`, prerequisites met, steps (action, ok, error), `expect` (declared, met before steps, met), established; targets not established with their reason | `targets` |
| S6 | Grid | Per catalogue criterion (id, title) and per page: the level-3 status, every reason, complete, every `notRun`, every `missingSteps`, every page reduced over (each a link, see S7 links); beside it the level-2 status, every reason, complete | `reduced` levels 3 and 2, catalogue |
| S7 | Criteria needing a look | One block per level-2 entry `criterionOnPage[p]` whose own status, or its level-3 entry's status, is `failed` or `needs_review`. In the block: criterion id and title, page id, level-3 and level-2 status; links to other pages; per level-1 entry of the page (target, status, reasons, complete, `notRun`); per finding (test, status, reason, complete, `notRun`); per linked observation (check, outcome, fingerprint); per evidence item (kind, locator, snippet, note, redaction count) | `reduced` levels 3, 2 and 1, `findings`, `observations` |

### S4: the sample inventory

Every field the sample schema allows is shown, each value in its own slot, so two samples that differ in any shown value render differently. Fields are listed by schema type, which the privacy design's fixtures use (5.4).

| Field | Schema | Shown as |
|---|---|---|
| `project.name`, `project.ruleset` | text | text |
| `project.regime` | enum | the value |
| `project.reportLanguage` | enum, default `en` | the value |
| `model.enabled`, `model.allowAuthenticated` | boolean | yes / no (fixed text) |
| `model.provider`, `model.model` | text, optional | text, or "not set" |
| `session.storageState` | text, optional | option G8 |
| `viewport.width`, `.height` | positive integer | number, or "not set" |
| `absentKinds[i]` | enum | the value |
| `services[i].id`, `.name` | local id, text | text |
| `processes[i].id`, `.name`, `.steps[k]` | local id, text, local id | text |
| `documents[i].url`, `.service` | http(s) URL (sanitised), local id | text, never a link (D4a); listed as work for the human |
| `pages[p].id`, `.url`, `.kinds[k]`, `.service`, `.authenticated` | local id, http(s) URL (sanitised), enum, local id, boolean | text |
| `pages[p].expect.visible`, `.expect.url` | locator text, http(s) URL | text, or "not set" |
| `pages[p].capture.screenshots`, `.capture.mask[k]` | boolean, locator text | shown with the fixed note "no effect in v1 (Q70)" |
| `pages[p].states[q].id`, `.expect.visible`, `.expect.url` | local id, locator text, http(s) URL | text |
| step `navigate` | http(s) URL (sanitised) | action name, then the URL |
| step `click` | locator text | action name, then the locator |
| step `fill` | locator text, string | action name, locator, value (option G9) |
| step `press` | key text, optional locator text | action name, key, locator or "focused element" |
| step `setViewport` | positive integers | action name, width, height |
| `safeQueryParams[i]` | text | text |

### S7 links between pages

- From an S6 level-3 cell: each id in `pages` and `missingSteps` links to that page's S7 block for the same criterion if it has one, otherwise to that page's S6 cell for the criterion.
- From an S7 block: the same links, for the cell's `pages`.
- Because a block exists for every page whose **own level-2 status** is `failed` or `needs_review`, the evidence behind another page's failure or review is always one link away, even when that page's own level-3 status is `not_tested` (review 4, point 2).
- A level-3 entry with no level-2 entry for its own page (the page holds no examined target for the criterion) has no block: its S6 cell shows it and its links. Blocks are keyed by level-2 entries only.
- A page whose level-2 status is `not_tested` has no evidence block (G3). The link goes to its S6 cell, which shows its reasons.
- Every link is a fragment to an id in the document. No evidence is repeated across blocks.

S7 shows evidence only along the chain of section 1. Grouping repeated faults by fingerprint is display only (8.5) and changes no slot.

## 4. Statements and legend in every output

- `run.json` already carries `statements` (spec 8.8).
- `grid.csv` opens with them in full (section 2).
- `report.html` opens with them in full (S1).
- The fixed sentences come from `src/schema/statements.ts` (English) and their French counterparts, which the build adds once, beside the English, and tests as a pair. The reason labels are fixed text added the same way.

## 5. Languages

- The report language chooses every fixed string: statements' sentences, legend, reason labels, section titles, the session notice.
- Criterion titles are always in French as published (spec 12), from the catalogue.
- Values from `run.json` are never translated.
- Which language applies when `--lang` is absent is G2.

## 6. For Fabien (not decided here)

- **G1. The sample-level result (level 4).** The run file stores it (8.4). Spec 12 doesn't list it among the report's contents, and spec 2.6 says an aggregate describes only what was examined. **Recommended:** not shown in v1, so no per-criterion line for the whole sample can read like a verdict.
- **G2. Language when `--lang` is absent.** Spec 11.1 makes `--lang` optional without naming a default. The sample schema already has `project.reportLanguage` (`en` or `fr`), **defaulting to `en`**, and the sanitised sample in `run.json` carries it. The spec doesn't say whether `report` uses it. Options: (a) `--lang` if given, else `sample.project.reportLanguage` from `run.json`, so a sample with no setting gives English; (b) `--lang` if given, else French, ignoring the stored value; (c) `--lang` required. **Recommended: (a).** It uses what the user wrote, and never gives French to a run whose sample says, or defaults to, English. `audit` would use the same rule. (Revision 1 recommended French without noticing the schema field.)
- **G3. `not_tested` and evidence.** Spec 12 shows evidence for failed or reviewed criteria. **Recommended:** as written; `not_tested` gets reasons in S6 but no evidence block.
- **G4. Pages not examined for a criterion** (no level-3 entry). **Recommended:** NT in the grid, and in S6 "not examined" without a reason code, since the run file holds none.
- **G5. Catalogue titles' Markdown links.** The published titles contain glossary links in Markdown (`[image porteuse d'information](#image-porteuse-d-information)`). Options: (a) show the title with each link reduced to its text, by a fixed, tested transformation of the catalogue (never of `run.json`); (b) show the title exactly as published, brackets included. **Recommended: (a)**, which reads as the published title. Either way the result is fixed text from the tool's source, escaped like everything else.
- **G6. Source commit.** Q98 requires the ruleset id and version to match. Options: (a) also require every `manifest.rulesets[].sourceCommit` to equal the catalogue's recorded commit, refusing otherwise; (b) id and version only. **Recommended: (a)**: a run made against other official text would otherwise get this catalogue's titles.
- **G7. A run the catalogue can't place.** A schema-valid run can name a criterion or test the catalogue lacks, or hold two entries with the same identity at one level (the schema doesn't forbid it). Options: (a) refuse with a fixed message, exit 2, nothing written; (b) render what can be placed and list the rest under a fixed "could not be placed" heading. **Recommended: (a).** It is the same kind of refusal as Q98's version mismatch, and (b) would add an unplanned section. This narrows Q96 (a)'s "no schema-valid run is rejected", which is why it is Fabien's call.
- **G8. `session.storageState` in the report.** The sanitised sample keeps the path the user wrote (spec 8.7 says the file is never copied or logged; the path is kept). Options: (a) show only the fixed text "a saved session file is named" (or "none"), never the path; (b) show the path as text. **Recommended: (a).** A path can carry a user name, and the report travels further than `run.json`.
- **G9. `fill` values.** They are stored as written in `run.json` (spec 8.7, M3 qx055: in the sample copy only). Options: (a) show them as written, as the rest of the sample; (b) show the fixed text "value not shown". **Recommended: (b).** The report travels further than `run.json`, and the value adds nothing to reading a result. This would be a new rule, so it is Fabien's.

## 7. Answers to Codex's review 4 (this document's points)

The full table, for both documents, is in the privacy design, section 12. Points that concern this document:

| # | Point | Answer |
|---|---|---|
| 1 | CSV gives counts, not the not-covered lists | Section 2: every test for review and not tested with target and reason, every target not examined with reason, "None" for empty lists, the four sentences, and the covered lists in full |
| 2 | Slot identity lacks criterion, page and level 1; repeated findings; reaching another page's evidence | Section 1: full path (r, p, t, f, o, e) in every S7 slot name; each finding in exactly one block; observations repeated per finding with distinct paths. S7 blocks keyed by level-2 entry, included when level 2 or level 3 is failed or needs review; links reach another page's evidence even when its level 3 is `not_tested` |
| 3 | Catalogue and titles aren't in `run.json` | Section 0: bundled catalogue (Q98), its source, version match and refusal; G6 and G7 for the open edges; "nothing recomputed" restated |
| 4 | Sample fields without slots | S4 inventory: every schema field, including `press` key and locator, `setViewport` width and height, page `service` and `expect`; G8 and G9 for the two proposed omissions |
| 6 | Default language ignores `project.reportLanguage` | G2 rewritten with the schema default and three options |
