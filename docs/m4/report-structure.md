# M4 report structure

> **Revision 4.3, 2026-12-19 (Q107).** Fabien approved the revised HTML design. Sections S1 to S7 name the information supplied, independently of its reading order. Section 3 and [privacy design 7.3](privacy-design.md#51-the-slot-map-build-acceptance) govern its placement. The contents links and the S1 count of targets with a loaded session are generated. An absent optional value has a fixed label and no slot. Present values, including an empty string, zero and false, keep their slots. Booleans have translated labels. The sole ruleset has index 0 under C2. The indices in ids such as `s6-i[0]-j[0]` refer to array positions. See [the HTML text representation](privacy-design.md#31-reporthtml) for control characters.

> **Revision 4.2, 2026-12-19 (Q104).** Sections 0 and 2 clarify input validity and empty covered lists for the CSV correction pass. See privacy design 7.2.

> **Status, 2026-12-12: Codex GO WITH CHANGES** on revision 4 (`docs/m4/codex-review7-structure-and-privacy-2026-12-12.md`). Its doc-only changes are made below as revision 4.1 (section 10). Stopped under Q100; the build waits for Fabien.

> **Revision 4, 2026-12-12 (Q100).** Revised against Codex's review 6 (`docs/m4/codex-review6-structure-and-privacy-2026-12-12.md`) under the Q99 decisions: the chain matches in both directions (C7), target states and process membership are checked against the owning page (C8), S7's page and missing-step slots are defined, and the block rule for a page with level 2 `not_tested` and level 3 `failed` is stated. Re-read end to end against the privacy design. Section 9 answers each point of review 6. Revision 3 is in git at `1a6a9a7`.

> **Revision 3, 2026-12-12 (Q99).** Revised against Codex's review 5 (`docs/m4/codex-review5-structure-and-privacy-2026-12-12.md`), with Fabien's Q99 decisions on G1 to G9 (section 6). Section 8 answers each point of review 5. Revision 2 is in git at `0f4cd35`.

> **Revision 2, 2026-12-12 (Q98).** Revised against Codex's review 4 (`docs/m4/codex-review4-structure-and-privacy-2026-12-12.md`) and Fabien's Q98 choice of a bundled criteria catalogue. Section 7 answers each point of review 4 that concerns this document. Revision 1 is in git at `191be7f`.

**2026-12-12, M4 orchestrator, under Q98, Q99 and Q100.** For build progress see `docs/m4-status.md`. It says what `grid.csv` and `report.html` show, and where, derived from spec 2, 8.4, 8.5, 11 and 12, the run schema (`src/schema/run.ts`, `src/schema/statements.ts`, `src/schema/sample.ts`) and the bundled catalogue (section 0). The privacy design (`docs/m4/privacy-design.md`, revision 7.3) takes its slot map from this document. Points the spec leaves open, and new product choices, are in section 6 for Fabien.

## 0. Inputs (Q98)

The reporter reads exactly two things:

1. **`run.json`**, checked for well-formed Unicode in the parsed keys and string values before schema validation (Q104). Every result, reason, warning, statement and sample value shown comes from it. Nothing is recomputed.
2. **The bundled criteria catalogue.** This is the official criteria file already vendored with the tool: `src/rulesets/rgaa-4.1.2/official/criteres.json` (source, commit and sha256 in `official/SOURCE.md`). The reporter uses the ordered theme names, criterion ids and French titles, test ids and French question lines. With it come three constants in the tool's source: the ruleset id (`rgaa-4.1.2`), version (`4.1.2`) and recorded source commit.
   - **The reader (review 5, point 5).** The reporter does **not** call `loadOfficialData()`, which also reads `glossaire.json` and `methodologies.json`. It uses a narrower catalogue reader that opens only `criteres.json`, checks its sha256 against the value recorded in `SOURCE.md` (held as a constant in the source) and refuses with a fixed message if it differs, then extracts these fields. The build tests that it yields the same ids, order, titles and tests as `loadOfficialData()` for every criterion, so the two can't drift. It is public RGAA text (Licence Ouverte 2.0, attribution "RGAA 4.1.2, DINUM"), part of the tool's source, never page content. The run format does not change.

**Version match.** Before writing anything, the reporter checks that `statements.covered.ruleset.id` and every `manifest.rulesets[].id`, `reduced[].ruleset` and `findings[].ruleset` equal the catalogue's id, and that `statements.covered.ruleset.version` and every `manifest.rulesets[].version` equal its version. On any mismatch it refuses with a fixed message and exit 2, and writes nothing (privacy design 3.4 order). The message names neither value: the ruleset text in `run.json` is untrusted. Under Q99 (G6 a), every `manifest.rulesets[].sourceCommit` must also equal the catalogue's recorded commit.

**What the catalogue supplies, and what it does not.** It supplies the list and order of grid rows and each row's title. It supplies no status: a criterion with no level-3 entry for a page is shown as G4 says, never inferred. The claim "nothing is recomputed" means no result is derived by the reporter; the row list and titles, theme names and task questions come from the catalogue. The HTML renderer may count items and describe differences between two saved results.

**Runs the reporter refuses for consistency (Q99, G7 widened).** The run schema checks each record, not how records refer to each other. A schema-valid run can still name a criterion the catalogue lacks or link records that don't belong together, and the chain of section 1 would then place values under the wrong criterion or page. Fabien decided (Q99) that the reporter refuses such runs with a fixed message, exit 2, nothing written. This narrows Q96 (a) for these runs only. The rules, each checked before any output-state step:

- **C1. Catalogue.** Every criterion id in `reduced` and every test id in `findings`, level-1 `tests` and the statements' lists is in the catalogue.
- **C2. One record per identity.** Exactly one `reduced` entry, for the catalogue's ruleset: an empty `reduced` array, or two entries (even with disjoint records), is refused (Codex review 7, point 1). G4's NT covers a page with no level-3 entry inside that one reduced result; it does not cover a run with no reduced result at all, which has nothing to place under Q99's widened G7. No two `targets` with one `targetId`; no two level-1 entries with one (criterion, `targetId`); no two level-2 or two level-3 entries with one (criterion, `pageId`); no two findings with one (ruleset, test, `targetId`); no two observations with one `id`.
- **C3. A target in its page.** Every `targetId` in level 1, level 2's `targets`, `findings`, `observations` and the statements names a record in `targets`, and its page part is a sample page id. Each level-2 entry's `targets` all have its own `pageId` as page part, and each level-1 entry's target is in the `targets` of the level-2 entry for its criterion and page.
- **C4. A test in its criterion.** Each level-1 entry's `tests` are tests of its own criterion in the catalogue.
- **C5. An observation on its finding's target.** Every id in a finding's `observations` names an observation whose `targetId` equals the finding's `targetId`.
- **C6. Pages and process steps.** Every level-2 and level-3 `pageId` is a sample page id; every `processes` id is a declared process; every id in a level-3 entry's `pages` and `missingSteps` is a sample page id or a step of a declared process in `sample.processes` (the Q99 reading, see below), and `missingSteps` is within `pages`.
- **C7. The chain matches in both directions (review 6, point 1).** Within the one `reduced` entry (C2 requires exactly one):
  - every finding has a level-1 entry for its test's criterion (catalogue) and its `targetId` whose `tests` contain its test; and every test in a level-1 entry's `tests` has a finding for (that test, that target). No orphan finding, no level-1 test without its finding;
  - every target in a level-2 entry's `targets` has a level-1 entry for (that criterion, that target); and every level-1 entry's target is in the `targets` of the level-2 entry for (its criterion, its target's page), which must exist. No orphan level-2 target, no level-1 entry outside a level-2 entry;
  - every level-3 entry has the level-2 entry for its (criterion, `pageId`), and every level-2 entry has its level-3 entry. The reducer always writes both.
  Observations that no finding links are allowed, as the engine can record them; they belong to no criterion, so S7 doesn't show them, and `run.json` keeps them.
- **C8. States and process membership against the owning page (review 6, point 2).** As the reducer builds them (`src/rulesets/shared/reduce.ts`):
  - every `targetId` anywhere in the run is `<page>/initial` or `<page>/<state>` for a state declared on that page in the sample, and every such declared target has exactly one `targets` record;
  - each level-2 entry's `targets` are exactly its page's declared targets (`initial` and each declared state);
  - each level-3 entry's `processes` are exactly the declared processes whose `steps` contain its `pageId`, in sample order. With none, `pages` is `[pageId]` and `missingSteps` is empty. Otherwise `pages` is exactly the union of those processes' steps, in order of first appearance, and `missingSteps` is exactly the steps of `pages` that are not sample pages or whose `<step>/initial` record is not established.
  These checks compare records with the sample; they derive no status, so "nothing recomputed" still holds.

The rules are checked in order, C1 to C8, and the first one that fails is the one refused and named (review 7, point 4): one fault can break several rules, such as a level-2 target of another page (C3 and C8). The refusal message names that rule and quotes no `run.json` text.

**Declared process steps that are not sample pages.** Spec 7.5 makes such a step a sample warning (`process_step_not_in_pages`) that never blocks a run, and the reducer lists it in `pages` and `missingSteps`. So C6 accepts it, and the report shows it as text with the fixed note "not in the sample", without a link (section 3, S7 links). Refusing these runs, the literal reading of Q99's words, would make `audit` fail on ordinary samples and needs a spec change: option P1 (section 6).

## 1. The chain from a grid cell to evidence

Every result shown comes from `run.json`. Each link below is a field of the run file. Indexes are positions in the run file's arrays, so each one names one record.

1. **Level 3, grid cell:** `reduced[r].criterionOnPageInProcess[c]`, identity (`reduced[r].ruleset`, `criterion`, `pageId`) (spec 8.4, 12).
2. **Level 2, the page's own result:** `reduced[r].criterionOnPage[p]` with the same `criterion` and `pageId` (8.4: "the page's own result is kept beside it").
3. **Level 1, per target:** `reduced[r].criterionOnTarget[t]` with the same `criterion` and a `targetId` in `criterionOnPage[p].targets`.
4. **Finding:** `findings[f]` with `ruleset` equal to `reduced[r].ruleset`, `test` in `criterionOnTarget[t].tests`, and `targetId` equal to `criterionOnTarget[t].targetId`.
5. **Observation:** `observations[o]` whose `id` is in `findings[f].observations`.
6. **Evidence:** `observations[o].evidence[e]`.

**The full path of a value** is (r, p, t, f, o, e): ruleset, then the level-2 entry (which fixes criterion and page), the level-1 entry (target), the finding, the observation and the evidence item. Every S7 slot name carries its full path (privacy design 5.1), so two placements of one value never share a slot name.

**Where each finding is shown.** A finding has one test and one target. The test belongs to one criterion (catalogue) and the target to one page, so in a run that passes C1 to C8 a finding sits under exactly one (r, p, t), which C7 guarantees exists. **It is shown exactly once if that (r, p) has an S7 block (the inclusion rule, section 3), and not at all otherwise**: a finding on a page whose level 2 and level 3 both stay outside `failed` and `needs_review` has no S7 placement (review 7, point 2). It is never copied under another page's block.

**An observation linked by several findings** (tests sharing a check, possibly of different criteria) is shown once under each of those findings **that is shown**, as the run file links it, and nowhere else. Each copy has its own full path, because f, and possibly p and t, differ.

**Process pages.** A level-3 result for a page in a process reduces over other pages (`pages`, `missingSteps`). Its cell shows those page ids and links to them; it does not repeat their evidence (section 3, S7 links).

## 2. `grid.csv` (spec 12)

Every standalone output carries the three statements in full (spec 2.3). The grid therefore lists every item, not counts. Rows are written in this order. Fixed labels are in the chosen language. Values from `run.json` are written as they are, under the privacy design's CSV rules (3.2). Reason codes are written as in `run.json`, followed by their fixed label in the chosen language.

1. **Covered statement.**
   - One label row ("What was covered"), then one row each for: the ruleset id; the ruleset version; each page examined (`pagesExamined[i]`); each target examined (`targetsExamined[i]`); the number of tests decided (`testsDecided`), with the fixed note that it is a count, never shown against a total.
   - An empty covered list contributes zero value rows. A page literally named "None" or "Néant" gets a normal value row. Only the not-covered lists below use absence rows (Q104).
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

## 3. `report.html` reading order

Q107 changes the order and cross-references of the seven data groups. Each remains subject to its own inclusion and privacy rules. [The slot map](privacy-design.md#51-the-slot-map-build-acceptance) binds each dynamic value to a source and location.

1. **Overview.** Identify the project, ruleset version and start date. Keep the disclaimer in full before the work, plus a print-only warning that closed sections are omitted. State explicitly if the tool made zero automatic decisions. Otherwise give the saved count of distinct tests decided on at least one target. Show separate counts of grouped failures, manual entries and untested entries. Count each task occurrence in a list, never a percentage or an overall grade.
2. **Sample map.** Count distinct page and target ids from the covered statement, retaining all occurrences in S1. Before saying that every untested entry concerns an examined target, verify that each target was reached and appears in the examined list. Indicate saved-session use. Show every named process and every step in declaration order, even a repeated step or a process containing no examined page. List other pages once. A map with more than six pages or more than two processes starts closed. Keep an unestablished state distinct from a missing step. Link it to the first matching statement or, if absent, to its execution. Report a mismatch between the missing-target list and the established flags without rewriting either. In that case the summary counts list entries. The page sheet gives the execution state, links to each conflicting or repeated entry and identifies missing reasons. Where several processes have identical names, append their ids at each reading reference. Preserve the case of both names and ids, including on the map.
3. **Failures.** Use only S7-eligible failed findings. Group by test and page in sample page and catalogue criterion order, preserving first occurrence for ties. Retain every state and each observation with its own evidence. Lead with fault observations, keep the others accessible, and spell out an empty observation list. Display the session notice wherever a loaded target's evidence appears. Provide a link back to its criterion.
4. **Manual review and untested entries.** Keep the two S1 lists distinct. Group by reason, prioritising assistive technology, then by target in first occurrence order, then by official theme and numeric test order. Preserve repeated entries. Count distinct tests separately from entries. An untested list that includes unreached targets says how many such entries and targets it includes. Every entry states the target, reason and the official French question. Render the first line as prose, subsequent lines as list items and inline code as text. Use G5 to strip catalogue links. Never load the glossary. Link to the exact displayed finding for that test and target, including a failed state, or to the relevant criterion and page if no record is displayed. Provide a separate return link per list occurrence, including ties and entries in both lists.
5. **By page.** Each sampled page gets a sheet with its processes, states, links to tasks and execution records, local faults and observed sources from each named process. Group its local criterion links by status. Group only the changed pairs by their two saved statuses.
6. **By criterion.** The thirteen themes start closed. Show status totals per theme and criterion for individual pages, counting missing cells separately. Show changed page names and both outcomes on closed criterion summaries. A long identifier may use its page number with its full accessible name. Open a criterion for the S6 page cells and their S7 evidence. Count test records across targets separately from distinct tests. Where the saved outcomes differ despite the absence of a process, show both and identify this as a separate discrepancy. Exclude these differences from process counts. Retain the two meanings of NT in words even if the letters match.
7. **Scope, technical records and legend.** Keep the remaining S1 statements and limits, individual documents to review, then S4, S5 and S3. End with S2 and the attribution. Both languages preserve the same data and routes. All links stay inside this file.

### Information retained

| # | Section | Content | Source |
|---|---|---|---|
| S1 | Statements | The three statements in full, distributed across the overview, work lists and scope. They include covered (ruleset id and version, each page and target examined, tests decided); not covered (each test for review and not tested with target and reason, each target not examined with reason, "None" for an empty list, the four "cannot verify" sentences); "what this is not" | `statements` |
| S2 | Legend | Status words and letters; reason codes with their labels; that aggregates describe what was examined (spec 2.6) | fixed |
| S3 | Run | Manifest: tool version; per ruleset id, version and source commit; axe, Playwright and browser versions; OS; locale; start and end times | `manifest` |
| S4 | Sample | Every sample field in the inventory below; sample warnings with every field | sanitised sample, `sampleWarnings` |
| S5 | Targets | Per target: id, requested and effective URL, viewport requested and applied (width and height each), session notice if `sessionLoaded`, prerequisites met, steps (action, ok, error), `expect` (declared, met before steps, met), established. The reasons for targets not established come from S1 (`targetsNotExamined`) | `targets` |
| S6 | Grid | One cell per catalogue criterion (id, title) and per sample page, whether or not the run holds a level-3 entry for it (G4). Per cell: the level-3 status, every reason, complete, every `notRun`, every page reduced over (`pages`) and every `missingSteps` id, each a link or, for a declared step that isn't a sample page, text (see S7 links); beside it the level-2 status, every reason, complete | `reduced` levels 3 and 2, catalogue |
| S7 | Criteria needing a look | One block per level-2 entry `criterionOnPage[p]` whose own status, or its level-3 entry's status, is `failed` or `needs_review` (the inclusion rule). The enclosing S6 cell supplies criterion identity, page, statuses, pages and missing steps once. In the block, per level-1 entry of the page (target, status, reasons, complete, `notRun`); per finding (test, status, reason, complete, `notRun`); per linked observation (check, outcome, fingerprint); per evidence item (kind, locator, snippet, note, redaction count) | `reduced` levels 3, 2 and 1, `findings`, `observations` |

### S4: the sample inventory

Every field the sample schema allows is shown, each value in its own slot, except the two that Fabien withheld (Q99): the `session.storageState` path and `fill` values, which are replaced by fixed text. So two samples that differ in any shown value render differently, and two that differ only in a withheld value render identically. Fields are listed by schema type, which the privacy design's fixtures use (5.4).

| Field | Schema | Shown as |
|---|---|---|
| `project.name`, `project.ruleset` | text | text |
| `project.regime` | enum | the value |
| `project.reportLanguage` | enum, default `en` | the value |
| `model.enabled`, `model.allowAuthenticated` | boolean | yes / no (fixed text) |
| `model.provider`, `model.model` | text, optional | text, or "not set" |
| `session.storageState` | text, optional | fixed text only: "a saved session file is named" or "none"; never the path (Q99, G8 a) |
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
| step `fill` | locator text, string | action name, locator, and the fixed text "value not shown"; never the value (Q99, G9 b) |
| step `press` | key text, optional locator text | action name, key, locator or "focused element" |
| step `setViewport` | positive integers | action name, width, height |
| `safeQueryParams[i]` | text | text |

### S7 links between pages

- Each S6 cell contains its eligible S7 block. Links from other process steps land on this cell so that the reader encounters the local result and the combined result together. The current page is text. Each process track follows its own declared order, including shared steps. A single combined result remains a single result even on a page shared between processes.
- Link a combined failure to an observed source only if the cited page belongs to its saved page set, failed that criterion locally and has an eligible failed finding with a linked fault observation. A process effect on another page requires that its local result did not already fail. On a given map track or page sheet, cite only sources in that named process. A qualifying failed finding with no observation still appears locally with an explicit absence notice.
- An id that is a declared process step but not a sample page (allowed by C6) is shown as text with the fixed note "not in the sample", and no link (review 5, point 1).
- Because a block exists for every page whose **own level-2 status** is `failed` or `needs_review`, the evidence behind another page's failure or review is always one link away, even when that page's own level-3 status is `not_tested` (review 4, point 2).
- **Which rule wins (review 6, point 5): the inclusion rule.** A page whose level-2 status is `not_tested` and whose level-3 status is `failed` or `needs_review` (a real reducer outcome when another process page fails) **has a block**, because its level-3 status qualifies it. The block shows its own chain, whose findings carry their `not_tested` reasons and any evidence their observations hold, and links to the process pages that failed. G3 only means that a `not_tested` status does not by itself earn a block.
- A page whose level-2 and level-3 statuses are both outside `failed` and `needs_review` has no block. Links to it go to its S6 cell, which shows its status and reasons.
- C7 makes every level-3 entry have its level-2 entry, so every level-3 cell that qualifies has a block to hold it.
- Every link is a fragment to an id in the document. No evidence is repeated across blocks.

S7 shows evidence only along the chain of section 1. Failed findings appear with their full original path in Failures. Their test rows link to that group. The other findings appear in the cell. Keep a single occurrence per distinct linked finding and observation, in source array order within each display group.

## 4. Statements and legend in every output

- `run.json` already carries `statements` (spec 8.8).
- `grid.csv` opens with them in full (section 2).
- `report.html` carries them in full in the places defined by section 3.
- The fixed sentences come from `src/schema/statements.ts` (English) and their French counterparts, which the build adds once, beside the English, and tests as a pair. The reason labels are fixed text added the same way.

## 5. Languages

- The report language chooses every fixed string: statements' sentences, legend, reason labels, section titles, the session notice.
- Criterion titles, theme names and task questions are in French from the catalogue (spec 12). Mark the French passages even in English reports.
- Values from `run.json` are never translated.
- When `--lang` is absent, the language is `sample.project.reportLanguage` from `run.json`, which defaults to `en` (G2 a, Q99). `audit` uses the stored value.

## 6. Fabien's decisions (Q99), and what is still open

**Decided by Fabien, 2026-12-12 (Q99, "Yes, accept all"):** the recommended option of each item below. G1: level 4 not shown. G2 (a): `--lang`, else `sample.project.reportLanguage`. G3: as written. G4: NT, and "not examined" in S6. G5 (a): title links reduced to their text. G6 (a): source commit must match. G7 (a), **widened**: refuse runs the catalogue can't place and runs whose records don't reference each other consistently (section 0, C1 to C8 since revision 4), narrowing Q96 (a) for those runs only. G8 (a): no `storageState` path. G9 (b): no `fill` values. The text of each item is kept below as the record of what was chosen.

**Still open for Fabien:**

- **P1. Refusing runs with a declared process step that isn't a sample page.** Q99's words list "a process step that names a page in the sample" among the consistency rules. Read literally, that refuses every run whose sample carries the `process_step_not_in_pages` warning, which spec 7.5 says never blocks a run, and `audit` would then fail to write its reports. Options: (a) as this revision does: accept such steps, show them as text "not in the sample" without a link, and refuse only step ids that are neither sample pages nor declared steps (C6); (b) refuse them, which needs a spec change to 7.5 and 12. **Recommended: (a)**, which keeps the spec and still refuses any step id the sample doesn't declare. Flagged to M1 on 2026-12-12 at 14:19 UTC; M1 confirmed that the literal words were its relay's, not Fabien's (Q99), and Codex's review 6 found reading (a) sound. It stays listed only because (b) would need a spec change.

**The items as they were put to Fabien:**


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

## 8. Answers to Codex's review 5

The full table for both documents is in the privacy design, section 13. Points that concern this document:

| # | Point | Answer |
|---|---|---|
| 1 | A process step absent from the sample has no link destination | Section 3, S7 links: sample pages always have an S6 cell (one per catalogue criterion and sample page), and a declared step that isn't a sample page is text with "not in the sample", no link. C6 refuses step ids the sample doesn't declare. P1 for the literal reading of Q99 |
| 2 | Cross-record consistency not enforced by the schema | Section 0, C1 to C6 (Q99, G7 widened): catalogue ids, one record per identity, target in its page, test in its criterion, observation on its finding's target, pages and process steps; fixed refusal naming the rule |
| 4 | "Any field renders differently" conflicts with G8 and G9 | S4 now states the two withheld fields (Q99): samples differing only in them render identically |
| 5 | Which catalogue reader | Section 0: a narrow reader that opens only `criteres.json`, checks its recorded sha256, and is tested equal to `loadOfficialData()` |

## 9. Answers to Codex's review 6

The full table for both documents is in the privacy design, section 14. Points that concern this document:

| # | Point | Answer |
|---|---|---|
| 1 | Orphan findings, level-1 tests and level-2 targets pass C1 to C6 | Section 0, C7: the chain must match in both directions within the reduced result, and levels 2 and 3 must pair. Orphan observations are allowed and stated |
| 2 | Undeclared states (`A/ghost`) and unrelated processes pass | Section 0, C8: every target id names `initial` or a declared state of its page, every declared target has its record, level-2 `targets` are the page's declared targets, and level-3 `processes`, `pages` and `missingSteps` are exactly what the sample gives |
| 3 | S7 page and missing-step slots undefined | S7 row and S7 links: the block shows the level-3 `pages` and `missingSteps`, each a link or text; slots in privacy design 5.1 |
| 5 | Level 2 `not_tested` with level 3 `failed`: block or not | S7 links: the inclusion rule wins; such a page has a block. G3 is restated as "a `not_tested` status alone earns no block" |

Also corrected on the end-to-end re-read: S5 no longer claims to show reasons for targets not established (they are in S1); section 5 states the decided language rule; the C rules are C1 to C8 throughout.

## 10. Revision 4.1: Codex's review 7 changes (GO WITH CHANGES, doc-only)

| # | Change | Where |
|---|---|---|
| 1 | Exactly one `reduced` entry; empty or duplicate entries refused; G4 restated against that | Section 0, C2 and C7; privacy design R22 |
| 2 | A finding is shown exactly once if its page's block qualifies, never otherwise; shared observations likewise | Section 1; privacy design 5.1 check 2 |
| 3 | Containment for every slot | Privacy design 5.1 check 3 |
| 4 | Refusal precedence C1 to C8 | Section 0; privacy design R22 |
| 5 | R16 (b)'s C is a synthetic case; A's own link | Privacy design R16 |
