# M4 build estimate

**2026-12-12, estimate session under Q101, for Fabien.** Planning only: nothing is built, no builder agent ran, and Codex did not review this. The build waits for Fabien's OK.

It estimates the whole M4 build against the settled design: `docs/m4/report-structure.md` revision 4.1, `docs/m4/privacy-design.md` revision 7.1, and decisions Q94 to Q100. Points are % of the weekly plan quota, as in `docs/cost-log.md`. They are estimates, not maximums.

## 1. The short answer

- **The whole build: 48 to 78 points**, about 60 expected.
- **All of M4, counting the 14 points the design already used: 62 to 92.**
- **That is over the 50 points the M3 gate report proposed** (`docs/m3/gate-report.md` section 6), by 12 to 42 points. Even the low end is over. Of the 50, 36 are left after the design. The build's low end alone is 48.
- **A smaller first slice, `grid.csv` end to end, costs 21 to 35 points** (section 5). It ends in something usable and makes a natural check-in.

## 2. What the history says

| Milestone | Proposed | Used | Ratio | Where it went |
|---|---|---|---|---|
| M2 | 40 | about 44 | 1.1× | |
| M3 | 45 | about 100 | 2.2× | Privacy guard: four Codex design rounds, then three build rounds that changed how the guard reads the page (Q80, Q81, Q83), about 36 points of correction in all. The features themselves (steps 4 to 12) took about 31 points against a forecast of 14 to 22. |
| M4 design | (inside 50) | about 14 | | Seven Codex rounds today: six HOLDs, then GO WITH CHANGES (all doc-only). About 2 points a round. |

Three things follow:
1. **Codex holds are the rule, not the exception.** It held the M3 design four times, held both M3 build reviews (the Q80 build review, the gate review at `8559eed`), and held the M4 design six times. The reserve below assumes every build review holds at least once.
2. **Build corrections cost more than doc corrections.** A doc round today cost about 2 points. An M3 build correction cost 4 to 11 (Q80: 7; the bare-press fix and recheck: about 4 to 6; Q93: about 4).
3. **Feature estimates ran about 1.5× low in M3.** The piece ranges below are set so that their high ends sit near that ratio.

## 3. The pieces

"Parallel" says whether a builder could work on the piece beside another one, on separate files. In practice the test suites must run one at a time (Q89), so the orchestrator serializes every test run, and at most two builders should work at once.

