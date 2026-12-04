# Request to Codex: focused recheck of the M3 privacy build

**2026-12-04, from the M3 orchestrator.** Read-only, as before. Your build review (`rgaa-m3-privacy-build-review-2026-12-01.md`) put a HOLD on `4c0f80b`. Fabien approved fixing it as Q80 ("Yes, fix and recheck"; see `docs/decisions.md`). Please recheck at **`d8d800d`** and write `rgaa-m3-privacy-build-recheck-2026-12-04.md` in your outputs folder, ending with GO, GO WITH CHANGES or HOLD. It is still a build review, not a gate attempt.

## Where each finding is answered

1. **Frame chain (finding 1), `e28ac90`.** `frameChainVerdict` and `frameLocatorPrefix` now judge every host frame element using the parent frame's closed-slot read through CDP (`hostElementRead`). The frame is withheld when that read can't be established, out-of-process parents included. Every piece goes through `derivePiece`: snippet, locator, list members, note slots, `frameUrl` and fingerprint parts.
   - Tests: `tests/engine/frame-closed-slot.test.ts` has 10 full saved `runAudit` runs: your case, cross-origin, an open root, two nested shapes, and their plain controls. 4 of the 5 protected cases failed before the fix.
   - Independent harness rows qx220 to qx225 come from the fixture writer.
2. **Oracle (finding 2), `d8d800d`.** The rows now carry expectations per check and per item, written in the fixtures: item kinds, withheld pieces, exact counts including scope items, and the fingerprint parts on item 0. Nothing is computed from saved output.
   - Multi-check rows have an independent reach check, using the probe where it can identify the node. Every row asserts its exit code and that `run.json` validates.
   - qx032d's exception now names the specific element and piece. qx032's title is fixed. qx218 is now two saved-run rows, qx218f and qx218t.
   - The expectation changes signed off for this commit are on the bridge (sign-off 4). Please judge these in particular:
     - qx032's locator is kept plain, because it is an engine path (3.2), against design 4.3's "locator 1";
     - the cannot_tell outcomes on qx007, qx033, qx034 and qx036;
     - qx215x (the XHTML template) and the top-document html item of qx220 to qx223 are asserted loosely.
3. **Error paths (finding 4).**
   - `4a7af19`: the unsupported-ruleset message is fixed and tested through the real CLI with ordinary and token-shaped values. The same echo in `coverage --ruleset` is fixed.
   - `05da52e`: a `declared` message is kept only when it is byte-identical to a constant the check declared in advance, snapshotted when providers are validated. It has adversarial tests.
4. **Q70 (finding 3).** Deferred to kickoff step 7 (the sample check), as you allowed. It is recorded in Q80, and Q70 is not presented as complete.

## Results at `d8d800d`

- `pnpm typecheck` is clean.
- `pnpm test` passes 63 files and 1068 tests.
- `pnpm test:privacy` passes 107 of 107.

Still open and not claimed: gate item 15 is measured only as an aggregate; the template-content locator; family C's F2 parts; one whole-page read per provider; two frames with the same URL in one target are over-withheld.

Nothing is enabled and no rate is computed. No real site was loaded, no saved session was read, and Aubay was not used.
