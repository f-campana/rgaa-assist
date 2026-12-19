# Cost log

Plan: Claude Pro, extra usage off. Figures are shares of plan limits, read from the app's usage card. Spec 14.3 asks for one line per milestone and role.

## M1

### Baseline, 2026-11-16 16:08 UTC

Read before any M1 work. Fabien used a limit reset on this day; the weekly windows still end on 2026-11-21 16:00 UTC.

| Limit | Used | Resets |
|---|---|---|
| 5-hour | 14% | 2026-11-16 21:00 UTC |
| Weekly, all models | 45% | 2026-11-21 16:00 UTC |
| Weekly, Fable | 2% | 2026-11-21 16:00 UTC |

The all-models figure was not zero, so Fabien decided the ceilings are counted from this baseline (Q38): check-in at 65% all-models, stop at 85%, Fable stop at 50%.

### Usage by step

| When (UTC) | After | All models | Fable | Notes |
|---|---|---|---|---|
| 2026-11-16 16:08 | Baseline | 45% | 2% | |
| 2026-11-16 16:17 | Start decisions, data vendored, scaffold merged, two builders launched | 48% | 7% | 5-hour window at 41%. The orchestrator's own setup is most of this. |
| 2026-11-16 16:42 | Schemas and contract merged, reviewed and frozen; axe table and packets merged | 54% | 11% | 5-hour window at 83%. The Opus schemas builder used about 300k tokens, the two Sonnet builders about 80k and 110k. |
| 2026-11-16 21:02 | 5-hour window reset; two Opus builders relaunched after being cut off at 17:00 | 56% | 13% | The cut-off launch cost about 2 points and produced nothing. |
| 2026-11-16 21:17 | Implementation and contract tests merged; 180 of 185 contract tests pass, 5 have wrong fixtures and are being fixed | 63% | 22% | 5-hour window at 54%. Builders: about 173k and 233k tokens. |
| 2026-11-16 22:35 | Pilot of 14 entries merged (Opus, high effort, about 288k tokens) | 67% | 24% | 5-hour window at 81%. |
| 2026-11-16 23:15 | Codex's cross-check read and verified; decisions Q40 to Q42; guide corrected; handover written | 68% | 26% | 5-hour window at about 90%. |
| 2026-11-17 02:02 | Fresh Opus orchestrator session started (Q42); corrections builder launched (Opus, high) | 69% | 29% | 5-hour window at 2%, just reset. |
| 2026-11-17 02:14 | Corrections merged (`0352c75`; Opus, high, about 203k tokens); contract-test builder for `always` launched (Sonnet) | 71% | 29% | 5-hour window at 14%. |
| 2026-11-17 02:16 | Contract tests for `always` merged (`2b12c9a`; Sonnet, medium, about 105k tokens); Codex re-check requested | 72% | 29% | 5-hour window at 18%. |
| 2026-11-17 11:35 | Codex's re-check read and verified; guide corrected; second corrections builder launched (Opus, high) | 74% | n/a | 5-hour window at 18%. The usage card no longer shows a Fable line. |
| 2026-11-17 11:45 | Q43 applied (Opus medium about 100k, Sonnet medium about 92k tokens); 8.3.1 and 11.1.1 corrected (Opus high, about 152k tokens); focused re-check requested | 77% | n/a | 5-hour window at 38%. |
| 2026-11-17 13:40 | 8.3.1 witness fix merged (Sonnet medium, about 84k tokens); Codex's confirmation clean; entries builder A launched (Opus high, 10 tests) | 80% | n/a | 5-hour window at 62%. The corrections cycle cost about 11 points of the weekly limit in all. |
| 2026-11-17 14:15 | Batch 1 merged: builder A (Opus high, about 232k tokens, 10 entries), builder B (Opus high, about 257k tokens plus a run cut by the 5-hour limit, 11 entries); 85% stop lifted (Q44) | 86% | n/a | About 6 points for 21 entries: 0.29 point per entry. 5-hour window at 12% after its reset. |
| 2026-11-17 14:40 | Batch 2 merged: builders C (Opus high, about 237k tokens, 12 entries) and D (Opus high, about 210k tokens, 9 entries); batch 3 launched | 91% | n/a | About 5 points for 21 entries: 0.24 point per entry. |
| 2026-11-17 14:50 | Batch 3 merged: builders E (Opus high, about 186k tokens) and F (about 196k tokens), 30 entries all `none`; batch 4 launched | 94% | n/a | About 3 points for 30 entries: 0.1 point per entry when no claim is made. 5-hour window at 67%. |
| 2026-11-17 15:00 | Batch 4 merged: builders G (Opus high, about 231k tokens, 22 entries) and H (about 226k tokens, 21 entries); paused | 97% | n/a | About 3 points for 43 entries. 5-hour window at 94%. 129 of 258 entries written. |
| 2026-11-17 15:20 | Fabien used a limit reset; batches 5 and 6 launched (four Opus builders) | 1% | n/a | 5-hour window at 7%. The weekly window still ends 2026-11-21 16:00 UTC. |
| 2026-11-17 16:30 | Builders I, J, K merged (Opus high, about 228k, 218k, 214k tokens; 63 entries); batch 7 launched | 9% | n/a | 5-hour window at 66%. About 8 points of the weekly limit for 63 entries so far, L still running. |
| 2026-11-17 16:45 | Builder L merged (Opus high, about 245k tokens, 14 entries); M and N stopped before any commit; paused for Fabien's other work | 11% | n/a | 206 of 258 entries written. 5-hour window at 82%. |
| 2026-11-17 21:35 | Resumed at Fabien's request; builders M, N and O (Opus high, 54 tests) launched in parallel | 14% | n/a | Weekly rose 11% to 14% during the pause from Fabien's other work. 5-hour window at 2%. |
| 2026-11-17 21:45 | Builder O merged (Opus high, about 205k tokens, 19 entries, all `none`) | 18% | n/a | 223 of 258 entries written. Three builders ran together: weekly 14% to 18%, 5-hour window 2% to 30%. |
| 2026-11-17 21:50 | Builder N merged (Opus high, about 259k tokens, 19 entries: 11.8.2 `full`, 11.8.3 and 11.9.1 `fail_only`) | 19% | n/a | 242 of 258 entries written. 5-hour window at 43%. |
| 2026-11-17 22:00 | Builder M merged after one correction (Opus high, about 258k tokens, 16 entries: 10.11.1, 10.12.1, 10.13.2 `fail_only`) | 21% | n/a | All 258 entries written. Batches 7 and 8 together: weekly 14% to 21%, about 0.13 point per entry. 5-hour window at 53%. |
| 2026-11-17 22:25 | Codex's cross-check of all 258 entries (Codex's own plan, not counted here); orchestrator verification, Fabien's rulings Q45 to Q48, corrections builders P and Q launched (Opus high) | 21% | n/a | 5-hour window at 58%. |
| 2026-11-17 22:35 | Corrections builders P (about 238k tokens, 18 entries) and Q (about 197k tokens, 15 entries, one follow-up) merged | 26% | n/a | Claims now: fail_only 16, full 4. Weekly 21% to 26% for the corrections. 5-hour window at 91%. |
| 2026-11-17 23:00 | Codex's focused re-check read; last corrections briefed, launch held for the 5-hour window | 26% | n/a | 5-hour window at 96%, resets 02:30 UTC. |
| 2026-11-18 02:50 | Builder R merged (Opus high, about 159k tokens, last corrections: 10.5.2, 10.1.2, wording) | 28% | n/a | 5-hour window at 14% after its reset. |
| 2026-11-18 09:30 | Confirmation request sent; gate package drafted with the minimum useful set | 30% | n/a | 5-hour window at 10%. M1 so far: about 78 points of the weekly limit (52 before Fabien's reset, 26 after), an upper bound. |
| 2026-11-18 11:30 | Codex's confirmation read; builder S merged (Opus high, about 117k tokens, 10.1.1 case and noscript) | 32% | n/a | 5-hour window at 28%. |
| 2026-11-18 13:00 | Codex's 10.1.1 re-check read (clean); gate package finished | 33% | n/a | 5-hour window at 37%. M1 in all: about 81 points of the weekly limit (52 before Fabien's reset, 29 after), an upper bound. |
| 2026-11-18 13:25 | Dry run on a published audit (Q49), two proposals, Fabien's M1 approval (Q50) | 37% | n/a | 5-hour window at 62%. M1 closed at about 85 points of the weekly limit (52 before Fabien's reset, 33 after), an upper bound that includes the dry run and the proposals. |

