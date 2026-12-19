# Q107 independent reading recheck

**GO for human review.** On 19 December 2026 I rechecked `e2ebc85` against `204a52c`. All four [original reproductions](reading.md) are corrected in English and French. I found no material regression in the reviewed changes.

| Original finding | Verified result |
|---|---|
| Conflicting gaps | The page for `two/initial` states that the execution reached the target and links to both contrary entries. An omitted reason and multiple entries on an unreached target have distinct wording. See src/report/html-pages.ts:8–21. |
| No process | Changing only the local 8.3 result on `compte` to passed now shows both C and NC in the linked cell. Theme 8 separates the one unassigned difference from the one real process failure. See src/report/html-results.ts:61–82,109–135 and html-pages.ts:51–59. |
| Duplicate process names | Both `Same · book` and `Same · alert` identify the correct tracks, page sources and criterion steps. The new ID reference is documented in docs/m4/privacy-design.md:179 and emitted in src/report/html-view.ts:38–42. |
| Record units | `recherche` 1.1 and `horaires` 1.6 now say 16 and 20 test records respectively, with corresponding French labels. See src/report/html-evidence.ts:141–144. |

**Small remaining visual risk.** The opening map uppercases its headings (src/report/html-style.ts:66). With identical names and valid IDs `book` and `BOOK`, the distinct generated strings would both read “SAME · BOOK”. Preserve the original case of dynamic heading text. This is a CSS inference. The page and criterion remain distinct.

**Worksheet.** The offline tasks and checkpoints in docs/m4/human-review.md:19–48,58 match the six supplied synthetic inputs rendered afresh, including both exact library returns, the demo’s 258 unreached entries among 473, the two distinct language-check outcomes and the booking-only title source. The demo pair differs only in the requested report language. The worksheet now describes the merged evidence route and fixed viewport.

**Method and limits.** I inspected the changes and used Node 24.12.0 in memory with `checkRun` and `renderReportHtml`. Across 32 repository-fixture outputs and six private examples, all 62,592 fragment links resolved uniquely in the markup. Each of 13,278 task occurrences included a French question and exactly one return link within the destination. I did not use prior HTML, a browser or Vitest. Actual focus, offline navigation, assistive technology, reflow and print pagination remain for human evaluation. The M4 decision stays open.

## Final delta · 19 December 2026

**GO for human review stands at `3260c34386b1344eb1cd67010874c4d2aef47f1b`.** The remaining case issue above is closed. The only runtime change since `e2ebc85` preserves case in map headings (src/report/html-style.ts:66). No other rule forces these headings to uppercase. The new fixture gives two “Réserver” processes the IDs `book` and `BOOK` (tests/report/fixtures.ts:84–93). The browser assertion opens the map and checks both rendered labels with `allInnerTexts()` (tests/report/self-audit.test.ts:294–299).

I reviewed the source and supplied logs without rerunning the browser or suites. `map-before.log` lines 12–29 show the same uppercase label twice in both language cases. `map-after.log` lines 5–8 record two passes and 16 skipped cases in the focused run. I found no further issue in this delta. Human assessment and the M4 decision remain pending.
