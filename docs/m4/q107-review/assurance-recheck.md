# Q107 independent assurance recheck

Reviewed `204a52c…e2ebc85`, including runtime and tests through `b7ec2cc`. All original findings are closed in English and French. I found no material regression in this scope.

- **Medium · Process attribution.** Repeated the single change to the saved 8.5 result for `compte`. Theme 8 now counts one process failure and one separate discrepancy. The summary distinguishes `notice` from `compte`. The latter cell presents both outcomes and explains the absence of a process. A second unassigned page also stayed out of process counts. See `src/report/html-results.ts:61–83,109–135` and `tests/privacy/report-journeys.ts:87–100`.
- **Medium · Conflicting target lists.** The original duplicate `two/initial` rows count as two entries. Its sheet identifies the execution as reached and links to both statements. Nonadjacent duplicate rows also kept their correct destinations. The original `pairFixture` with an untested `home/initial` and zero covered targets now asks readers to check coverage in both locations. See `src/report/html-pages.ts:8–21`, `html-view.ts:95–105` and `tests/privacy/report-journeys.ts:75–85,103–122`.
- **Low · Inventory ordinals.** All 182 S4 page headings in the main recheck carried the correct one-based `count-page` slot. See `src/report/html-inventory.ts:49–52` and `tests/privacy/report-html-expected.ts:126–134`.

I compared the generated body source with H2’s expected events in memory. Across 124 renders covering 16 fixtures, baselines, all 42 R21 changes per language and stable-membership repeats, all 153 patterns appeared and all 40,684 fragment links resolved. The four withheld-value comparisons were byte-identical. All five URL whitespace pairs per language preserved their source text. The new fixtures also distinguish same-name processes and count test records across states.

This recheck used synthetic inputs and Node only. It establishes source behavior. Browser parsing, suite execution, CI and human WCAG evaluation require separate evidence. The verdict concerns readiness for human review.

**GO**

## Final delta

Reviewed `e2ebc85…3260c34386b1344eb1cd67010874c4d2aef47f1b`. No material assurance concern remains in this delta. The map now preserves case (`src/report/html-style.ts:66`). The added fixture gives two processes the same name and the distinct ids `book` and `BOOK`. The test opens the map and checks both labels with `allInnerTexts()` (`tests/report/fixtures.ts:84–93`, `tests/report/self-audit.test.ts:294–299`). The earlier shared-page navigation test remains intact.

The supplied `map-before.log:12–29` shows both languages failing because both labels read “RÉSERVER · BOOK”. The targeted rerun in `map-after.log:5–6` reports two passes and 16 skipped. I reviewed those logs and the diff without running a browser or suite. The revised wording in `docs/m4/report-structure.md:97` and `docs/m4/privacy-design.md:201–203,277` matches the case, coverage and R21 checks. Human review remains pending.

**GO**

## R11 ordering correction

`3260c34…8846080a697d3adf0a3969df0de2f2b0b69e0c57` changes only the qx086 expectation and its comment. R11 had assumed execution order. The audit sorts the saved target ids before publication (`src/engine/run.ts:253–261`, `src/engine/run-file.ts:35–38,145–148`). My independent synthetic check confirmed `home/account` precedes `home/initial` in both report sections, with both counts equal to 2 in English and French.

`tests/privacy/report-controls.ts:161–175,209–243` retains exact ordered recipients, both counts, qx083’s public-target exclusion, withheld-marker checks, H2 and bilingual regeneration. The supplied `replay-before.log:5–11` isolates the failed assertion. `replay-after.log:4–11` records both selected cases passing with 114 skipped. I reviewed the diff and logs without rerunning a browser or suite. No remaining concern with this correction.

**GO**