**M2 ceiling (Q51):** 40 points of the weekly all-models limit, check-in at 20, counted from a baseline recorded when M2 starts.

### What day 1 says about cost

- One full 5-hour window is worth about 13 points of the weekly all-models limit.
- M1's allowance of 40 points is therefore about three full windows. Day 1 used 9 points.
- The orchestrator on Fable is expensive: each of its review turns costs several points of a 5-hour window. Keep its turns few.
- **The orchestrator is the largest single cost.** By 21:17 UTC M1 had used 18 points of the all-models limit, and the Fable limit had moved 20 points. This thread carries a context of over 300k tokens, and every turn pays for it again. A fresh orchestrator session that starts from `docs/m1-status.md` would cost far less per turn.
- **The check-in at 65% arrives with no entry written.** The foundations (schemas, contract, implementation, contract tests, tooling, guide) took 18 of the 40 points.

### Projection from the pilot

- The pilot took about 3.5 points of the weekly all-models limit for 14 entries: about 0.25 point per entry.
- The 244 remaining entries would take about 61 points at that rate. That is an estimate from one batch of 14, not a measurement of the whole.
- 18 points remain before the 85% stop: about 70 entries this week.
- So M1 needs roughly one and a half more weekly allowances of 40 points, unless the cost per entry falls (lower effort, or a cheaper pass for tests that are plainly judgment).

## M2

### Baseline, 2026-11-18 14:56 UTC

Read by the M2 orchestrator (fresh Opus 5.5 session, high effort) before any M2 work, after Fabien said "Push and start M2".

| Limit | Used | Resets |
|---|---|---|
| 5-hour | 21% | 2026-11-18 19:20 UTC |
| Weekly, all models | 40% | 2026-11-21 16:00 UTC |

Q51 counts from this baseline: **check-in at 60% all-models, stop at 80%.** The usage card shows no per-model weekly line.

### Usage by step

| When (UTC) | After | All models | Notes |
|---|---|---|---|
| 2026-11-18 14:56 | Baseline | 40% | 5-hour window at 21%. |
| 2026-11-18 15:15 | Axe adapter merged (`83df023`; Sonnet medium, about 155k tokens; 67 rules, 67 records `exists: true`); engine and working set still running; ISO 639 sources vendored (Q54) | 47% | 5-hour window at 76%, resets 19:20 UTC: the two Opus builders may be cut off before then. |
| 2026-11-18 15:20 | Engine merged (`1e7bf67`; Opus high, about 273k tokens; 509 tests); axe checked through the engine path; phase 2 held for the 5-hour window | 49% | 5-hour window at 89%, resets 19:20 UTC. Launching four builders now would be cut off; held until the reset. |
| 2026-11-18 15:25 | Working set merged (Opus medium, about 315k tokens, 92 cases); 521 tests | 50% | Phase 2 still held for the 5-hour window. |
| 2026-11-18 19:25 | 5-hour window reset; phase 2 launched: checks A, B, C (Opus high), CLI and harness (Sonnet medium) | 51% | 5-hour window at 0%. Weekly rose 49% to 51% during the pause, from the working-set builder and other work. |
| 2026-11-18 19:35 | CLI and harness merged (Sonnet medium, about 210k tokens; 549 tests); `coverage` command checked; checks A, B, C running | 57% | 5-hour window at 47% ten minutes after its reset: three Opus high builders together use about 4 points of the 5-hour window a minute. |
| 2026-11-18 19:50 | Family B merged (Opus high, about 264k tokens) | ~60% | |
| 2026-11-18 20:00 | Family C merged (Opus high, about 319k tokens); 685 tests; **check-in reached** | 62% | 5-hour window at 87%, resets 2026-11-19 00:20 UTC. Family A still running. |

