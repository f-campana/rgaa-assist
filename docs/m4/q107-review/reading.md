# Q107 independent reading review

**GO WITH CHANGES** for human review after the corrections below. Reviewed `204a52c` against `47e969c` on 19 December 2026. The first two findings concern unusual inputs that pass the report checks. They do not establish that the reducer produces those contradictions.

## Reader findings

1. **A page sheet can contradict its execution.** In the existing `sources` fixture (tests/privacy/fixtures/report-html.ts:410–437), `two/initial` is established. Its two recorded gap reasons disagree. Page 3 declares “The target could not be established.” The mismatch warning lives elsewhere in Scope. src/report/html-pages.ts:9–20 takes the first gap as fact, and tests/privacy/report-html-expected/pages.ts:174–179 repeats that choice. Show the execution flag on disputed targets, qualify the saved list and link to its entries. Check the reverse case of an unestablished target missing from the list as well.

2. **A discrepancy can be attributed to a nonexistent process.** In `processJourneys()` (tests/privacy/fixtures/report-html.ts:349–407), set only the local 8.3 status on `compte` to `passed`. The process list is empty. The page and criterion summaries say “failed with process”, and theme 8 counts a second process failure. The linked cell shows only “C passed” until the reader opens raw data. See src/report/html-results.ts:61–77,101–116 and html-pages.ts:34–40. Display both differing saved results at the destination, label this as a discrepancy with no declared process and exclude it from process effects. Test the summary, page and cell together.

3. **Shared processes can have indistinguishable labels.** In the same fixture give `book` and `alert` the same display name. Only IDs must be unique (src/schema/sample.ts:193–195,219–221). On `notice`, both fault sources then have the same heading (src/report/html-view.ts:38, html-overview.ts:30–38, html-pages.ts:52–54). Disambiguate collisions consistently in map, sheet and criterion with a generated ordinal tied to sample order. Cover that reference in the slot map and a bilingual shared-page test.

4. **The evidence count conflates records and tests.** src/report/html-evidence.ts:141–143 labels 16 findings on `recherche` 1.1 as “16 tests” for eight test IDs across two targets. Keep the sum and label it “16 test records” or “16 fiches de test”. Assert both labels for this two-state fixture.

## Evidence and handoff

I inspected Q107, the approved reading examples, privacy rules, renderer, CSS and test sources. Node 24.12.0 ran `checkRun` and `renderReportHtml` in memory across 14 synthetic fixtures in both languages. In the generated markup all 15,116 fragment links resolved uniquely. All 1,586 task occurrences had a French question and exactly one return link inside their destination. I also reproduced the cases above in both languages.

No browser, Vitest or assistive technology was run here. The keyboard helper checks focus and destination geometry in the loopback tests (tests/report/keyboard.ts:7–38). The layout probes enlarge text at 320 pixels and emulate print (tests/report/layout.ts:49–78). Verify actual offline disclosure jumps, focus after returns, long-list context, zoom, language switching and physical pagination with the reviewer. Update docs/m4/human-review.md:3,24,33–37 first. It still anticipates Claude’s pass, describes separate S6/S7 navigation and excludes the now-required viewport (docs/m4/privacy-design.md:114).
