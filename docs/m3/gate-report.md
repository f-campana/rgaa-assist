# M3 gate report

**2026-12-09, from the M3 orchestrator, for Fabien.** M3 (steps, `expect`, a fresh context per target, saved sessions, capture policy, sample check) is at `7462524` (this report is a docs-only commit after it) on `main`. Under spec 14.1 the M3 gate needs no approval from Fabien. This report gives the cost and proposes M4's ceiling. M4 has not started.

Nothing is enabled, and no conformance or rate is computed. No real saved session was loaded: every session test uses synthetic storage-state files. Aubay was not used.

## 1. The gate (kickoff, "The gate")

| Criterion | Where it stands |
|---|---|
| Tests, typecheck and coverage validation green | Green at `7462524`, each run on its own: typecheck clean, test 1224 of 1224, test:privacy 144 of 144, no temp entries left. Coverage validation: 258 of 258 entries valid, 0 enabled. |
| Working set matches, or every change explained | Matches Q83 on every measure: 97 of 97 cases, 8868 items, 278 redactions, 0 check errors (`docs/m3/privacy-baseline.md`, "Step 11 regression"). |
| Engine cases of spec 10.2 | **15 of 15** held by tests: 8 in M1's contract tests, 6 in the step 4 and 5 tests, 1 new (`tests/engine/cases/session.test.ts`). The derivation cases also run through the engine (`tests/engine/cases/derivation.test.ts`). |
| Each capture channel of 8.7 tested with planted values on a saved run folder | Privacy suite 144 of 144 tests, rows qx001 to qx247 rows. Session case 1, a public page showing personal content when logged in: qx083 to qx085. Session case 2, a state that navigates to an account page: qx086. For model payloads, only that nothing is sent (Q66); for screenshots, that no image file is written (Q70). |
| The sweep's inventory has a test or a reason for every row | Yes: the "Tested by" column of `docs/m3/privacy-design.md` section 1. It does not claim no secret can ever reach the run folder. |
| Sample check matches 7.5, including what it can't check | Step 7, `src/sample-check/`, with its tests. |
| Codex reviewed the design and the final commit; findings answered or open | Design: four rounds, GO WITH CHANGES folded in (Q72, Q73). Final commit: see section 3. |
| Every diff reviewed; `docs/m3-status.md` current | Yes. |

## 2. The live site

Q90 allowed one logged-out run of `https://premiumshot.app/` with one extra state at most. **Step 11 loaded the site four times:**
1. run 1, the target plus the mobile-menu state;
2. run 2, the target alone at mobile width (390×844);
3. and 4. two probe scripts the step 11 agent wrote to look for a menu button and for elements that differ by viewport.

All four were logged out, with no session file, read-only, and printed counts only. The orchestrator should have held the agent to one run and didn't. The site's content stays in the git-ignored `runs/step11` folder and is not in git, the docs or the bridge. Result: target established, 0 check errors. The mobile-menu state couldn't be made, so the mobile-width run stands in for it.

## 3. Codex's review of the final commit, and what answered it

- **Gate review at `8559eed` (2026-12-08):** HOLD, incomplete. A `press` with no locator skipped the password check. Fixed in `d221bcb`: the focused element is checked through frames and shadow roots, and the press is refused whenever it can't be confirmed as not a password field. Ten refusal tests failed before the fix.
- **Recheck at `6e785c2` (2026-12-09), three read-only parts** (`docs/m3/codex-gate-recheck-2026-12-09.md`):
  1. The fix is confirmed, and no other route from a step reaches the keyboard or a field. HOLD only because the whole review was unfinished. M1 agreed it wasn't the second-hold stop.
  2. Error paths (R5, R7, C7): **GO.**
  3. Step 10 privacy rows: **GO WITH CHANGES**. Five rows weren't exact. Fabien chose to tighten them (Q93): a test agent made each row exact (`d4bd18b`, test code only), and each new assertion fails when its expected value is mutated. qx240, qx241, qx243 and qx244 still fail on `ece191a`, for the same reasons as before. No engine misbehaviour was found.
- Codex hasn't reviewed the tightened rows: Q93 didn't include another Codex pass. They are listed as open below.

## 4. Open items

Carried into M4 or later. None blocks the M3 gate, but several must be settled before anything is enabled.

