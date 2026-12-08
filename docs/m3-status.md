# M3 status

**2026-11-26, from the M3 orchestrator.** M3 started on Fabien's word (Q67) with 10 points of the weekly all-models limit from a 42% baseline. It pauses at 52%, or earlier if less than about 2 points remain.

## Done

- Q67 recorded; kickoff budget lines amended; baseline in `docs/cost-log.md` (`e37f420`).
- Kickoff step 2: `docs/m3/privacy-design.md` (`56874a1`), written by a core builder from `docs/m3/brief-privacy-design.md` and reviewed by the orchestrator.
- Review request for Codex: `docs/m3/request-codex-privacy-design.md`. Codex put a HOLD on the design before build (six findings).
- Q68 recorded (Fabien, "Yes, revise it"): form-field values defined; the design was revised along all six findings (`a17b64f`).
- Second review request: `docs/m3/request-codex-privacy-design-2.md`. Codex put a second HOLD on the design before build (three points, plus answers to four open points).
- Q69 recorded (Fabien, "Yes, revise again"); the design was revised a second time (`66a00f1`): providers give sources and typed derivations, and the engine reads every page-derived piece itself.
- Third review request: `docs/m3/request-codex-privacy-design-3.md`. Codex put a third HOLD on the design (short values, composites, Q70 not reflected).
- Q70 (Fabien, "Drop for v1"): no screenshots in v1, recorded by the M1 session.
- Q71 (Fabien, "Yes, 3 more"): stop line 53%. Design revised a fourth time by the orchestrator (`2e05b15`).
- Fourth review request: `docs/m3/request-codex-privacy-design-4.md`. Codex's fourth review is **GO WITH CHANGES**, with five conditions (`rgaa-m3-privacy-design-review-4-2026-11-26.md`).
- Q72 (Fabien, "Yes, that plan"):
  1. Fold the five conditions into the design and the build handoff.
  2. Build after the reset under Q66's 45-point ceiling, counted from 42%.
  3. Ask Fabien before resuming.
- Q73 (Fabien, "5 points allowed"): baseline 88%, stop line 93%. Codex's five conditions are folded into the design, with the build handoff in section 8.1 and new rows qx213 to qx219.
- Q74 (Fabien, "We can use 7 points right now before the reset"): the build started. Baseline 88%, stop line 95%.
- Build plan parts 1 and 2, baseline slice: the privacy harness in `tests/privacy/`, by test agent A (`91209fd`).
- Part 3: the baseline is recorded in `docs/m3/privacy-baseline.md`, with 17 leaks seen, 4 not reached, all controls ok, and no capture.
- Q75 (Fabien: up to 100% weekly, stop before 16:00 UTC).
- Harness second and third slices: 36 more rows; per-piece control expectations; fingerprint pairs for composites; the static check (4.6), 117 known hits.
- Part 4, engine guard, slices 1 to 3, in `src/engine/editable-context.ts` (**not wired into `run-checks.ts`**):
  - the in-page context and field rule, and the composite walk;
  - closed-root slots through CDP;
  - the in-memory probe seam with its hooks;
  - the `locator`, `accname`, `accvalue` and `frameUrl` derivations;
  - note templates and `locatorList`;
  - the axe identity condition with the CDP DOM event log;
  - `FrameKey` stability;
  - the CDP assumption tests (`d2a8a2a`).

- Error classes, design section 5 (`2fd7ea2`, `52fb117`). The baseline leaks at qx060 and qx064 are closed, and qx062 is out of `error.message`. qx062 still leaks through a check's note until the wiring lands.

  Details and the differences from the design are in `docs/m3/privacy-baseline.md`.

- **Step 3 finished under Q77 and Q79** (main `4c0f80b`, 2026-12-01):
  - the guard is wired into `run-checks.ts` (`c518656`);
  - every provider returns sources, and the unsourced path is removed (`d593af4`, `02179d7`, `f2fd153`, `6367765`);
  - guard cache: about 4 ms per piece instead of about 300 ms; out-of-process frames, XHTML walking and template host context;
  - the CLI strip-only load crash is fixed (`7b32520`);
  - privacy run: 99 passed, 1 todo; working set: 97 of 97, with the masking cost in `docs/m3/privacy-baseline.md`.
