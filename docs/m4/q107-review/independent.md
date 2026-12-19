# Independent engineering review · 19 December 2026

**HOLD for corrections before human review.** Compared `47e969c...204a52c` against Q107, report structure 4.3, privacy design 7.3 and the approved implementation note. All three P2 examples passed `checkRun` including C1–C8. Their real-world frequency is unknown.

## Spec

1. **P2 · A process is attributed where none exists.** In `tests/fixtures/grid-run.ts` build `NONE` and change only `criterionOnPageInProcess[0].status` to `failed`. With zero declared processes the theme says “1 process failure”, the criterion says “failed with process” and its open cell shows only “Page alone C passed” until the reader opens raw data. See `src/report/html-results.ts:61–75,101–116` and `html-pages.ts:34–40`. Show both differing saved outcomes, label the second as a saved result with no declared process and exclude it from process-specific counts. Check the summary, sheet and cell together.
2. **P2 · A page sheet contradicts its execution.** In the existing `sourceBoundaries` fixture (`tests/privacy/fixtures/report-html.ts:410–437`), `two/initial` is established. The page sheet says “The target could not be established.” It picks the first of two conflicting gap entries without the warning shown in Scope. Conversely, an unreached target absent from the list gets no such indication here. See `src/report/html-pages.ts:6–20`. Use the execution flag on the sheet, qualify conflicting list entries and link to their saved reasons. Preserve both rows.
3. **P2 · The overview can overstate coverage.** In `build(NONE)`, clear both covered arrays and add an untested `1.2.1` on `0/initial` with `check_error`. Both languages assert “Examined targets only” alongside zero examined targets. Duplicating one covered page and target also produces “2 pages · 2 targets examined”. See `src/report/html-view.ts:92–100` and `html-overview.ts:106–110`. Describe establishment directly or verify covered membership. Count distinct identities or label row counts explicitly. Keep every S1 occurrence.

Update the bilingual expectations and add direct checks. Under `tests/privacy/report-html-expected/`, the current assumptions appear in `criteria.ts:39–60,161`, `pages.ts:138–141,178,220–225` and `tasks.ts:6–10`.

## Standards and checks

No separate engineering blocker found. In-memory Node checks passed 34 renders, including reordered arrays and repeated references. All 19,990 fragment links resolved. All 1,638 task routes and returns matched their expected owners. I checked 730 displayed and 490 withheld finding paths, source links from `notice` and `inscription`, and identical HTML after changing withheld values and excluded evidence.

**Optional clarity.** Label 17 linked findings across two states as “test records” where only nine distinct tests exist (`html-evidence.ts:141–143`). Distinguish identically named processes on a shared page with an ordinal (`html-view.ts:38`).

Read-only source and synthetic HTML checks only. No browser, test runner, live audit or CI run. Manual WCAG 2.2 AA review and Fabien’s gate decision remain pending.