**Privacy and engine**
- The race in design 7: focus or the target can change between the password check and the key or fill.
- Fail-closed over-refusal: a press is refused when focus is on a closed shadow host or a frameless object or embed.
- Frames that Playwright doesn't list.
- F2: a page can echo a typed value outside the protected field. Masking known fill values is Fabien's decision.
- A refused session still reports the requested viewport as `applied`.
- Gate item 15 is only partly split: 8 sanitiser redactions, 0 token-rule redactions, and 270 by the guard, not split by reason (that needs a counter in `src/`).
- R2: the isolated-world static test is a tripwire, not a proof.
- R4: accessible names built through `aria-labelledby` must be fixed before any check writes names.
- The template-content locator; family C's F2 parts; same-URL frames over-withheld; the designMode limit.
- Codex hasn't reviewed the Q93 row tightening (`d4bd18b`).
- The declared `saved.count` has no single meaning across the older rows. The type's comment says per item; the new check, limited to qx243 and qx244, reads item 0. On 40 older rows (in `rows.ts` to `rows5.ts`) the declared numbers don't fit the item-0 reading. No number was changed, and settling the meaning is open.
- qx080 and qx086 don't assert the masked address query in `home/initial`'s html snippet (the test agent's note).
- A library caller (not the CLI) could read a raw exception itself (Codex, part 2).
- The engine imports `captureWarnings` from `src/sample-check/`.

**Capture (Q70)**
- Design 4.10's wrapped-capture-call test and its killed-process case aren't built; a static scan of `src/` holds the no-capture rule instead.
- Fabien still has to confirm that Q70 replaces the kickoff's screenshot work.

**From M2, still open**
- The M2 record differences (M2 gate report section 4, items 1 to 5) are settled before the entries concerned are enabled.

**Process**
- The test suites must run one at a time (Q89 temp guard).
- The 56k-element timing test fails under heavy machine load (Spotlight); its limit is unchanged.
- Step 11's four live loads (section 2).

## 5. Cost

M3's points of the weekly all-models limit, from the cost log (`docs/cost-log.md`). Readings include other use of Fabien's plan, including the M1 session's relays and verification; Codex doesn't use the plan. An estimate, not a maximum.

| Part | Decisions | Points |
|---|---|---|
| Privacy-sweep design, four Codex rounds | Q67 to Q72 | 11 |
| Harness and engine guard start | Q73 to Q75 | 6 |
| Finish step 3 | Q77, Q79 | about 20 |
| Codex's build-review HOLD fixed | Q80 | 7 |
| Broad frame rule: design, then build | Q81, Q82 | about 8 |
| Isolated guard: design, build, Claude review fixes, sanitiser gap | Q83 to Q86 | about 11 |
| Plan for steps 4 to 12 | Q87 | under 1 |
| Steps 4 to 8, review fixes, temp leftovers | Q88, Q89 | 13 |
| Steps 10 to 12 and the bare-press fix | Q90, Q91 | about 18 |
| Recheck, row tightening, this report | Q92, Q93 | about 6 |
| **Total** | | **about 100** |

Q66 estimated 45 points. **M3 used about twice that.** Most of the overrun is the privacy guard: the design took four Codex rounds, and three later rounds (Q80, Q81, Q83) each changed how the guard reads the page. Steps 4 to 12, the milestone's own features, took about 31 points, near the 14 to 22 forecast plus correction rounds. API-equivalent cost (spec 14.3) was not recorded: the token counts don't split input, cached and output tokens.

## 6. Proposed M4 ceiling

**50 points of the weekly all-models limit, with a check-in at 20.** An estimate from two milestones, both of which overran.

- **What M4 builds:** `grid.csv`, `report.html` and the evidence folder (spec 14.1). The three statements and the legend must be in every output, proven by test. The report must pass its own audit and a manual WCAG 2.2 AA review.
- **Why 50:** M2 used about 44 against 40. M3 used about 100 against 45, mostly on the privacy guard, which M4 reuses rather than redesigns. M4 adds new places evidence is written (the grid, the report, the evidence folder), so the privacy sweep's inventory needs new rows and planted-value tests for each. That is the part most likely to draw Codex holds.
- **Split:** about 25 for the build, 10 for the privacy rows of the new outputs, 15 kept for Codex's correction rounds.
- **Order:** the privacy design for the new outputs first, reviewed by Codex before the build, as in M3.
- **Check-in at 20:** pause and report what is merged and whether the rest fits. No scope is cut to make it fit.
- **Not included:** the manual WCAG 2.2 AA review of the report is a human pass and isn't counted in points.

M4 starts only on Fabien's word.
