# Review request: Q81 build (shadow-root frames, manual slots, chain stability)

For any reviewer: Codex, OpenAI's Daybreak, a fresh Claude session or a person. Fabien picks who (Q81). It is a build review, not the M3 gate, and enables nothing.

## Context

- The privacy guard (`src/engine/editable-context.ts`) keeps or withholds every piece of evidence a check writes, depending on whether its source sits in a protected context (form fields, editable areas, their composites).
- Three reviews held on the same family: content of a frame placed in an editable context through shadow-DOM slots. The last one (`rgaa-m3-privacy-build-recheck-2026-12-04.md`, at `d8d800d`) moved a frame from a plain slot into an editable slot of a closed shadow root while evidence was being read, and the frame's text was kept.
- Fabien's answer (Q81) is a broad rule, `docs/m3/privacy-design.md` section 3.8: withhold frames hosted under any shadow root, withhold manual-slot roots, and withhold any piece whose frame chain changed during its read.

## What to check

1. **The rules as built.** Does the engine implement 3.8 rules 1 to 3 as written, for every piece kind (snippet, locator, list members, note slots, frame URL, fingerprint parts) and at any frame depth? Is every failure or timeout of the new reads a withhold?
2. **The class, not the route.** Can you still get protected text from a frame or slotted node into the saved output with 0 redactions? Try routes other than the one the rows cover: moving nodes, changing `slot` attributes, `slot.assign()`, attaching shadow roots late, replacing a frame's document, and changes timed with the test-only probe (`privacyProbe.betweenReads`).
3. **Cache.** Is a cached guard read ever reused across a chain change?
4. **Rows.** Do qx220 to qx231 (`tests/privacy/fixtures/`) match design 4.3, with exact counts, and does each leak row fail on the commit before the engine change? Are the qx224 and qx225 changes the ones 3.8 states?
5. **Cost.** Is the working-set cost in `docs/m3/privacy-baseline.md` measured as described, and is anything over-withheld that 3.8 doesn't call for?

## How to run

Node 24, pnpm. From the repo root: `pnpm typecheck`, `pnpm test`, `pnpm test:privacy`. Use synthetic local fixtures only: no real sites, no saved sessions, no Aubay. Don't copy page bytes near a marker into notes or reports.

## Output

A report with a verdict (GO, GO WITH CHANGES or HOLD), each finding with the file, the steps, and whether it reproduced in a saved `runAudit` run. Say what you didn't check.
