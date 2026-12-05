# Q83 build estimate

Written 2026-12-05, on `main` after the Q83 design commit. Nothing here starts until Fabien sets the points (Q78, Q83).

| Part | Who | What | Points |
|---|---|---|---|
| 1. Isolated world | core builder (owns `src/engine/`) | Move every guard read into an engine-owned isolated world per frame (design 3.9): the in-page verdict, the host-element read, the composite walk and serialiser, and node resolution from backend ids with that world's `executionContextId`, with no page-world handles. Fail closed when the world or the node is missing. Saved `runAudit` tests for P6, P7 and other patched getters (`parentNode`, `getRootNode`, `Array.prototype` methods), plus controls. Measure per-piece cost: resolving nodes in another world may add a CDP round trip per piece. | 3 to 4 |
| 2. Rule 2 widened, frame start tag | core builder | Protect every light-DOM child of a manual-root host (3.8 rule 2). Withhold the whole parent composite holding a rule-1 frame element (3.8). Engine tests. | about 1 |
| 3. Harness | test agent (fixtures only) | Rows qx232 to qx236 with exact expectations (P6, P7, controls, rule 2, P2 with the hook asserted to fire). Relabel qx226 to qx227n. Correct the qx032 expectation if it differs. Tighten qx215x and the top html items of qx220 to qx227. Leak rows fail before the engine change. | 2 to 3 |
| 4. Working-set cost | orchestrator | Before and after, added to `privacy-baseline.md`, including the time per piece. | about 1 |
| 5. Orchestration | orchestrator | Review, typecheck, test, privacy run, merge, push, cost log. | about 1 |
| **Total** | | | **8 to 10** |

A Claude review afterwards, as Q83 asks, costs about 2 to 3 points more if it is counted in M3's budget.

## Risks

- **The isolated-world move touches every guard read.** Playwright's `ElementHandle`s live in the main world, so each piece needs its node resolved again in the isolated world. A first pass might miss a path. The review should check that no `evaluate` on a page-world handle remains in the guard, for example with a static test.
- **Time.** If the extra resolution costs about 1 ms per piece, the 56k-element test stays in budget. If it costs much more, the GuardCache needs a cache of isolated-world object ids. That's within part 1's range.
