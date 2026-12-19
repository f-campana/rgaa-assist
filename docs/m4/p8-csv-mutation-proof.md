# CSV privacy tests and mutation evidence

## Q104 corrections at K1

Three focused runs established failures on the old implementation before integration. The writer and CLI tests exposed 11 failures, the input and grid unit tests exposed 12, and the expanded privacy selection exposed 20 of 28. These groups overlap. They are counts of failed cases, not separate defects. On the combined build all 163 CSV privacy tests passed.

The table records independent checks in a disposable copy. Each experiment made one change, ran only the indicated rows with the privacy configuration and restored the source. I checked the failed assertions and the absence of leftover test entries. The first nine experiments change production behaviour. The next three introduce controlled discrepancies at observation points in the fixture. The last two change production text or output.

| Isolated change | Cases that detected it | Failed |
|---|---|---:|
| C1 omit level 4 from the criterion check | qx257-30 | 2 |
| C3 skip membership in an existing level-2 record | qx257-31, wrong first rule | 2 |
| C7 remove only the reverse level-3 to level-2 requirement | qx257-22, lower dependent records already removed | 2 |
| C8 sort both target lists before comparison | qx257-32 | 2 |
| Skip Unicode validation | qx253-u, keys and values | 4 |
| Restore the extra covered page row | qx256-empty, empty cases only, both literal controls passed | 2 |
| Suppress matching-name counts on existing-output refusal | qx250-k, interrupted after publication | 2 |
| Count only CSV temporary names | qx250-k, interrupted before publication | 2 |
| Return 70 instead of 4 for operational failures | qx250, injected fsync failure with and without cleanup failure | 4 |
| Plant a JPEG signature in a .bin file in the fixture's private temporary directory before the final scan | qx249 and qx250 fsync, both languages | 4 |
| Change the sibling outside.txt before comparison | qx250 fsync | 2 |
| Replace the winning output with identical bytes in a different inode after the other reporter finishes | qx251 race | 2 |
| Give the French human-judgment reason the check-error label | qx256 several, French only, English passed | 1 |
| Restore the extra covered target row | qx256-empty, all four cases | 4 |

For the first four, the unmodified eight-case control passed before mutation. The R10 tests pause a real child after writing and syncing, immediately before linking or immediately before removing its own temporary name. They terminate that child and inspect recovery through the CLI. R14 pauses both reporters before linking and compares the winning temporary file's inode with the final file before and after the loser returns. The two reporters use different languages.

## Original 26 experiments at 30b456f

The following is the original baseline. Q104 replaces the simulated interruption and adds branch-specific evidence above.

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

At the original revision only, the tests did not cover R10's real kill between write and `link()`. qx250-k sets up the state a kill leaves (a partial file named like this reporter's, plus two unrelated look-alikes) and checks the next run. It does not kill a process.
