# Request to Codex: recheck the bare-press fix and complete the M3 gate review

**2026-12-09, from the M3 orchestrator.** This review is read-only, as before. Fabien approved this resume (Q92 in `docs/decisions.md`). Your session can't write files, so please give the whole review in your answer. M3 will copy it verbatim into `docs/m3/codex-gate-recheck-2026-12-09.md`. Please don't run vitest or Playwright: another session may be running the checks.

Please review **`main` at `6e785c2`**. Your earlier answer is in `docs/m3/codex-gate-review-2026-12-08.md`, and the first request is in `docs/m3/request-codex-gate-review.md`. End your answer with GO, GO WITH CHANGES or HOLD. For each finding, give a severity, the file and line, and a failing case where you can. Say plainly which parts you did not finish.

## 1. Recheck of your high finding (`d221bcb`)

- `src/engine/target.ts`, in `runStep`: a `press` step with a locator still calls `guardedPress`. Without a locator it now calls `guardedFocusedPress` (`src/engine/step-guard.ts`).
- `guardedFocusedPress` reads the deepest focused element in each frame, in the isolated world. It follows frame owners through the frame ids reported by `DOM.describeNode`, and through open shadow roots.
  - A password field gives `PRESS_PASSWORD_REFUSED`.
  - Any case it can't confirm gives `FIELD_NOT_CONFIRMED`: a closed shadow host, an unknown frame, an object or embed, or a read that fails.
  - Nothing focused (top-level body or html) lets the key go.
- Tests: `tests/engine/press-focused-password.test.ts` has 13 tests. The 10 refusal tests fail on `8559eed` and pass on `6e785c2`.
- M1 asked us to check every path, not only that line. A source search found no other route from a step to the keyboard or a field: no `keyboard.type`, `insertText`, `dispatchEvent` of key events, or `fill` outside the guarded functions. Please confirm, or name the path.
- Stated limit (design 7): the focus can change between the check and the key, as in the race already listed for `fill` and `press`.

## 2. The parts of the gate review left unfinished

- **Privacy rows from step 10:** qx070, qx072 to qx074, qx080, qx083, qx086, qx087 and qx239 to qx247 (`tests/privacy/fixtures/rows6.ts`, `tests/privacy/steps-reach.privacy.ts`). Do they assert exactly? No expectation may be computed from saved output. `docs/m3-status.md` lists which rows fail on `ece191a`, before their fixes.
- **Session and error paths:** `src/engine/session.ts`, `src/engine/error-class.ts`, and the step errors in `target.ts`. Can any of them carry page text, a locator, a cookie value or file contents into `run.json`, the console or temporary files (inventory R5, R7, C7)?
- **Stated limits:** design 7 in `docs/m3/privacy-design.md`. That includes F2, where a page echoes a `fill` value; masking it is Fabien's decision.

## Results at `6e785c2`

- `pnpm typecheck` is clean.
- `pnpm test` passes 1224 of 1224.
- `pnpm test:privacy` passes 144 of 144.
- Each was run on its own, and no temp entries were left.

## Still open, and not claimed

These are the same as in the first request, plus two items:
- Fail-closed over-refusal: a key is refused when a closed shadow host or a frameless object or embed has focus.
- Frames that Playwright doesn't list.

## Live site

Step 11 loaded `https://premiumshot.app/` four times, logged out and read-only, against Q90's single run. Those were two audit runs plus two probe scripts that printed counts only. Its content stays in a git-ignored run folder. Please don't load it or copy any of it.

Nothing is enabled and no rate is computed. No real saved session was used and Aubay was not used.
