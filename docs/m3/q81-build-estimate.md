# Q81 build estimate

2026-12-04, on `main` after the Q81 design commit. Nothing here starts without Fabien setting the points (Q78, Q81).

## Work

| Part | Who | What | Points |
|---|---|---|---|
| 1. Engine | core builder (owns `src/engine/`) | Rules 1 to 3 of design 3.8 in `editable-context.ts`: a CDP shadow-ancestry read per frame host (pierce, closed roots), the `slotAssignment` read, a whole-chain snapshot before and after each piece, GuardCache reuse only on equal snapshots, the `unstable-chain` code. Engine tests in `tests/engine/` with saved `runAudit` runs, the moved-frame case first as a failing test. | 3 to 4 |
| 2. Harness | test agent (fixtures only; never reads `src/engine/` changes) | Rows qx226 to qx231, qx224 and qx225 changed to withheld with a written reason and a bridge sign-off; all rows fail before the engine change where the design says leak. | 2 to 3 |
| 3. Working-set cost | orchestrator | Working-set run before and after, the cost table in `privacy-baseline.md` (evidence withheld by each rule). | about 1 |
| 4. Orchestration | orchestrator | Review of diffs, `pnpm typecheck`, `pnpm test`, `pnpm test:privacy`, merge, push, status and cost log. | about 1 |
| **Total** | | | **7 to 9** |

A review by a fresh Claude subagent, if Fabien picks it, adds about 2 to 3 points. A Codex or Daybreak review costs no Claude points.

Weekly use read 67% when Q81 arrived. At the Q80 rate (about 1 weekly percentage point per point), the build would end near 75 to 77% weekly, plus the review.

## qx064 in Codex's copy (not fixed, a hypothesis)

Codex saw qx064 fail once on its image-signature assertion; on `main` it passed in two runs (M1) and in every run here. qx064 is the only row that runs the CLI as a child process. Its image scan covers the run folder, the row's own temp folder (the child's `TMPDIR`, where Chrome's profile goes) and **every new entry in the system temp folder created during the row**. Both the Chrome profile's contents and other processes' temp files depend on the machine, so a hit can be environmental. The assertion message names the file and the reason (`extension` or `signature`), which tells which; Codex's report doesn't quote it. Proposed in part 2 at no extra cost: print the scanned root with each image finding, and rerun qx064 in an isolated copy. The assertion itself stays as strict as it is.