- **Codex's build review: HOLD** (`rgaa-m3-privacy-build-review-2026-12-01.md`, on `4c0f80b`). Its findings:
  1. a frame slotted into an editable element in a closed root leaks (confirmed in a saved run);
  2. the oracle doesn't prove reach or exact counts for multi-check rows;
  3. the Q70 warning and test matrix are incomplete;
  4. two error paths: the unsupported-ruleset message, and self-declared errors.

  The 99-passing figure is therefore bounded, not proof of full coverage.

## In progress

- **Q80** (Fabien, "Yes, fix and recheck"), within the 8 points left under Q66's ceiling:
  - findings 1 and 4 by core builder B;
  - finding 2 by test agent A, with new frame-chain rows qx220 to qx225;
  - finding 3 (Q70 warning, explicit settings) deferred to step 7. **Q70 is not complete.**
  - Then a focused Codex recheck. Steps 4 to 12 and the ceiling decision wait for Fabien.

## Still open after step 3

- the masks aren't classified by rule (gate item 15 measured only as a total);
- gate item 13 can't be checked on Aubay (cause fixed, tested synthetically);
- a template-content locator is withheld (needs a design entry);
- family C's F2 parts differ from design 3.6;
- each provider does one whole-page read for its event log.

**Budget:** M3 has used about 37 of Q66's 45 points.

## Open items from the Q83 Claude review (Q85, not built)

- **R2.** The static isolated-world test is a tripwire, not a proof: it matches call shapes in one file. Hardening it (an AST walk, guard helpers in other modules) is open.
- **R4.** `accguard` judges only the node's subtree, so an accessible name built through `aria-labelledby` from a protected node elsewhere is not caught. No current check writes accessible names; fix before any check does.

## Steps 4, 7 and 8 (part) under Q88 (2026-12-07)

