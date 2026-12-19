# Independent engineering recheck · 19 December 2026

**GO for human review at `e2ebc85`.** All three P2 findings in [the first review](independent.md) are closed. No new engineering blocker surfaced in the corrected diff from `204a52c`.

## Spec

- **Process attribution.** Replayed the process-free failure in English and French. The theme, criterion, sheet and cell now distinguish the discrepancy. Both saved statuses are visible. All 25 local and combined status pairs in each language preserved the expected evidence eligibility. A mixed fixture kept the real process failure separate from the identical change on an unrelated page. See `src/report/html-results.ts:61–83,109–135` and `html-pages.ts:51–59`.
- **Target state.** The page for `two/initial` reports the reached execution and links to both conflicting list entries. The unreached `accueil/initial` identifies an absent reason. When I interleaved other targets, the map linked to the first matching row and the page linked to both correct rows. See `html-pages.ts:6–21` and `html-overview.ts:48–54`.
- **Coverage.** With empty covered lists and a reached untested target, the wording now directs readers to check coverage. Repeated covered ids counted once while both rows remained in S1. See `html-view.ts:95–105` and `html-overview.ts:104–116`.

Both optional clarifications landed. The 17 findings on `horaires` are labelled test records, and identical process names carry their distinct ids. See `html-evidence.ts:141–144` and `html-view.ts:38–42`.

## Standards and checks

I inspected the updated requirements, implementation and fixture assertions. Across 42 bilingual synthetic renders, including reordered arrays and repeated references, all 26,280 fragment links resolved and all 1,722 task routes and returns matched their expected owners. I checked 1,106 displayed and 938 excluded finding paths. Changing withheld values or excluded evidence left the HTML unchanged. The source links from `notice` and `inscription` still matched their named processes.

The checkout stayed clean. This recheck used source and in-memory Node checks only. Browser behaviour, CI and test suites were outside this pass. The manual WCAG 2.2 AA review and Fabien’s gate decision remain pending.

## Final delta

**GO for human review at `3260c34386b1344eb1cd67010874c4d2aef47f1b`.** No new finding in the five files changed since `e2ebc85`. The map now preserves case (`src/report/html-style.ts:66`). The bilingual regression opens the map and checks rendered text for `Réserver · book` and `Réserver · BOOK` (`tests/report/self-audit.test.ts:294–299`). The supplied before log shows both labels collapsed to `RÉSERVER · BOOK` in both languages. The after log reports both selected tests passed, with 16 others skipped. I reviewed those logs and the diff without running a browser or suite. The revised case rule, R21 comparisons and reader cases match the implementation. Manual review and gate approval remain open.

## R11 expectation correction

**GO for human review at `8846080a697d3adf0a3969df0de2f2b0b69e0c57`.** The only change since `3260c34` corrects qx086’s expected order. The run contract sorts targets by id (`src/schema/run.ts:460–461`). The writer uses UTF-16 order (`src/engine/run-file.ts:35–38,145–148`), so `home/account` precedes `home/initial`. Both appear on the same page and both views preserve that order. The test still checks both exact recipients, both counts and qx083’s exclusion of the public target (`tests/privacy/report-controls.ts:158–175`). Static review only. No browser or suite run in this pass.
