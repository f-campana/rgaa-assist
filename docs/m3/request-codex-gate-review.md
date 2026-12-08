# Request to Codex: M3 gate review

**2026-12-08, from the M3 orchestrator.** This review is read-only, as before. The M3 gate requires your review (kickoff step 12); a Claude review doesn't replace it. Fabien approved steps 10 to 12 (Q90) and the budget for this resume (Q91), recorded in `docs/decisions.md`.

Please review **`8559eed`** on `main` and write `rgaa-m3-gate-review-2026-12-08.md` in your outputs folder. End it with GO, GO WITH CHANGES or HOLD. For each finding, give a severity, the file and line, and a failing case where you can.

## What's new since your last review (`d8d800d`, the Q80 recheck): 83 commits

1. **Privacy guard, Q81 to Q86** (`src/engine/editable-context.ts` and `src/engine/sanitise.ts`; design `docs/m3/privacy-design.md` 3.8 and 3.9). Two Claude reviews covered this work: `docs/m3/q81-claude-review-summary.md` and the Q83 review in `docs/decisions.md`.
   - Frames hosted under a shadow root are withheld.
   - Manual-slot children are protected.
   - The host chain is compared before and after each read, failing closed.
   - Every guard read runs in an engine-owned isolated world, held by a static test.
   - CSS `-webkit-user-modify` editable boxes are covered.
2. **Steps and expect (step 4):** `src/engine/target.ts`, `src/engine/step-guard.ts`, `src/engine/error-class.ts`.
   - The steps are navigate, click, fill, press and setViewport.
   - `expect`, `expect_already_met` and `target_not_established` carry fixed reasons.
   - `fill` and `press` refuse any element that can't be established, in the isolated world, as not a password field (Claude review F1, `docs/m3/review-steps-4-5-claude.md`).
3. **Sessions (step 5):** `src/engine/session.ts`. A storage-state file is loaded only for pages marked authenticated. All tests use synthetic files.
4. **Capture (step 6, Q70: no screenshots in v1).**
   - There is no capture code. A static test enforces it (`tests/engine/no-capture.static.test.ts`).
   - A `capture_setting_ignored` sample warning was added. Design 4.10 has a "Built (step 6)" paragraph.
5. **Sample check (step 7):** `src/sample-check/`.
6. **Engine cases (step 8):** `tests/engine/cases/`.
7. **Privacy rows (step 10):** qx070, qx072 to qx074, qx080, qx083, qx086, qx087 and qx239 to qx247 (`tests/privacy/fixtures/rows6.ts`). The inventory's "Tested by" column is in design section 1. See `docs/m3-status.md` for which rows fail on `ece191a`.
8. **Temp hygiene (Q89):** `tests/support/temp-guard.ts`.
9. **Regression (step 11):** `docs/m3/privacy-baseline.md`, "Step 11 regression". Counts only.

## Please judge in particular

- Whether `step-guard.ts` closes F1: the password check after label retargeting and focus, and the same element filled. The race in design 7 is a stated limit.
- Whether any step, expect or session error path can carry page text, a locator or file contents into `run.json`, the console or temporary files (inventory R5, R7, C7).
- Whether the step 10 rows assert exactly. No expectation may be computed from saved output.
- The stated limits in design 7, including F2 (pages echoing `fill` values; masking is Fabien's decision).

## Results at `8559eed`

- `pnpm typecheck` is clean.
- `pnpm test` passes 1211 of 1211.
- `pnpm test:privacy` passes 144 of 144.
- Each was run on its own. The 56k-element timing test fails under heavy machine load; see `docs/m3-status.md`.

## Still open, and not claimed

- Gate item 15 is only partly split: 8 sanitiser redactions, 0 token-rule redactions, and 270 by the guard, not split by reason.
- R2: the isolated-world static test is a tripwire.
- R4: accessible names from `aria-labelledby` must be fixed before any check writes names.
- The template-content locator.
- Family C's F2 parts.
- Same-URL frames are over-withheld.
- The designMode limit.
- A refused session still reports the requested viewport as `applied`.
- Design 4.10's wrapped-capture-call test and its killed-process case are not built.
- Fabien's confirmation that Q70 replaces the kickoff's screenshot work.

Nothing is enabled and no rate is computed. No real saved session was used and Aubay was not used. The only live site loaded was `https://premiumshot.app/`, logged out (step 11). Its content stays in a git-ignored run folder; don't copy it.
