# Q107 independent test review

Reviewed `47e969c…204a52c` against Q107, report structure 4.3, privacy design 7.3 and the approved reading examples. All three reproductions below pass `checkRun` and produce matching English and French renderer and H2 text. They exercise accepted synthetic records. The engine normally builds consistent statements (`src/engine/run-file.ts:94–123`).

## Findings

1. **Medium · A page outside every process earns a process failure.** In `processJourneys().run`, change only the level-3 status for `compte`, criterion 8.5, to `failed`. Its processes are empty. Theme 8 now reports two process failures and groups `compte` with `notice`. Opening the cell shows only the local pass until the technical disclosure is opened. Both `src/report/html-results.ts:61–74,101–116` and `tests/privacy/report-html-expected/criteria.ts:34–60,159–162` encode this. Keep both divergent saved results visible with neutral wording, separate such differences from process counts and test the summary, page and cell together.

2. **Medium · Conflicting target lists produce unsupported claims.** The existing fixture at `tests/privacy/fixtures/report-html.ts:410–437` lists one established target twice. The overview says “2 targets listed as unreached” and its page sheet presents the first reason as fact. The scope warning survives. Separately, append `{test:"1.3.8",targetId:"home/initial",reason:"check_error"}` to `pairFixture().run.statements.notCovered.testsNotTested`. The report says “Examined targets only” twice alongside zero examined targets. See `src/report/html-overview.ts:113–117`, `html-pages.ts:9–10`, `html-view.ts:92–100` and the matching expectations in `tests/privacy/report-html-expected/pages.ts:155–158,178` and `tasks.ts:5–11`. Count entries explicitly, attribute conflicting reasons to the list and restrict assertions about examined targets to the saved coverage. Add literal bilingual checks outside H2.

3. **Low · The inventory page ordinal bypasses the count slot.** Every S4 page heading prints its one-based number as bare text (`src/report/html-inventory.ts:51`, `tests/privacy/report-html-expected.ts:129–131`). Apply the existing `count-page` role per privacy design §5.1, lines 173–185. This is a placement gap with no evidence of leakage.

## Evidence and limits

H2 reconstructs eligibility, task ownership, sources and catalogue questions separately (`tests/privacy/report-html-expected/fixtures.ts:21–44,94–168`). The resolving-link substitutions and evidence controls target meaningful faults (`tests/privacy/report-html-oracle.privacy.ts:190–265`). Literal checks supplement shared translation tables. My Node source checks covered 120 renders including 42 R21 changes in each language, all 152 slot patterns and 37,564 resolving fragment links. Four withheld-value comparisons were byte-identical.

The manual workflow requires the exact 18 bilingual self-audit cases to pass (`.github/workflows/report-self-audit.yml:25–50`). Its names match the declarations. The CI result in `docs/m4/gate-report.md:14` covers an earlier revision. I ran no Vitest, browser, workflow or live audit. Verify the corrected build before handing it to human reviewers. Manual WCAG review and the gate decision remain open.

**GO WITH CHANGES**
