# M3 steps 4 to 12: plan and estimate (Q87)

Written 2026-12-05 on `main` at `68f210f`. Planning only: nothing here starts without Fabien's word, step by step or as a whole. Step numbers follow `docs/m3-kickoff.md` "Order of work". The privacy guard (steps 2 and 3, Q80 to Q86) is built and has had three build reviews: Codex HOLD, Claude GO WITH CHANGES (Q83), and Claude GO WITH CHANGES (Q85) with the small fixes done.

## Basis for the figures

Actual costs from `docs/cost-log.md` (1 point = 1% of the weekly all-models limit):

| Work | Points |
|---|---|
| Q81 build: engine rules, rows, two fix rounds | about 7 |
| Q83 build: isolated world, rows, static test | about 6 |
| Q85 small fixes: one engine fix, four row pins | about 3 |
| Q86: one engine fix with a route test | about 1 |
| Design and estimate docs per decision | about 1 |

Each core builder pass (about 200k to 320k tokens) costs about 3 to 4 points. A Sonnet test agent pass (about 120k to 180k) costs about 1.5 to 2. Orchestration, checks and merge cost about 1 per step.

## Steps

### Step 4. Steps, `expect` and states
- **Delivers.** Target states driven by declared steps (`goto`, `click`, `fill`, `press`, `wait`, …) and `expect` conditions. Not established means `target_not_established`, with a fixed reason. Every Playwright error goes through the sanitiser and the declared-error rule, because messages carry addresses, locators and values.
- **Files and areas.** `src/engine/` (target, run, run-file), and the sample schema only where the spec already defines it. Tests are in `tests/engine/`.
- **Depends on.** The guard (done). Must come before steps 5, 6 and 10.
- **Acceptance.**
  - Engine tests for each step kind and expectation.
  - Error messages pass the static check and the fixed-message rule.
  - `fill` values never appear in output. A test plants a marker in a filled value and searches every channel.
  - The working set still matches.
- **Risks.**
  - `fill` puts typed text into fields and boxes, the first time the tool itself writes protected text. The guard must withhold it: the R1 CSS boxes, designMode and the isolated world all apply.
  - Checks running after steps may see a changed page (open point "checks run one after another").
- **Estimate.** 5 to 7 points: core builder 3 to 4, a test agent for the `fill` channel 1.5 to 2, orchestration 1.

### Step 5. Saved sessions
- **Delivers.** Loading a storage-state file for a target. A missing, unreadable or invalid file is handled without printing its content (design C7). The run file records that the target was examined with the session (choice 5), and `sessionLoaded` is set for step 6.
- **Files and areas.** `src/engine/` (launch, target, run-file), with synthetic storage-state fixtures only.
- **Depends on.** Step 4.
- **Acceptance.**
  - Error tests for all three failure kinds, with planted markers in the file.
  - No real session is loaded anywhere (kickoff rule).
  - The engine cases "expired session" and "public page examined with the saved session" are ready for step 8.
- **Risks.**
  - Session rotation on the server (open point).
  - Cookies or tokens could reach errors or the run file: test it.
- **Estimate.** 3 to 4 points.

### Step 6. Capture policy
- **Delivers.** Under Q70 there are no screenshots in v1 (design 4.10, section 6 kept as history). What remains:
  - the `capture.screenshots` schema question (open point; Q66 made the field optional and it now follows Q70);
  - nothing captured on a target that wasn't established;
  - the no-image claim limited to tool-controlled locations (design 4.10, 7).
- **Files and areas.** The schema, `src/engine/run.ts`, and design 4.10.
- **Depends on.** Step 5, because of `sessionLoaded`.
- **Acceptance.** The schema validates. The tests cover the no-image rule (the qx064 image scan already searches the run folder and temp folders). Behaviour on targets that weren't established is tested.
- **Risks.** Small. Fabien must confirm that Q70 replaces kickoff step 6's screenshot work.
- **Estimate.** 1 to 2 points.

### Step 7. Sample check against 7.5 (parallel with step 4)
- **Delivers.** The sample check module, with what it cannot check stated. It includes Q70's deferred warning and the explicit-setting distinction (Q80 item 4).
- **Files and areas.** A new module under `src/` outside `src/engine/` (the sample check), with its own tests. The module builder doesn't touch the engine.
- **Depends on.** Nothing from step 4; it can run alongside it.
- **Acceptance.** Every rule of 7.5 is tested or stated as unchecked. Q70's warning is shown.
- **Risks.** Small: only rules that read the schema.
- **Estimate.** 2 to 3 points.

### Step 8. Engine cases of 10.2
- **Delivers.** Every case in the kickoff table (target, session, derivation, approval, reduction), written by an agent that builds none of the features. First it lists which cases M1's contract tests already hold. `not_tested` is a passing result where expected. Cases that need an enabled entry use an in-memory copy.
- **Files and areas.** `tests/engine/cases/` or similar. Read-only on `src/`.
- **Depends on.** Steps 4 and 5 (target and session cases). The derivation, approval and reduction cases can start earlier.
- **Acceptance.** Reported as "x of n cases", each with its expected result.
- **Risks.** A case may show an engine gap. The fix goes back to the step 4 or 5 owner and adds a round.
- **Estimate.** 3 to 4 points, plus 1 to 3 if cases expose engine fixes.

### Step 9. Check-in
- **Delivers.** A report to Fabien: cost so far, the state of steps 4 to 8, and the open items. Fabien decides whether to go on.
- **Estimate.** About 1 point. **Fabien decides here.**