- **Step 4 built:**
  - Targets per declared state, each from a fresh context replaying its own steps.
  - Step kinds per the spec: navigate, click, fill, press, setViewport. `fill` refuses password fields.
  - Page and state `expect`; `expect_already_met`; `target_not_established` with fixed reasons through `stepFailure`.
  - `step` and `expect` timeouts of 10 s.
  - `fill` values are stored in the sample copy (spec 8.7, design qx055). The engine itself writes them nowhere else: a marker test with fields reflecting into their own attributes, textarea, contenteditable, shadow input and designMode finds them in no other channel. A page that echoes a typed value elsewhere (into the URL path, the title, another element's `aria-label`, an iframe `src`, or plain text copied out of a box) can still get it into other output; those are design 2.1 and 7 limits (Claude review of steps 4 and 5, F2, `docs/m3/review-steps-4-5-claude.md`). Masking known `fill` values in every output is Fabien's decision.
  - No schema field added. The not-established reason goes to the console only, pending the item-7 run-file additions.
- **Step 4 open questions, for the review:**
  - step error messages carry no locator, which is stricter than design 5;
  - `expect.url` must match exactly;
  - press keys stay as written in the sample copy;
  - the password check and the fill are two calls, so the field's type could change in between.
- **Step 7 built:** `src/sample-check/`, wired into `check-sample`.
  - Five rules of 7.5 are checked; four are listed as not checkable.
  - It prints Q70's warning.
  - Follow-up for step 6: `runAudit`'s sample warnings don't carry Q70's warning yet (design 4.10).
- **Step 8, derivation, approval and reduction:** all 8 cases were already held by M1's contract tests, with pointers. 5 seam tests run the derivation cases through the engine (`tests/engine/cases/derivation.test.ts`). The target and session cases come after step 5.
- **Step 5 built:** `src/engine/session.ts` reads the storage-state file once, checks its shape, and loads it in memory, only into the contexts of `authenticated` pages. It is never written back, and `TargetExecution.sessionLoaded` is set.
  - Missing, unreadable or invalid files give exit 2 with fixed messages and no content; planted markers are found in no channel.
  - An expired session leaves the target not established.
  - A file Playwright refuses also leaves the target not established.
  - No schema change.
  - Unknown storage-state keys, such as IndexedDB, are dropped, so logins that depend on them fail closed (target not established; review F5).
  - Open questions: a relative session path resolves against the sample file's folder, and a declared session is validated even when no page is authenticated.
- **Review of steps 4 and 5 (Claude, GO WITH CHANGES, `docs/m3/review-steps-4-5-claude.md`):**
  - F1 fixed: `src/engine/step-guard.ts`; five cases typed into a password field before the fix, none after.
  - F3 and F4 fixed, F5 documented.
  - F2 is a stated limit (design 7); masking `fill` values everywhere is Fabien's decision.
  - Open: a refused session still reports the requested viewport as `applied`, because the schema requires a size; changing that is outside item 7.
- **Step 8 complete:** all 15 cases of 10.2 are held by tests: 8 in M1's contract tests, 6 in the step 4 and 5 tests, and 1 new (`tests/engine/cases/session.test.ts`). The derivation cases also run through the engine (`tests/engine/cases/derivation.test.ts`). No engine gap was found.

## Step 6: capture policy (Q70)

- **Built:**
  - `capture.screenshots` and `capture.mask` stay in the sample schema and still validate the same way. Their doc comments now say they have no effect in v1.
  - `runAudit` adds a `capture_setting_ignored` sample warning (field `page`) for each page that writes either setting, true or false included. The raw JSON decides, so an absent setting gives none. `SampleWarningSchema` gains that one variant; `readSample` now also returns the raw JSON.
  - No capture call existed in `src/`, so none was wrapped or removed. A static test (`tests/engine/no-capture.static.test.ts`) fails if a screenshot, screencast, video, trace or HAR API appears there.
  - Engine tests (`tests/engine/no-capture.test.ts`) find no image file in the run folder or new temp entries for an established target, a target not established, and a synthetic saved session, all with `capture.screenshots: true`.
  - Design 4.10 has a short paragraph on what is built. The no-image claim covers tool-controlled locations only.
- **Open question:** the schema could drop the two fields or reject them in a later version; not done, since Q70 keeps them.

Fabien still has to confirm that Q70 replaces the kickoff's step 6 screenshot work.
- **Step 6 open items (orchestrator):**
  - Design 4.10's wrapped `page.screenshot`/`Page.captureScreenshot` calls in the test context and its "process killed mid-run" case are not built. A static scan of `src/` holds the no-capture rule instead.
  - ~~Other test files leave many `rgaa-*` folders in system temp.~~ Fixed under Q89: M1 removed 8,820 earlier leftovers (none held an image), and every test now removes its temp folders. `tests/support/temp-guard.ts`, a globalSetup in both vitest configs, fails any run that leaves a new `rgaa-*` or `qx*` entry. The suites must run one at a time. The privacy harness keeps `qxp-*` only for a failing row, and names it.
  - `src/engine/run.ts` imports `captureWarnings` from `src/sample-check/`, so the engine now depends on the sample check module.
- **Stopped at the step 9 check-in (Q88).** Steps 4 to 8 are done. Step 9 waits for Fabien.
- **Step 10 (Q90, Q91):** 17 privacy rows for the channels steps 4 to 6 added: qx070, qx072 to qx074, qx080, qx083, qx086, qx087 and qx239 to qx247. Each inventory row in design 1 now has a test or a written reason ("Tested by" column).
  - **Checked by the orchestrator against `ece191a`** (steps 4 and 5 built, before the review fixes). 6 rows fail there and pass on HEAD: qx240 and qx241 (F1), qx242 (F3), qx073 (F4), and qx243 and qx244 (the step 6 warning).
  - **The other 11 pass on `ece191a`:** qx070, qx072, qx074, qx080, qx083, qx086, qx087, qx239, qx245, qx246 and qx247. Their guard shipped with the channel itself in step 4 or 5, or predates it (qx246, the model refusal; qx247, `html` `lang`). Before steps 4 and 5 the channels didn't exist, so there is no older failing state.
- **Step 11 (Q90, Q91):** regression measured on HEAD, counts only (`docs/m3/privacy-baseline.md`, "Step 11 regression").
  - The working set matches Q83 on every measure: 97 of 97 cases, 8868 items, 278 redactions, 164 masked snippet or locator fields, 55 fixed-note items, 1 withheld fingerprint, 0 context-withheld items, 0 check errors, about 93 s.
  - Gate item 15: 8 redactions come from the sanitiser, 0 from the token rule, 270 from the guard; the guard's reasons are not countable without a counter in `src/`.
  - Live run of `https://premiumshot.app/`, logged out: target established, 0 check errors. The mobile menu state could not be made (no menu button, no element differing by viewport), so a mobile-width run of the target stands in for it (exit 0).
  - Small fix: the unauthenticated-page test in `tests/engine/cases/session.test.ts` now has a 20 s timeout (4 s alone, over 5 s under load).
  - **Timing under load (orchestrator):** the 56k-element test (`10-1` `elements.test.ts`, "a large page") failed twice in full-suite runs, at 32.8 s against its 20 s limit, while Spotlight indexing held the load average at 11 to 15. Alone it passed. Once the load average was under 4, the full suite passed 1211 of 1211. The limit is unchanged.
  - **The live run's folder** is kept in the git-ignored `runs/step11` of the main checkout.
- **Step 11 went beyond Q90's live-run scope.** Q90 allowed one live run with one extra state. Step 11 loaded `https://premiumshot.app/` four times:
  1. run 1, the target plus the mobile state;
  2. run 2, the target alone at mobile width (390×844);
  3. and 4. two probe scripts written by the step 11 agent to look for a menu button and for elements that differ by viewport.
  All four were logged out, with no session file, read-only, and printed counts only. The site's content stays in the git-ignored run folder. M1 is telling Fabien.
- **Step 12, Codex's recheck and the rest of the gate review (Q92, 2026-12-09).** Codex answered read-only in three parts, saved verbatim in `docs/m3/codex-gate-recheck-2026-12-09.md` (request: `docs/m3/request-codex-gate-recheck.md`).
  1. **Recheck of the bare press, and the whole review asked at once:** HOLD, because the review was unfinished; no new defect. The fix in `d221bcb` is confirmed in source, and there is no other route from a step to the keyboard or to `fill`. M1 agreed this is not Q66 item 8's stop, and the rest was asked in two narrower parts.
  2. **Error paths (R5, R7, C7):** GO. No path carries page text, a locator, a fill value, a cookie value or session file contents into `run.json`, the console or a temporary file. Two notes, not defects: the session path written in the sample is echoed on purpose, and a caller using the engine as a library (not through the CLI) could read a raw exception itself.
  3. **Step 10 privacy rows:** GO WITH CHANGES. Five rows aren't exact:
     - qx080 and qx086 accept any redaction (`someRedaction`);
     - qx247 states no check layout;
     - qx240 and qx241 accept any error containing `password`;
     - qx087 checks only the prefix of its fixed reason.
     It also notes that `saved.count` and `fingerprintCount` on qx243 and qx244 aren't checked on their own. It confirms that `sameObservations` compares variants run fresh in the same test, not a saved earlier output.
  - **Stopped here, nothing fixed.** M1 set the rule for Q92: a named defect, even a small one, goes to Fabien through M1 and isn't fixed under Q92. The gate report is not written. The checks on `4b4b4e8` passed one at a time (typecheck; test 1224 of 1224; privacy 144 of 144; no new temp entries) before it was pushed.
- **Q93 (2026-12-09):** the five rows are tightened (`d4bd18b`, test code only) and pushed at `7462524` after the three checks. The per-row saved-count check is limited to qx243 and qx244, because the declared `saved.count` on 40 older rows doesn't fit one meaning; that's open. Codex hasn't reviewed the tightening.
- **Gate report:** `docs/m3/gate-report.md`. M3 stops here, and M4 starts only on Fabien's word.