### Check-in at 20 points (2026-11-18 20:00 UTC)

22 points used (40% to 62%). Builders paused: no new launch until Fabien answers; family A, already running, finishes its task.

| Role | Model, effort | Tokens (builder's own count) | Share of the 22 points |
|---|---|---|---|
| Orchestrator | Opus 5.5, high | not measured; its context is about 355k tokens and every turn pays for it again | not separable; estimated 6 to 8 points |
| Core builders: engine, checks B, checks C | Opus 5.5, high | 273k, 264k, 319k | most of the rest, with family A still running |
| Core builder: working set | Opus 5.5, medium | 315k | |
| Module builders: axe adapter, CLI and harness | Sonnet 5.5, medium | 155k, 210k | small |
| Reviewer | Codex | Codex's own plan | not counted |

Three Opus high builders running together filled about 85% of a 5-hour window in 35 minutes.
| 2026-11-18 20:05 | Family A merged (Opus high, about 357k tokens); 828 tests; working-set numbers run by the orchestrator: matched 92 of 92 cases | 63% | 5-hour window at 94%, resets 2026-11-19 00:20 UTC. Paused at the check-in. |
| 2026-11-20 17:38 | Resumed on Fabien's word (Q55: stay under 90% weekly) | 80% | Weekly rose 63% to 80% during the two-day pause, from Fabien's other work, not M2. |
| 2026-11-20 17:45 | Both audits run (about 3 s and 4 s), run files validated, Aubay comparison written, Codex's review requested | 81% | About 1 point of orchestrator time. 5-hour window at 18%. |
| 2026-11-20 23:50 | Codex review read (hold, four findings); Q56 recorded; one corrections builder launched (Sonnet medium) | 85% | Weekly rose 81% to 85% since the runs, outside M2. 5-hour window at 24%. |
| 2026-11-21 00:10 | Q56 corrections merged (`3d80b49`; Sonnet medium, about 150k tokens; 840 tests); evaluate and both audits rerun; full-pass request sent | 87% | Under the 90% cap (Q55). The weekly window resets 2026-11-21 16:00 UTC. |
| 2026-11-21 15:00 | Q57 fixes merged (Opus high about 193k tokens; case writer Sonnet about 93k); 856 tests; working set 94 of 94; both audits rerun | 93% | Q58 lifted the 90% cap for these fixes. The weekly window resets 16:00 UTC today. |
| 2026-11-21 16:20 | Q59 fixes merged (Opus high about 204k tokens; case writer Sonnet about 90k); 899 tests; working set 95 of 95; both audits rerun | 1% (new week) | The weekly window reset at 16:00 UTC during this step; the old window closed at about 95%. 5-hour window at 52%. No budget set for the new week (Q58). |
| 2026-11-21 18:55 | Codex final pass read (hold, five items); Q60 recorded (budget: weekly under 8%); briefs written; runs.md counts fixed; code builder and case writer launched (both Sonnet medium, for the budget) | 3% | 5-hour window at 66%, resets 19:10 UTC. Stop line 8% weekly. |
| 2026-11-21 19:10 | Q60 merged (code Sonnet medium about 164k tokens; cases Sonnet medium about 103k); 914 tests; working set 97 of 97; both audits rerun, unchanged; Codex recheck requested | 5% | Under the 8% stop line (Q60). 5-hour window at 80%, resetting. |
| 2026-11-22 15:10 | Q61 recorded and merged (Sonnet medium, about 147k tokens); 922 tests; working set 97 of 97; both audits rerun, unchanged; Codex recheck requested | 9% | Cap 12% (Q61). Weekly was 7% at the start, after the M1 session's relays and other work (Codex does not use this plan). 5-hour window at 21%. |
| 2026-11-22 15:50 | Q62 recorded and merged (Sonnet medium, about 124k tokens); 928 tests; working set 97 of 97; both audits rerun (Aubay 2 more redactions, outcomes unchanged); Codex recheck requested | 10% | Cap 12% (Q61, Q62). 5-hour window at 31%. |
| 2026-11-22 17:50 | Q63 recorded and merged (Sonnet medium, about 126k tokens); 939 tests; working set 97 of 97; both audits rerun, as recorded; Codex recheck requested | 14% | Cap 15% (Q63) covers the gate report too: not enough left for it, so stopped here. 5-hour window at 60%. |
| 2026-11-25 17:20 | Gate report started (Q64) | 34% | Cap 38%. The rise from 14% on 2026-11-22 came while M2 was idle: not booked to M2. 5-hour window at 24%. |
| 2026-11-25 17:30 | Gate report written, no builder launched; tests, type check, coverage and working set rerun on `b69b717` (939 tests, matched 97 of 97) | 35% | About 1 point at this reading. 5-hour window at 33%. |
| 2026-11-25 17:37 | M2 accepted (Q65); report corrected, documentation only | 37% | 36% when the step was sent, after the M1 session reran the checks on `ee99ba0`. Cap 38%. |

### At the gate (2026-11-25)

| Role | Model, effort | Tokens (builders' own counts) | Share of plan used |
|---|---|---|---|
| Orchestrator | Opus 5.5, high | not measured | not separable |
| Core builders, first build: engine, checks A, B, C, working set | Opus 5.5, high (working set medium) | 273k, 357k, 264k, 319k, 315k | in the 23 points of the first build |
| Module builders, first build: axe adapter, CLI and harness | Sonnet 5.5, medium | 155k, 210k | in the same 23 points |
| Correction builders: Q57, Q59 | Opus 5.5, high | 193k, 204k | Q57 about 6 (includes idle time), Q59 3 |
| Correction builders: Q56, Q60, Q61, Q62, Q63 | Sonnet 5.5, medium | 150k, 164k, 147k, 124k, 126k | 2, 2, 2, 1, 2 |
| Case writers: Q57, Q59, Q60 | Sonnet 5.5, medium | 93k, 90k, 103k | in the same steps |
| Reviewer | Codex | Codex's own plan | not counted |

M2's total, an estimate: about 44 points before the gate report and about 1 for it. Not a maximum: some of those points include idle time or other work, and intervals left out include M1-session work for M2. M2 may have exceeded Q51's 40. Against Q51's 40 and the later limits: `docs/m2/gate-report.md`, section 5. API-equivalent cost: not recorded.

## M3

### Baseline, 2026-11-26 10:46 UTC

Read by the M1 orchestration session just before starting the M3 orchestrator, and again by the M3 orchestrator (fresh Opus 5.5 session) before any M3 work; both readings agree.

| Limit | Used | Resets |
|---|---|---|
| 5-hour | 18% | 2026-11-26 13:10 UTC |
| Weekly, all models | 42% | 2026-11-28 16:00 UTC |

Q67 counts from this baseline: **pause at 52% all-models**, and start nothing new above about 50%. Q66's 45 points (check-in at 22) are the milestone's estimate, not permission. The usage card shows no per-model weekly line.

### Usage by step

| When (UTC) | After | All models | Notes |
|---|---|---|---|
| 2026-11-26 10:46 | Baseline | 42% | 5-hour window at 18%. |
| 2026-11-26 10:56 | Privacy-sweep design merged (`56874a1`; Opus 5.5 medium, about 195k tokens); Codex review request written | 44% | 2 points of Q67's 10. No other work ran in between. 5-hour window at 32%, resets 13:10 UTC. |
| 2026-11-26 11:14 | Q68 recorded; design revised after Codex's hold (`a17b64f`; same builder resumed, Opus 5.5 medium, about 80k more tokens, about 240k in all); second Codex request written | 47% | 5 points of Q67's 10. The M1 session's relay of Codex's review ran in between. 5-hour window at 54%, resets 13:10 UTC. |
| 2026-11-26 11:27 | Q69 recorded; design revised a second time (`66a00f1`; same builder resumed, Opus 5.5 medium, about 90k more tokens, about 290k over three passes); third Codex request written | 50% | 8 of Q67's 10 points. **Under 2 points left: nothing new is started; M3 pauses.** 5-hour window at 74%, resets 13:10 UTC. |
| 2026-11-26 11:37 | Q71 (3 more points, stop 53%); design revised a fourth time by the orchestrator itself, with no builder (`2e05b15`); fourth Codex request written | 51% | 9 of the 13 points allowed (Q67 + Q71). Paused. 5-hour window at 84%, resets 13:10 UTC. |
| 2026-11-26 13:17 | Codex's fourth review: GO WITH CHANGES. Q72 recorded (Fabien, "Yes, that plan"). Folding the five conditions not started | 53% | Stop line reached (13 of 13 points, Q67 + Q71). Paused. 5-hour window at 4%. |
| 2026-11-28 14:10 UTC | Q73 (5 points, baseline 88%, stop 93%). Codex's five conditions folded into the design by the orchestrator (sections 2.1, 3.4a, 4.3, 4.10, 7, 8.1, 9) | 88% | Under 1 of the 5 Q73 points used. Paused; the build waits for Fabien's word (Q72 item 3). |
| 2026-11-28 14:30 UTC | Q74 (7 points, baseline 88%, stop 95%). Privacy harness baseline slice by test agent A (Sonnet, about 192k tokens, `91209fd`); baseline run recorded (`docs/m3/privacy-baseline.md`) | 89% | About 1 of the 7 Q74 points used. |
| 2026-11-28 14:40 UTC | Q75 (to 100%, stop before 16:00 UTC). Harness second slice by test agent A (about 243k tokens, `2e8b766`); core builder B started on the engine guard module | 91% | M3 total so far: 11 + 3 = 14 of the 45-point ceiling; the check-in is at 22 (99% weekly). |
| 2026-11-28 15:10 UTC | Harness third slice (second test agent, about 139k tokens, `a1713cb`); engine guard slices 1 to 3 by core builder B (about 160k, 218k and 235k tokens; `ce805f8`, `07f713f`, `040d195`); CDP assumption tests (`d2a8a2a`) | 94% | M3 total so far: 11 + 6 = 17 of the 45-point ceiling; the check-in is at 22 (99% weekly). |
| 2026-11-28 15:40 UTC | Fabien: "We still have 6 points of current weekly usage in stock and 38 mins before reset". Error classes, section 5, by a core builder (about 225k tokens; `2fd7ea2`, `52fb117`) | 94% | Stopped at 15:40 UTC, before the reset. M3 total: 11 + 6 = 17 of 45. |
| 2026-11-29 11:40 UTC | Q77 (Fabien: resume and finish step 3; check-in at the end of step 3). Weekly reset on 2026-11-28 | 3% | M3 total: 17 of 45, so the hard stop is 31% weekly; note to the M1 session past 17%. 5-hour window at 12%, resets 14:10 UTC. |
| 2026-11-29 11:53 UTC | Step A: guard wired into run-checks for sourced results, by core builder B (about 174k tokens; `c518656`), 1019 tests | 5% | Step 3 so far: about 2 points (M3 total 19 of 45). Step B started: builders C1 (axe adapter) and C2 (custom checks) in parallel. 5-hour window at 27%. |
| 2026-11-29 12:33 UTC | Step B part: axe adapter sourced by builder C1 (about 190k tokens; `d593af4`); families A, C and 8.2.1 sourced by builder C2 (about 362k tokens; `02179d7`); 1024 tests | 10% | Step 3 so far: about 7 points (M3 total 24 of 45). Left in step B: family B, legacy path removal; engine follow-ups (out-of-process frame identity, XHTML). 5-hour window at 66%, resets 14:10 UTC: one builder at a time. (Times in the two rows above corrected from CET to UTC.). |
| 2026-11-29 13:05 UTC | Step B done: family B sourced and the legacy unsourced path removed, by builder C3 (about 260k tokens; `f2fd153`, `6367765`); 1024 tests | 13% | Step 3 so far: about 10 points (M3 total 27 of 45). 5-hour window at 85%: no builder until it resets at 14:10 UTC. |
| 2026-11-30 22:20 UTC | Q79 (Fabien: finish step 3 within the 18 points). Other work used 7 points since the Q78 pause | 20% | M3 total 27 of 45; hard stop 38% weekly; note to the M1 session past 11 points (31%). 5-hour window at 13%, resets 00:50 UTC. |
| 2026-11-30 22:55 UTC | Under Q79: harness rows qx040 to qx049, probe check, static list 117 → 25 (test agent, about 224k tokens; `ec7be52`, `a5e9a30` loosened then `38972a7` exact again); engine: editable-resolved timeout split, guard cache (about 300 ms → 4 ms per piece on the 56k page), out-of-process frames, XHTML walk, template host context (core builder, about 230k tokens; `3613bc3`, `47979ef`, `2720246`); 1045 tests. Privacy run: 19 failures | 24% | Step 3 so far: 10 + 4 = about 14 points (M3 total 31 of 45). Core builder now fixing the privacy-run findings. 5-hour window at 46%. |
| 2026-12-01 00:10 UTC | End of step 3 under Q79: engine rounds 2 and 3 (about 335k and 348k tokens on one resumed builder), qx040 fix (Sonnet, about 102k; `7c22032`), strip-only CLI crash fix (Sonnet, about 85k; `7b32520`), harness oracle rounds (about 300k on the resumed test agent; `38972a7`, `dc631dc`, `f51a198`); privacy run 99 passed; working set 97 of 97 with masking measured; 1053 tests | 30% | Step 3 in all: about 20 points (Q77 10, Q79 10). M3 total 37 of 45. 5-hour window at 94%. |
| 2026-12-04 14:20 UTC | Q80 (Fabien: fix Codex's build-review HOLD and recheck) | 58% | M3 total 37 of 45; hard stop 66%; note past 6 points. |
| 2026-12-04 15:10 UTC | Q80 fixes: frame chain, ruleset message and declared errors (core builder, about 203k tokens; `e28ac90`, `4a7af19`, `05da52e`); oracle per check and item with frame rows qx220 to qx225 (test agent, Sonnet, about 151k; `d8d800d`); 1068 tests, privacy 107 of 107; Codex recheck request written | 65% | Q80 used about 7 of its 8 points. M3 total 44 of 45. Stopped. |
| 2026-12-04 17:45 UTC | Q81 (Fabien: "Broad rule, then review"): design 3.8 and rows qx220 to qx231, build estimate (7 to 9 points), reviewer-agnostic review request; docs only | 67% | About 1 point. M3 total about 45 of 45. Stopped; the build waits for Fabien's points. |
| 2026-12-04 17:55 UTC | Q82 (Fabien: "Yes, 10 points" for the Q81 build) | 67% | M3 total 45 + 10 allowed; hard stop 77% weekly. |
| 2026-12-04 21:05 UTC | Q81 build under Q82: engine rules 1 to 3 with review fixes (core builder, about 280k tokens; `a562fac`, `28adc72`, `a00164d`, `e0a4012`); rows qx224 to qx231 and qx064 diagnostics (test agent, Sonnet, about 180k; to `b40588a`); 1093 tests, privacy 114 of 114; working-set cost 0 | see M1 | Q82 used about 7 of 10 points (estimate). Stopped; reviewer is Fabien's choice. |
| 2026-12-05 12:10 UTC | Q83 (Fabien: "Yes, isolate the guard"): design 3.8 and 3.9, rows, review summary, build estimate (8 to 10 points); docs only | 80% | About 1 point. M3 has no points left; the build waits for Fabien. |
| 2026-12-05 12:20 UTC | Q84 (Fabien: "Yes, 12 points" for the Q83 build) | 81% | Points used = reading − 81 until the 16:00 UTC reset. 5-hour window 20%. |
| 2026-12-05 13:12 UTC | Q83 build under Q84: isolated world for every guard read, rule 2 widened, frame start tag, static test (core builder, about 323k tokens; `1b5de9a`, `71d095b`, `daa55e6`, `74b242a`); rows qx232 to qx236, relabels, tightened top html items and qx215x (test agent, Sonnet, about 176k; to `28ca598`); large-page timing limit 15 → 20 s (Sonnet, about 80k; `82f90cb`); 1118 tests, privacy 119 of 119; working-set cost 0 | 87% | Q84 used about 6 of 12 points (87 − 81). Stopped; the Claude review is a separate decision. |
| 2026-12-05 14:30 UTC | Q85 (small fixes from the Q83 Claude review, within the remaining weekly usage) | 89% | Stop at 15:50 UTC or at the weekly limit. |
| 2026-12-05 14:47 UTC | Q85 fixes: CSS-editable box (core builder, about 117k tokens; `64c6fa1`); rows qx237, qx238, qx215x and qx236 pins (test agent, Sonnet, about 128k; to `3a4355c`); design R3 and R5, open items R2 and R4; 1122 tests, privacy 121 of 121 | 92% | Q85 used about 3 points of the remaining weekly usage (89 → 92). Stopped; no resume after the 16:00 UTC reset without Fabien. |
| 2026-12-05 15:11 UTC | Q86: sanitise.ts CSS-editable gap (core builder, about 116k tokens; `7d7f9ab`): no path reaches the sanitiser unguarded (saved-run route test); inline-style box as defence in depth; 1127 tests, privacy 121 of 121 | 93% | Q86 used about 1 point (92 → 93). Stopped; no resume after the 16:00 UTC reset without Fabien. |
| 2026-12-05 16:08 UTC | Q87: plan and estimate for steps 4 to 12 (orchestrator only, docs) | 0% (new week) | Under 1 point of the 2-point cap. Stopped; waiting for Fabien. |
| 2026-12-07 19:06 UTC | Q88 (Fabien: steps 4 to 8, at most 25 weekly points, the rest of the 5-hour window) | 7% | Hard stop 32% weekly. 5-hour window 23%, resets 19:10 UTC. |
| 2026-12-07 19:35 UTC (first written as 20:35 "UTC", which was CET; corrected at M1's note) | Q88: steps 4 (core builder, about 246k tokens), 7 (Sonnet, about 121k), 8 part (Sonnet, about 131k) merged; 1177 tests, privacy 121 of 121 | 12% | About 5 of 25 points used. |
| 2026-12-07 19:55 UTC (first written as 20:55 "UTC", which was CET; corrected at M1's note) | Q88: step 5 merged (core builder, about 169k tokens; `c49ca14`, `d26f8aa`); 1190 tests, privacy 121 of 121 | see report | Review of steps 4 and 5 next. |
| 2026-12-07 20:14 UTC | Q88: review F1, F3, F4 fixed and F5 documented (core builder, about 200k tokens; `e933f91`, `b8c7ed5`, `f667a65`, `c5a2bbc`); step 8 complete (Sonnet; `aab063e`); 1201 tests, privacy 121 of 121 | 17% | About 10 of 25 points used; 5-hour window 56%. Step 6 next. |
| 2026-12-07 20:32 UTC | Q88: step 6 under Q70 (Sonnet builder, about 147k tokens; `1ef5410`, `bb54835` probe moved out of system temp and F3 exit codes pinned); 1211 tests, privacy 121 of 121 run alone | 19% | About 12 of 25 points used; 5-hour window 65%. Stopped at the step 9 check-in. |
| 2026-12-07 21:39 UTC | Q89: temp leftovers (Sonnet builder, about 150k tokens; `ca3567b`, 30 files, test code and vitest config only); 1211 tests, privacy 121 of 121, run one at a time; no rgaa-*, qxp-*, qxl-* or playwright-artifacts-* left in $TMPDIR | 20% | About 13 of 25 points used; 5-hour window 75%. Stopped; steps 10 to 12 wait for Fabien. |
| 2026-12-08 16:02 UTC | Q90/Q91: step 10 privacy rows (Sonnet test agent, about 352k tokens, stopped at the window limit; `4585174`, plus `d676974` committing its leftovers); 17 new rows, 6 of them failing on `ece191a`; 1211 tests, privacy 144 of 144, run one at a time | 35% | Q91 budget: 5-hour window 14% of 50%. Step 11 next. |
| 2026-12-08 16:30 UTC | Q90/Q91: step 11 regression (Sonnet agent, about 170k tokens; `6c843f8` session test timeout, `82d46d6` docs). Working set unchanged from Q83 on every measure; live run of the target established, mobile menu state not makeable; 1211 tests (after two runs failed on the large-page timing test under machine load), privacy 144 of 144 | 37% | Q91 budget: 5-hour window 30% of 50%. Step 12 next. |
| 2026-12-08 16:46 UTC | Q90/Q91 step 12: Codex gate review at 8559eed HOLD (bare press skipped the password guard), incomplete; fixed (core builder, about 158k tokens; `d221bcb`, 13 tests, 10 failing before); 1224 tests, privacy 144 of 144; pushed `6e785c2` | 39% | Q91 budget: 5-hour window 48% of 50%. Stopped before Codex's recheck and the gate report. |
| 2026-12-09 00:00 UTC | Q92 (Fabien: at most 9 weekly points; hard stop 50%) | 41% | 5-hour window 0%. |
| 2026-12-09 00:15 UTC | Q92: pushed `4b4b4e8` after the three checks (1224 of 1224, privacy 144 of 144). Codex recheck in three read-only parts: HOLD as unfinished (bare-press fix confirmed), error paths GO, step 10 rows GO WITH CHANGES (five rows not exact). Stopped per M1's rule; nothing fixed, no gate report | 42% | About 1 of Q92's 9 points used. 5-hour window 11%. |
| 2026-12-09 00:55 UTC | Q93 (Fabien: "Tighten them"): five privacy rows made exact by a test agent (Sonnet, about 197k tokens; `d4bd18b`, test code only), mutation and old-code proofs; 1224 tests, privacy 144 of 144, run one at a time; pushed `7462524`. Gate report written (`docs/m3/gate-report.md`) | 46% | Q92 and Q93 together about 5 of the 9 points. M3 in all about 100 points against Q66's 45. 5-hour window 42%. Stopped at the gate report; M4 not started. |

## M4

### Usage by step

| When (UTC) | After | All models | Notes |
|---|---|---|---|
| 2026-12-12 12:23 | Q94 (Fabien: "You can use the full hourly quota"): the M4 outputs privacy design and one Codex review | 68% | 5-hour window 3%, resets 14:30 UTC. Stop at the window's end or 15:50 UTC. |
| 2026-12-12 12:27 | Design written by the orchestrator, no builder (`b690c2c`, `docs/m4/privacy-design.md`); Codex review: HOLD (4 high, 5 medium) | 69% | About 1 point of weekly, 7 points of the 5-hour window. Stopped per Q94; the design is not revised. |
| 2026-12-12 12:46 | Q95 (Fabien: "Yes, revise now"; D1a to D5a decided) | 70% | 5-hour window 13%. Stop at 15:50 UTC or the window's end. |
| 2026-12-12 13:20 | Revision 2 written by the orchestrator, no builder (`afda7f6`); Codex re-review: second HOLD (cleanup could delete unrelated files; ruleset and manifest text reaching CSV and report; H2 counting across ancestors). Hard stop under Q95 and Q66 item 8 | 70% | M4 so far: about 2 weekly points (68 to 70%). 5-hour window 16%. Stopped; nothing fixed. |
| 2026-12-12 13:04 | Q96 (Fabien: "Yes, revise again"; defaults (a) to (c) decided) | 70% | 5-hour window 18%. |
| 2026-12-12 13:50 | Revision 3 by the orchestrator, no builder (`5d46aa5`); Codex: third HOLD (3 high, 3 medium). Stopped under Q96 | see report | Nothing fixed; no further round without Fabien. |
| 2026-12-12 13:21 | Q97 (Fabien: "Yes, structure first") | 71% | 5-hour window 24%. |
| 2026-12-12 13:25 | Report structure draft and privacy design revision 4 by the orchestrator, no builder (`191be7f`); Codex: HOLD (3 high: CSV statements must list tests and targets, slot identity must carry the full chain path, the criterion catalogue isn't in `run.json`; 4 medium). Stopped under Q97 | see report | Nothing fixed; no further round without Fabien. |
| 2026-12-12 13:58 | Q98 (Fabien: "Yes, bundled catalogue"); fresh M4 orchestrator session | 71% | 5-hour window about 30%. |
| 2026-12-12 14:05 | Report structure revision 2 and privacy design revision 5 by the M4 orchestrator, no builder (`0f4cd35`); Codex: HOLD (2 high: process links to steps absent from the sample, cross-record consistency not covered by G7; 2 medium: concurrent-winner wording in 3.4 and R10, R21 versus G8 and G9; 1 low: catalogue loader scope). Codex called its changes doc-only. Stopped under Q98 | 73% | M4 this round: about 2 weekly points (71 to 73%). 5-hour window 43%. Nothing fixed; no further round without Fabien. |
| 2026-12-12 14:18 | Q99 (Fabien: "Yes, accept all"; G1 to G9 as recommended, G7 widened; relay wording on process steps corrected by M1) | 73% | |
| 2026-12-12 14:21 | Report structure revision 3 and privacy design revision 6 by the M4 orchestrator, no builder (`1a6a9a7`); Codex: HOLD (2 high: chain records must match in both directions, target states and process membership must match their page; 3 medium: unlinked S7 step slots undefined, R10 cleanup cases, level-2 `not_tested` with level-3 `failed` block rule). Codex called all changes doc-only and P1's reading sound. Stopped under Q99 | 78% | M4 this round: about 5 weekly points (73 to 78%). 5-hour window 80% (reset 14:30 UTC). Nothing fixed; no further round without Fabien. |
| 2026-12-12 14:33 | Q100 (Fabien: "Yes, one more") | 81% | New 5-hour window from 14:30 UTC (4%). |
| 2026-12-12 14:37 | Report structure revision 4 and privacy design revision 7 by the M4 orchestrator, no builder (`24a2390`); Codex: **GO WITH CHANGES**, all doc-only (one reduced entry, finding placement versus the inclusion rule, containment for every slot, refusal precedence, R16 synthetic case). Changes made as revisions 4.1 and 7.1; stopped under Q100. The build waits for Fabien | 82% | M4 this round: about 1 weekly point (81 to 82%). 5-hour window 14%. M4 total today across the M3 and M4 sessions: 68 to 82%. |
| 2026-12-12 14:55 | Q101 (Fabien: "Yes, estimate first", then "Why wait?"): whole-build estimate, planning only, cap 3 weekly points | 82% | |
| 2026-12-12 14:59 | `docs/m4/build-estimate.md` and Q101 written by the estimate session, no builder, no Codex. Weekly read 89%: **7 points used against a cap of 3, an overrun of 4** (82% to 89%; the reading includes any other use of the plan in that time, so not all of it need be this session's). Stopped before the three checks; committed locally (`7cc5b28`) | 89% | Build estimate 48 to 78 points; slice 1 (`grid.csv`) 21 to 35. 5-hour window 63%. |
| 2026-12-12 14:59 | M1: the 3-point cap was its own, not Fabien's; run the three checks and push, docs only, before 15:50 UTC | 89% | |
| 2026-12-12 15:09 | Q101 checks on docs-only commits, one at a time: typecheck clean; `pnpm test` failed twice under heavy machine load (load average about 17, from other apps): first 4 tests in 2 files (names not captured), then only the 56k-element timing test (31.9 s against its 20 s limit, unchanged); the third run passed 1224 of 1224; privacy 144 of 144; no new temp entries. Pushed | 89% | |
| 2026-12-18 14:49 | Q102 (Fabien: "You can use the full hourly quota and 20% of weekly quota"): slice 1 build, hard cap 20 weekly points (stop at 94%) or the 5-hour window (resets 19:40 UTC) | 74% | 5-hour window 5%. M4 build orchestrator; builders in their own worktrees. |
| 2026-12-18 14:53 | P1 (reporter core, catalogue reader) and P3 (fixed text en/fr, G5) built side by side, reviewed, merged | 76% | 5-hour window 20%. About 2 points for both (estimate 5 to 8). |
| 2026-12-18 15:00 | P2 (C1 to C8) built, reviewed, merged | 77% | About 1 point (estimate 3 to 5). |
| 2026-12-18 15:04 | P4 (`grid.csv` content) built, reviewed, merged | 79% | About 2 points (estimate 2 to 3). 5-hour window 42%. |
| 2026-12-18 15:20 | P6 and P7 CSV parts (writing, `report --format csv`) built, reviewed, merged; three checks one at a time (`pnpm test` failed twice on the 56k-element timing test only, load average 11 to 27 from other apps, then passed 1766/1766; privacy 144/144; no new temp entries); pushed `fceb75b` | 81% | About 2 points (estimate 2 to 3) plus checks. Slice 1 build so far: 7 points. 5-hour window 54%. |
| 2026-12-18 16:03 | P8 CSV parts (harness C1 to C8 checker, rows qx248 to qx258, 141 cases, 26-mutation proof) built, reviewed, merged; three checks one at a time (typecheck clean, test 1766/1766, privacy 285/285, no new temp entries); pushed with `docs/m4-status.md`. **Stopped:** slice 1's build pieces are in; Codex review 1 waits for Fabien | 83% | About 2 points (estimate 4 to 6) plus checks. Slice 1 build under Q102: 74% to 83%, about 9 of the 20-point cap. 5-hour window 73%. |
| 2026-12-18 16:51 | Q103 (Fabien: "Yes, review now"): Codex review 1 of slice 1 at `30b456f`, read-only: **HOLD** (1 high, 8 medium, 2 low, 36 agreements, 4 disagreements, 1 decision for Fabien). Recorded verbatim; nothing fixed under Q103. Stopped at check-in K1 | 85% | Q103 round about 1 point (84% to 85%). Q102 cap: 74% to 85%, 11 of 20 used. 5-hour window 86%. |


### Q104 · 2026-12-19 · Codex correction pass to K1

Claude's final bridge update estimated about 12 of the 20 weekly points through Q103. That estimate includes the final verification after the 85% reading. No Claude builder or reviewer was requested for Q104.

| Codex role | Allocation and result |
|---|---|
| Orchestration | One Astra 6.3 Extra High session. Reviewed the three diffs, integrated the work, exercised 14 mutations and ran the full checks in sequence. |
| Implementation | Three parallel Astra 6.3 High builders, one each for output and CLI, input and CSV, and the independent privacy harness. |
| Independent review | One fresh Astra 6.3 Extra High reviewer. GO on all eleven findings at `975bb60`. |

Worktree setup began around 10:07 UTC. Full verification finished around 10:23 UTC. The interval includes overlapping builders and the review. No comparable Codex quota or per-role token totals were available. The remaining M4 estimate of 27–43 Claude points has not been recalibrated from Codex work. The next slice and its budget await Fabien.

### Q105 · 2026-12-19 · Codex build through K2

Fabien authorised publishing K1, completing the next slice with the same orchestration and stopping after independent review at K2. K1 was pushed at `6194de8`. The bridge carried coordination messages only. This pass requested no Claude work, wake-ups or consultations.

| Role | Work |
|---|---|
| Astra 6.3 Extra High orchestrator | Reviewed the diffs, integrated the work, checked the CLI and full synthetic reports, measured the working set, ran the serial suites, recorded evidence and coordinated the corrections. |
| Six Astra 6.3 High builders | HTML rendering, the decoded HTML oracle, paired report fixtures, CLI and publication, accessibility checks and the Unicode producer correction. The CLI, fixture and accessibility builders also handled follow-ups. |
| Fresh Astra 6.3 Extra High reviewer | HOLD at `8e3052a`. Independent GO at `a04fef1` after the five corrections and a further review of the wrapping change. |

Work began around 10:29 UTC and final local verification finished around 11:10 UTC, including concurrent work, rechecks and the serial browser runs. The final default and privacy suites took 214.14 s and 314.53 s respectively. The 97-case check took 131.118 s. These durations are included in wall time. Per-agent token totals and comparable quota readings were unavailable.

The [original estimate](m4/build-estimate.md#6-order-and-check-ins) assigned the work between K2 and K3 about 8–13 Claude points by the difference in the two ranges. It excludes the manual accessibility review. This run gives no conversion between Codex usage and Claude points and no current quota reading for K3. K2 is the agreed stop.

### Q106 · 2026-12-19 · Codex review and gate preparation through K3

The check-in began at 11:15 UTC. The corrected build reached GitHub at `5c4fe77` at 11:50 UTC. The hosted job ran for 62 s and finished at 11:51 UTC. These times precede the final documentation checks. Times include overlapping work. They are wall time, so individual task durations cannot be added to them. The bridge carried coordination and handoff messages. K3 verification used no Claude agents or wake-ups. Claude’s separate design prototype is outside this accounting. No per-role token totals, API-equivalent prices or comparable changes in weekly Claude usage were available for the Codex work. The previous estimate in Claude points was not a measurement of this pass.

| Role | Scope |
|---|---|
| Astra 6.3 Extra High orchestrator | Isolated checkouts, review of each diff, integration, serial verification, examples, deliberate changes, hosted execution, gate documentation and bridge updates. |
| Independent Astra 6.3 Extra High reviewer | Read-only review 3 at `be83b9e`, then verification of the corrected build at `5c4fe77`. |
| Two Astra 6.3 High reviewers | Separate standards and specification reviews before the fixes. |
| Five Astra 6.3 High builders | Privacy controls, publication and native paths, input validation, CI configuration and the self-audit fixture. |

The default suite took 213.08 s. The first privacy run took 345.67 s and flagged unrelated extension images in system temp. The two affected controls passed in 5.09 s on the focused run. The complete unchanged rerun took 326.40 s. The 97-case check took 136.967 s, the larger bilingual example about 110 s and the 46 mutation runs about 79 s. The later presentation work and human review have no charge attributed to this pass. See the [K3 gate report](m4/k3-gate-report.md).

### Q107 · 2026-12-19 · Codex implementation through human handoff

The pass began at 13:17 UTC. The hosted check on `8846080` finished at 14:31 UTC. Those bounds include the implementation, overlapping builder work, independent reviews, corrections and serial verification. Final documentation and packaging checks followed. There is no reliable per-agent token total or equivalent Claude usage figure. No Claude wake was requested. Human review remains separate.

The coordinator implemented the report and integrated work from three isolated builders covering the browser journeys, independent expectations and privacy controls. Three other reviewers independently examined engineering, reading and test assurance. All three rechecked the corrections. See the [review record](m4/q107-review/README.md).

The final local standard suite took 315.44 s with two workers and 117.08 s at the default concurrency. The privacy suite took 342.62 s and the working set 136.468 s. The six additional self-audits took 214.85 s in total across both languages. These durations exclude the earlier iterations, separate browser checks and the 69 deliberate changes. See the [gate report](m4/gate-report.md).
