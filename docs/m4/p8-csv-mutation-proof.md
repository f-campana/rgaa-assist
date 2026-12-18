# P8, CSV parts: mutation proof

Rows qx248 to qx258 (`tests/privacy/report-csv.privacy.ts`, 141 cases, both languages) were run against the reporter with one rule removed at a time. Each mutation was applied by exact string replacement, the file was run alone (`pnpm vitest run --config vitest.privacy.config.ts tests/privacy/report-csv.privacy.ts`), and the source was restored. No mutation was committed. On the unmutated build all 141 cases pass, and the Q89 temp guard passes.

| Mutation | File | Failed cases | Rows that failed |
|---|---|---|---|
| Formula guard removed (`guardFormula` returns the value) | `src/report/grid-csv.ts` | 2 | qx249 |
| G5 title transform removed | `src/report/text.ts` | 20 | qx249, qx250-k, qx251, qx252, qx255, qx256, qx258 |
| BOM removed | `src/report/grid-csv.ts` | 20 | qx249, qx250-k, qx251, qx252, qx255, qx256, qx258 |
| Cells quoted only when needed | `src/report/grid-csv.ts` | 14 | qx249, qx252, qx255, qx256, qx258 |
| "None" row for an empty `testsForReview` removed | `src/report/grid-csv.ts` | 2 | qx256 |
| Letters read from level 2 instead of level 3 | `src/report/grid-csv.ts` | 18 | qx250-k, qx251, qx252, qx255, qx256, qx258 |
| G4: no level-3 entry shown as NA | `src/report/grid-csv.ts` | 20 | qx249, qx250-k, qx251, qx252, qx255, qx256, qx258 |
| Schema validation skipped | `src/report/input.ts` | 8 | qx253-1 to qx253-4 |
| Ruleset match skipped | `src/report/input.ts` | 14 | qx254-1 to qx254-7 |
| Source commit not matched (G6 a) | `src/report/input.ts` | 2 | qx254-5 |
| File-reference check skipped (D1 a) | `src/report/input.ts` | 10 | qx248-f1 to qx248-f5 |
| C1 skipped | `src/report/consistency.ts` | 6 | qx257-01 to 03 |
| C2 skipped | `src/report/consistency.ts` | 16 | qx257-04 to 11 |
| C3 skipped | `src/report/consistency.ts` | 4 | qx257-12, 13 |
| C4 skipped | `src/report/consistency.ts` | 2 | qx257-14 |
| C5 skipped | `src/report/consistency.ts` | 4 | qx257-15, 16 |
| C6 skipped | `src/report/consistency.ts` | 2 | qx257-17 |
| C7 skipped | `src/report/consistency.ts` | 12 | qx257-18 to 23 |
| C8 skipped | `src/report/consistency.ts` | 12 | qx257-24 to 29 |
| `evidence/` created before the input checks | `src/cli/commands.ts` | 114 | every refusal case of qx248-f, qx250, qx251, qx253, qx254, qx257 |
| Output-exists check (step 3) skipped | `src/report/write.ts` | 8 | qx251 (existing `grid.csv` cases) |
| `evidence/` check (step 4) skipped | `src/report/write.ts` | 6 | qx248-s1 to s3 |
| Stale partial files deleted by pattern | `src/report/write.ts` | 4 | qx250-k, qx251 (two reporters) |
| Own partial file not removed on failure | `src/report/write.ts` | 8 | qx250 (write, fsync, link EIO, link EEXIST) |
| `EEXIST` at `link()` overwrites the winner | `src/report/write.ts` | 6 | qx250 (EEXIST), qx251 (two reporters) |
| Failed cleanup after publishing treated as a failure | `src/report/write.ts` | 2 | qx252 |

Every row fails under at least one mutation of the rule it tests. Each C rule's skip fails exactly that rule's qx257 cases, and no other row. One case is a harness self-check, not a reporter row: "the harness's catalogue holds 106 criteria" (qx255). No reporter mutation can make it fail.

Not covered: R10's real kill between write and `link()`. qx250-k sets up the state a kill leaves (a partial file named like this reporter's, plus two unrelated look-alikes) and checks the next run. It does not kill a process.
