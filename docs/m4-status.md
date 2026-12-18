# M4 status

**2026-12-18, from the M4 build orchestrator, under Q102** (Fabien: "You can use the full hourly quota and 20% of weekly quota"). The design is settled: `docs/m4/report-structure.md` 4.1, `docs/m4/privacy-design.md` 7.1, Q94 to Q102. The build follows `docs/m4/build-estimate.md` section 6.

## Done (slice 1 build, on main)

Each piece was built by a builder agent in its own worktree, reviewed by the orchestrator (no expectation loosened or derived from outputs), checked against its section 3 acceptance check, then merged with `--no-ff`.

- **P1, reporter core and catalogue reader** (`src/report/catalogue.ts`, `input.ts`, `refusal.ts`): narrow `criteres.json` reader with the sha256 check; run schema validation; the ruleset id, version and source-commit match (Q98, G6 a); the Q70/D1 a file-reference refusal. Parity with `loadOfficialData()` on all 106 criteria; R17, R18 and R5's run-content part.
- **P3, fixed text in both languages** (`src/report/text.ts`): en/fr pairs, reason labels, section titles, legend, the G5 (a) title transform.
- **P2, consistency refusals C1 to C8** (`src/report/consistency.ts`): checked in order, the first failing rule named, no `run.json` text quoted; R22 and R23 unit cases.
- **P4, `grid.csv` content** (`src/report/grid-csv.ts`): structure section 2, CSV rules of privacy design 3.2.
- **P6 and P7, CSV parts** (`src/report/write.ts`, `src/cli/commands.ts`): `rgaa-assist report <run.json> --format csv [--lang en|fr]` writes `grid.csv` and an empty `evidence/` by exclusive create, `fsync` and `link()`; refusals and failures as in privacy design 3.3 and 3.4. `--format html` still says it arrives later.
- **P8, CSV parts** (`tests/privacy/report-consistency.ts`, `report-csv.privacy.ts`): the harness's own C1 to C8 checker and rows qx248 to qx258 (R5, R8, R10, R14 and R15 for the CSV, R17 to R20, R22, R23), both languages, 141 cases; mutation proof of 26 mutations in `docs/m4/p8-csv-mutation-proof.md`.

Pushed: `fceb75b` (P1 to P4, P6/P7 CSV) and the P8 merge with this status.

## Not done

- **Codex review 1 (Q103): HOLD** at `30b456f`, recorded verbatim in `docs/m4/codex-review1-slice1-2026-12-18.md`. Under Q103 nothing was fixed. Findings: 1 high (output published outside the folder of the input read, via a symlink plus `..`), 8 medium (CLI imports audit data files before dispatch; array spread `RangeError` on large runs in both checkers; "None" rows for empty covered lists collide with page text; a partial left by a kill after `link()` isn't reported on the refusal; lone UTF-16 surrogates replaced on write, needs Fabien; a C7 reverse-check fixture that doesn't isolate its rule; R10 real kill and R14 inode checks; R9's image-signature scan), 2 low. Codex agrees with 37 of the 41 readings, disagrees with 4 (P4 5, P6/P7 5, P8 6, P8 7) and sends exit code 4 to Fabien, recommending approval. The build waits for Fabien at check-in K1.
- The rest of the build (P5, the HTML parts of P6 to P8, P9, P10, reviews 2 and 3).
- No branch is left unmerged.

## Open questions for Fabien

41 questions from the builders, none decided; each says which reading the build follows: `docs/m4/slice1-open-questions.md`. Exit code 4 for a write failure is a **spec addition awaiting Fabien** (spec 11 lists 0 to 3).

## Points

Weekly 74% at the start (14:49 UTC), 83% at the stop: about 9 of Q102's 20-point cap (estimate for the same pieces: 16 to 26 build points). Details in `docs/cost-log.md`.
