# M4 status

## K1 reached · CSV reporting

**GO.** The [independent recheck](m4/codex-k1-recheck-2026-12-19.md) closed all eleven findings at `975bb60`. Work stops at K1. The HTML report awaits Fabien’s decision.

On 2026-12-19 Fabien assigned the M4 slice 1 correction pass to Codex through K1 (Q104). The [original review](m4/codex-review1-slice1-2026-12-18.md) held `30b456f`. Claude stopped under Q103 and recorded the verdict in `5032808`. Three builders worked separately. The corrections are integrated at `eb512c5` for independent review against report structure 4.2 and privacy design 7.2.

The original 41 readings had 36 agreements, four disagreements and one pending product decision. The [resolution table](m4/slice1-open-questions.md) covers the four disagreements and exit 4. Q104 also records the Unicode rule. The earlier summary counted the pending decision as an agreement.

## Slice 1

- **P1, reporter core and catalogue reader** (`src/report/catalogue.ts`, `input.ts`, `refusal.ts`): narrow `criteres.json` reader with the sha256 check; run schema validation; the ruleset id, version and source-commit match (Q98, G6 a); the Q70/D1 a file-reference refusal. Parity with `loadOfficialData()` on all 106 criteria; R17, R18 and R5's run-content part.
- **P3, fixed text in both languages** (`src/report/text.ts`): en/fr pairs, reason labels, section titles, legend, the G5 (a) title transform.
- **P2, consistency refusals C1 to C8** (`src/report/consistency.ts`): checked in order, the first failing rule named, no `run.json` text quoted; R22 and R23 unit cases.
- **P4, `grid.csv` content** (`src/report/grid-csv.ts`): structure section 2, CSV rules of privacy design 3.2.
- **P6 and P7, CSV parts** (`src/report/write.ts`, `src/cli/commands.ts`): `rgaa-assist report <run.json> --format csv [--lang en|fr]` writes `grid.csv` and an empty `evidence/` by exclusive create, `fsync` and `link()`; refusals and failures as in privacy design 3.3 and 3.4. `--format html` still says it arrives later.
- **P8, CSV parts.** The harness independently checks C1 to C8 and exercises qx248 to qx258 in English and French. The expanded file has 163 cases. See the [regression and mutation evidence](m4/p8-csv-mutation-proof.md).

## What the tests establish

The CLI tests check selected fixture values and compare the complete file with bytes submitted to the writer across short writes. The CSV tests reconstruct the grid from fixtures and the catalogue. They pin the claim boundary and representative translations independently. Other fixed labels still come from the source tables. R15 deliberately compares with a separate successful run to verify cleanup behaviour. Neither the transport comparison nor R15 establishes wording correctness on its own.

The CLI startup test observes Node's public file-read calls before and during dispatch, excluding module source and write-only opens. The image scan covers the controlled fixture tree, including each privacy case's own temporary directory. These tests make no system-wide tracing claim.

## Verification

The orchestrator ran the following checks separately under Node 24.12.0, using the existing dependency versions in the integration worktree. The local executables avoid an automatic package install in a copied worktree.

| Check | Result |
|---|---|
| `node_modules/.bin/tsc --noEmit` | Clean |
| `node node_modules/vitest/vitest.mjs run --maxWorkers=3` | 1,804 of 1,804 in 85 files, 201.72 s |
| `node node_modules/vitest/vitest.mjs run --config vitest.privacy.config.ts` | 307 of 307 in 5 files, 256.25 s |
| Q89 temporary entry guard and separate before/after counts | 0 new entries after each suite |

The checks used synthetic fixtures. Code and tests stayed at `eb512c5` throughout review and verification. Documentation records the evidence separately. The [mutation table](m4/p8-csv-mutation-proof.md) gives the individual outcomes for 14 targeted changes.

## Remaining after K1

Stop for Fabien before starting P5. HTML, the rest of P6 to P8, accessibility self-audit (P9), working-set regression (P10) and reviews 2 and 3 remain. No automatic resume. See the [build plan](m4/build-estimate.md) for K2 and K3.

## Cost

Claude's final bridge update put usage through Q103 at about 12 of 20 weekly points. The Q104 corrections use Codex. The original 27–43 point estimate for the later work is in Claude units. Codex usage cannot be converted into those units from this run.