| # | Piece | Points | Depends on | Parallel | Acceptance check |
|---|---|---|---|---|---|
| P1 | **Reporter core and catalogue reader.** `run.json` read and schema validation; the narrow reader of `criteres.json` with its sha256 check against the recorded value; ruleset id, version and source-commit match (Q98, G6 a); the Q70 refusal of file references (D1 a); the refusal order of privacy design 3.4 (fixed message, exit 2, nothing written) | 3 to 5 | none | Yes, beside P3 | The reader yields the same ids, order, titles and tests as `loadOfficialData()` for every criterion; a changed byte in `criteres.json` is refused; R5, R17 and R18 pass |
| P2 | **Consistency refusals C1 to C8**, checked in order, the first failing rule named, no `run.json` text quoted (structure section 0, Q99, Q100) | 3 to 5 | P1 | After P1; beside P3 or P4 | One fixture per rule refused with that rule's name (R22), including the double faults where the earlier rule must win; R23 accepted (a declared step that isn't a sample page); every fixture already in the repo that the reducer produced passes all eight rules |
| P3 | **Fixed text in both languages.** French counterparts of the statement sentences in `src/schema/statements.ts`; legend; reason labels; section titles; the session notice; "None", "not in the sample", "value not shown" and the other fixed strings; the G5 title transform | 2 to 3 | none | Yes, beside P1 | Each English string has its French pair, tested as a pair; the G5 transform is tested on every catalogue title (R19's title part) |
| P4 | **`grid.csv`** (structure section 2): statements in full, legend, header, one row per catalogue criterion in official order, G4's NT, CSV quoting, the `'` prefix on formula-starting cells (Q96 a) | 2 to 3 | P1, P2, P3 | Beside P5 once P1 to P3 are in | R8, R19 (CSV part) and R20 pass in both languages |
| P5 | **`report.html` sections S1 to S7** (structure section 3): the slot template with full-path slot names, escaping, the element, attribute and CSS allowlists, the exact CSP, no script (D2 a); S4's sample inventory with the two withheld fields; S6 cells for every criterion and page; S7 blocks by the inclusion rule, with links that always resolve | 6 to 9 | P1, P2, P3 | Beside P4 and P8's oracle work | Every slot in the slot map, and only those (privacy design 5.1); R1 to R4, R6, R7, R11, R12, R16, R19 (HTML part) and R21 pass in both languages |
| P6 | **`evidence/` and writing.** `evidence/` created empty; exclusive create of each output; write, `fsync` and link publishing; cleanup of only its own partial file; each `--format` writes only its own file and refuses an existing one (Q96 b) | 2 to 4 | P1 | Yes, beside P4 or P5 | R9, R10, R14 and R15 pass, including injected failures at write, `fsync` and `link()` and a failing cleanup |
| P7 | **CLI wiring.** `report <run.json> --format html\|csv [--lang en\|fr]` (spec 11.1, G2 a); `audit` writing both outputs and `evidence/` into a fresh run folder; exit codes; fixed-form stdout and stderr lines | 1 to 2 | P4, P5, P6 | No | R13 passes; `audit` on the local fixture sites writes all three outputs; the "arrives in M4" line is gone from the help |
| P8 | **Privacy harness and rows.** The H2 decoded oracle and whole-document check; full-path placement checks against the slot map; the harness's own checker for C1 to C8; control rows; rows R1 to R23 (planned ids qx248 onward) in both languages | 9 to 12 | Oracle and checker: the design only. Rows: the piece each row tests | The oracle and checker, yes, beside P5. The rows follow their pieces | Every row fails on a reporter with its rule removed (mutation proof, as in Q93) and passes on the build; `pnpm test:privacy` passes run alone |
| P9 | **WCAG self-audit of the report.** The tool's own checks run on `report.html` from fixture runs, both languages, in a local browser (no live site); findings fixed | 2 to 4 | P5 | Beside P6 or P7 | The tool's own audit of each fixture report shows no `failed` result it can decide; the rest is listed for the human WCAG 2.2 AA review, which is not counted in points |
| P10 | **Regression on the working set**, locally: the 97 cases rerun, with `run.json` unchanged on every measure from the M3 baseline, and both outputs written for each | 1 to 2 | P7 | No | Same counts as `docs/m3/privacy-baseline.md`; no reporter refusal on any case |
| P11 | **Orchestration.** Diff reviews, `docs/m4-status.md`, check runs one at a time, relays to M1, the cost log, the gate report | 3 to 5 | throughout | | Every diff reviewed; status and cost log current |
| | **Build pieces, subtotal** | **34 to 54** | | | |
| P12 | **Codex review rounds and correction reserve** (section 4) | 14 to 24 | | | Every finding answered, fixed or listed as open for Fabien |
| | **Whole build** | **48 to 78** | | | |

**Against the privacy design's own figure.** Privacy design section 8 puts the privacy part at 18 to 25. Here that part is spread over P1, P2, P4, P5, P6 and P8, with its Codex share inside P12. P2 and P8 together come to 12 to 17, against the design's 11 to 14 for the same work. They are higher because M3's privacy rows overran: the step 10 test agent stopped at the 5-hour window limit, and five of its rows later needed tightening (Q93).

## 4. Codex rounds and the reserve (P12)

**Planned reviews, all read-only:**
1. After slice 1 (P1 to P4, the CSV parts of P6 to P8).
2. After the rest of the build (P5 to P10).
3. The gate review of the final commit.

**Reserve: 14 to 24 points.** Codex's review costs no plan points, but preparing each request, recording the answer and relaying it cost about 0.5 to 1 point each (1.5 to 3 for three). The rest is corrections. History says each review holds at least once, so the reserve plans for three to five HOLDs, each with its fix and recheck, at 3 to 5 points each (M3's build corrections, section 2). That gives 12 to 21, plus 1.5 to 3 for the reviews, about 14 to 24. The high end allows for one finding that changes a design rule and needs Fabien, as Q81 and Q83 did in M3.

**If the reserve runs out**, the work stops and reports at the next check-in. No scope is cut to make it fit (gate report, section 6).

## 5. Option: a first slice that ends in something usable

**Slice 1: `grid.csv` end to end, 21 to 35 points.**

What it holds: P1, P2 and P3 in full; P4; the CSV parts of P6 (exclusive create, publishing, cleanup for one file) and P7 (`report <run.json> --format csv [--lang]`); the CSV rows and the C1 to C8 checker of P8 (R5, R8, R10, R14 and R15 for the CSV, R17 to R20, R22, R23); Codex review 1 with its corrections.

| Part | Points |
|---|---|
| P1, P2, P3 | 8 to 13 |
| P4 | 2 to 3 |
| P6 and P7, CSV parts | 2 to 3 |
| P8, CSV rows and the C1 to C8 checker | 4 to 6 |
| Orchestration | 1 to 2 |
| Codex review 1 and its corrections | 4 to 8 |
| **Slice 1** | **21 to 35** |

**What you can use at the end:** `rgaa-assist report <run.json> --format csv --lang fr` (or `en`) writes the RGAA grid for any existing run folder. The file carries the three statements in full and the legend, refuses runs the catalogue can't place or whose records don't match (C1 to C8), and has passed its privacy rows and a Codex review. `audit` and `report.html` are unchanged until the rest of the build. `--format html` still says it arrives later.

**Why this slice:** P1 to P3 are needed by both outputs anyway, so nothing in the slice is thrown away. The grid is the smaller output and the one an auditor fills in, so it is useful on its own. And it puts the first Codex build review early, on the code every later piece builds on.

**The rest after slice 1: 27 to 43 points** (P5, the rest of P6 to P8, P9, P10, reviews 2 and 3 and their reserve, the gate report).

## 6. Order and check-ins

**Order:**
1. P1 and P3 side by side.
2. P2.
3. P4, then the CSV parts of P6 and P7.
4. P8: the CSV rows and the C1 to C8 checker.
5. Codex review 1, then its corrections. **Check-in K1.**
6. P5, with P8's H2 oracle and placement checks beside it.
7. The rest of P6, then P7 (`--format html` and `audit`).
8. P8: the HTML rows, in both languages.
9. P9, then P10.
10. Codex review 2, then its corrections. **Check-in K2.**
11. Codex's gate review of the final commit, its corrections, then the gate report. **Check-in K3.**

**Proposed check-ins** (build points; all of M4 including the design's 14 in brackets):

| Check-in | When | Expected at | Stop and report if reached before it |
|---|---|---|---|
| K1 | Slice 1 merged and reviewed | 21 to 35 (35 to 49) | 35 (49) |
| K2 | The whole build merged, Codex review 2 answered | 40 to 65 (54 to 79) | 65 (79) |
| K3 | Gate review answered, gate report written | 48 to 78 (62 to 92) | 78 (92) |

At each check-in: what is merged, what was used, and whether the rest still fits. Each check-in waits for Fabien's word; there is no timer and no automatic resume (Q78).

**The gate report's check-in at 20.** It was counted from the start of M4, which is now at 14. Read literally it falls 6 points into the build, before P2 is done. This estimate proposes K1 instead. If Fabien prefers a check-in at 20 build points, it falls inside slice 1, around the end of P4.

**Week boundaries.** The build is larger than one week's quota left over after other use. Each check-in is also a clean place to stop at a weekly reset.

## 7. Not counted

- The manual WCAG 2.2 AA review of the report (a human pass, as the gate report says).
- Option P1 (refusing a declared process step that isn't a sample page), which needs a spec change.
- F3's `--overwrite` flag and F2's check options in the report (privacy design section 9).
- Screenshots or evidence files: under Q70 and D1 (a), nothing schedules them.
- M3's open items (gate report section 4) not touched by the M4 outputs, such as the aria-labelledby names (R4) and the press race.

## 8. This estimate's own cost

Planning only, under Q101's cap of 3 weekly points. Logged in `docs/cost-log.md`.