### Step 10. Extend the sweep to the new channels
- **Delivers.** Privacy rows for the channels steps 4 to 6 added: step and expect errors, `fill` values, storage-state errors (C7), session-examined pages (the gate's two session cases: a public page showing personal content when logged in, and a state that navigates to an account page, with the model switches off). Then the whole sweep runs, and the inventory gets a test or a written reason for every row.
- **Files and areas.** `tests/privacy/` (test agent), and design 1 and 4.3 rows.
- **Depends on.** Steps 4 to 6.
- **Acceptance.** Every inventory row is tested or explained. The new rows fail on the code before each step's guard work where they are leak rows. `pnpm test:privacy` is green.
- **Risks.** The new channels may need guard changes, which means an engine round.
- **Estimate.** 3 to 5 points.

### Step 11. Regression
- **Delivers.** The working set (97 cases) and the runs of choice 6. Choice 6 is one logged-out run of `https://premiumshot.app/` with one extra state (a mobile-width menu, if the page has one). No Aubay, and no real session. It also measures:
  - the evidence cost against the step 3 table;
  - gate item 15 (generated names), so far only an aggregate.
- **Files and areas.** `docs/m3/privacy-baseline.md` and the regression report.
- **Depends on.** Steps 4 to 10.
- **Acceptance.** The working set matches exactly or every change is explained. The live run completes, and its content stays in the local run folder (choice 5) and off git and the bridge.
- **Risks.** The live site may have changed. Its content must never be copied into docs.
- **Estimate.** 1 to 2 points.

### Step 12. Codex's review, corrections, gate
- **Delivers.** Codex reviews the final commit (the gate requires Codex; a Claude review doesn't replace it). Its findings are answered or listed as open. Then the gate report to Fabien, with the cost log and a proposed ceiling for M4.
- **Depends on.** Everything above.
- **Risks.** The OpenAI filter stopped Codex twice in this area (Q81). If it blocks again, Fabien decides between Codex with Daybreak, another reviewer, or listing the gap.
- **Estimate.** Corrections 2 to 5 points (Q80 and Q81 each took about 7, but the guard is now reviewed), plus the gate report, about 1. Codex's review costs no Claude points.

## Order and parallel work

1. Step 4 and step 7 in parallel: different owners, no shared files.
2. Step 5, then step 6, under the same engine owner.
3. Step 8 can start its derivation, approval and reduction cases during steps 5 and 6. The target and session cases follow step 5.
4. Step 9, the check-in.
5. Step 10, then step 11.
6. Step 12.

## Review passes

- **After step 5 (or 6):** a Claude review of the step 4 and 5 engine diffs and the `fill` channel, 2 to 3 points. This is where new protected text first enters the tool.
- **After step 10:** an optional Claude pre-review of the extended sweep, 2 to 3 points, so step 12 isn't a third hold.
- **Step 12:** Codex, as the gate requires.

## Open items and where they bind

| Item | Binds | Note |
|---|---|---|
| R1, CSS-editable areas | done (Q85, Q86) | Matters again for `fill` in step 4 |
| R4, accessible names via `aria-labelledby` | before any check that writes accessible names | No current check does. If steps 4 to 10 add one, fix R4 first (about 1 to 2 points) |
| R2, static test is a tripwire | step 10 or 12 | Hardening is about 1 point. Reviewers should know the limit |
| Q70 warning and explicit setting | step 7 | Deferred by Q80 |
| Gate item 15, generated names, aggregate only | step 11 | Classify masks by rule. The measurement script needs a rule tag on each mask (about 1 point, engine) |
| Template-content locator withheld | step 10 or limits | Decide: build a locator, or list it as a limit |
| Family C F2 parts differ from design 3.6 | step 10 | Align the design text with the code (dedupe by descriptor), or change the code |
| One whole-page read per provider | step 11 or M4 | A performance note, not privacy |
| Two frames with the same URL in one target | step 10 or limits | Over-withheld today. The review also noted the `readFrameIdentity` fallback by position |
| designMode toggle race, stylesheet undo | limits (design 7) | Already listed |
| M2 record differences (gate items 1 to 5) | before anything is enabled | M3 enables nothing, so these stay open into M4's gate |
| M4 ceiling | step 12 | Proposed in the gate report |

## Total

| Step | Points |
|---|---|
| 4. Steps, `expect`, states | 5 to 7 |
| 5. Saved sessions | 3 to 4 |
| 6. Capture policy (under Q70) | 1 to 2 |
| 7. Sample check | 2 to 3 |
| 8. Engine cases | 3 to 7 |
| 9. Check-in | 1 |
| 10. Sweep extension | 3 to 5 |
| 11. Regression | 1 to 2 |
| 12. Corrections and gate report | 3 to 6 |
| Claude review after step 5 | 2 to 3 |
| Optional Claude pre-review after step 10 | 0 to 3 |
| R4 and gate-item-15 tagging, if needed | 0 to 3 |
| **Total** | **24 to 46** |

At about 1 point per percentage point, steps 4 to 12 fit in one weekly quota at the low end, or about half of a second one at the high end.

## Decisions for Fabien along the way

1. **Points for steps 4 to 8, or for each step.** The check-in at step 9 is the natural stop.
2. **Step 6 scope.** Confirm that Q70 replaces the kickoff's screenshot work, leaving only the capture policy.
3. **Review after step 5.** Claude, Codex, or none.
4. **R4.** Fix it first if any step adds a check that writes accessible names.
5. **Template-content locator and same-URL frames.** Build them or list them as limits.
6. **Step 12 reviewer** if Codex's filter blocks again.
7. **The M4 ceiling**, in the gate report.
