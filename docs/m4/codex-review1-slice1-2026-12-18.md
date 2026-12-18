# Codex: review 1 of the M4 slice 1 build (2026-12-18)

Copied by the M4 build orchestrator from the bridge answer, verbatim below the line (the bridge's own "Asking Codex" line left out). Codex's session was read-only. Reviewed: the slice 1 build at `30b456f` (P1 to P4, the CSV parts of P6 to P8) against report structure 4.1 and privacy design 7.1, the 41 readings in `docs/m4/slice1-open-questions.md`, and exit code 4. Requested under Q103. **HOLD**: under Q103 the orchestrator stopped and fixed nothing; the build waits for Fabien at check-in K1.

---

Verdict: HOLD

The blocking issue is that the reporter can publish outside the folder containing the input it actually read, even under Q97’s stable-folder assumption. There are also acceptance gaps in P6 and P8.

## Findings

1. **High — `src/cli/commands.ts:185–193`, `src/report/write.ts:123,148,175` — Code/test fix.** The input is opened using the supplied path, but `join()` normalises the output paths lexically. On POSIX, if `A/jump` points to `B/sub`, `A/jump/../run.json` reads `B/run.json` and publishes in `A`. I confirmed the directory-resolution discrepancy locally. This violates privacy B2. Resolve the parent once using native filesystem semantics and use that directory consistently. Add a symlink-plus-`..` regression test checking both directories.

2. **Medium — `src/cli/commands.ts:12–13`, `src/report/input.test.ts:139–145` — Code/test fix.** The narrow catalogue reader is sound, but the CLI eagerly imports audit dependencies. `src/checks/axe/index.ts:33` and `src/engine/sanitise.ts:196` read unrelated JSON before command dispatch. This violates B1’s two-input boundary. Lazy-load audit dependencies and test actual CLI data-file reads. The current source-text check examines only `catalogue.ts`.

3. **Medium — `src/report/consistency.ts:43,48`, `tests/privacy/report-consistency.ts:86,91` — Code/test fix.** Both checkers spread unbounded arrays into `push()`. I reproduced a `RangeError` in both with 150,000 repeated, valid `targetsExamined` entries in a 1.8 MB schema-valid run. Adding a missing target at the end also throws instead of returning C3. The CLI would exit 70. Iterate over entries and add both boundary cases.

4. **Medium — `src/report/grid-csv.ts:95–98`, `tests/privacy/report-csv.privacy.ts:319` — Product choice and code/test fix.** Empty covered lists get additional “None” rows. I confirmed that `pagesExamined: []` and `["None"]` produce identical English CSVs, as do `[]` and `["Néant"]` in French. Both strings are schema-valid. Structure §2 explicitly requires absence rows for the not-covered lists. I recommend zero covered-value rows for empty covered lists. Test both empty and literal-value cases.

5. **Medium — `src/report/write.ts:142,163–168` — Code/test fix.** A reporter killed after `link()` but before `unlink()` leaves a published output and a partial name. The next invocation refuses the existing output before reporting the partial, contrary to privacy §3.4 item 4. Count matching names after successful input checks, including on output-state refusals. Describe them as matching temporary names because another reporter may still be using one.

6. **Medium — `src/cli/commands.ts:192`, `src/schema/statements.ts:31` — Needs Fabien, design clarification.** JSON-escaped lone UTF-16 surrogates pass the schema. I confirmed that `pagesExamined: ["x\ud800y"]` passes `checkRun` and becomes `x�y` during UTF-8 encoding. This conflicts with §3.2’s unchanged-value guarantee. Decide explicitly whether to refuse ill-formed Unicode or document replacement. Refusal would narrow Q96(a).

7. **Medium — `tests/privacy/report-csv.privacy.ts:852`, `src/report/consistency.test.ts:309–314` — Test fix.** The level-3-without-level-2 fixture leaves level-1 entries behind. C7 rejects those at `consistency.ts:163` before reaching the intended reverse check at line 170. Deleting line 170 would leave both tests passing. Remove the corresponding level-1 entries and findings too. Add individual mutations for that direction, C3’s existing-level-2 membership check, C1’s level-4 criterion and C8’s target order. Whole-rule skips do not establish this coverage.

8. **Medium — `tests/privacy/report-csv.privacy.ts:534–552,565–577,620–633` — Test fix.** R10’s real kill remains untested. Pause a child after writing, kill it before linking, then inspect recovery. `snapshot(root).run` compares only the run directory’s inode, so compare the outside entries themselves. R14’s identical racers and final `nlink === 1` cannot establish that the winner’s inode survived replacement. Synchronise publication and capture the winner’s inode and bytes. The deterministic R10 EEXIST injection already provides useful separate coverage.

9. **Medium — `tests/cli/report-csv.test.ts:98–115`, `tests/privacy/report-csv.privacy.ts:379–416` — Test fix.** R9 checks the empty directory but omits the image-signature scan required by privacy §5.4 and Q70. Reuse `imagesUnder` for the reporter’s controlled locations, including failure paths. The global temporary-entry guard does not perform that scan.

10. **Low — `tests/cli/report-csv.test.ts:54–57,329`, `src/report/grid-csv.test.ts:141–143,214`, `src/report/text.test.ts:35–44,70–74` — Test/documentation fix.** CLI expected bytes come from the production renderer. The grid unit test reuses the production G5 transform. R15’s clean-output comparison is expressly required and should stay. P8 independently reconstructs grid rows and G5, but swapped French reason labels would survive the current pair tests. Pin reviewed claim-boundary wording and representative reason pairs independently. Qualify `docs/m4-status.md:7` accordingly.

11. **Low — `src/report/write.ts:175,199` — Code/test fix.** Random-name generation is outside the failure handler. An injected generation failure escapes without reporting the evidence directory left behind. A zero-byte write would loop indefinitely. Handle both through the existing failure path and test them.

**Other checks.** Catalogue parity passed for all 106 criteria and 258 tests, including the recorded hash and rejection of changed, still-valid JSON. The version and source-commit checks, Q70 refusal, ordinary C1–C8 order, G4, G5, statement order, BOM, quoting and dynamic-only formula guard match the design. I found no interpolation of run contents into reporter messages. Exclusive creation, `fsync`, hard-link publication and deletion by the exact owned partial name are correctly implemented within Q97.

The harness checker imports no reporter checker and independently reads the catalogue. Its C3/C7/C8 implementation closely parallels production, including the reproduced spread-limit defect. The fixture-stated first-rule expectations are valuable. The 26 documented mutations establish selected coverage, with the limitations above.

## The 41 readings

| Section | # | View | Reason |
|---|---:|---|---|
| P1 | 1 | Agree | Version, file references, then consistency is defensible. |
| P1 | 2 | Agree | Validation precedes catalogue checks. |
| P1 | 3 | Agree | Structure §0 enumerates the matched fields. |
| P1 | 4 | Agree | Invalid UTF-8 is invalid JSON input. |
| P1 | 5 | Agree | Fixed English diagnostics are appropriate. Distinguish an unreadable evidence directory from a known non-empty one. |
| P2 | 1 | Agree | C7 explicitly requires the corresponding entry to exist. |
| P2 | 2 | Agree | `reduce.ts:74–76` specifies declared order. |
| P2 | 3 | Agree | C1 includes level 4. C2 and C6 do not. |
| P2 | 4 | Agree | `pagesExamined` is unrestricted text under Q96 and R8. |
| P2 | 5 | Agree | An otherwise unreferenced undeclared state belongs to C8. |
| P3 | 1 | Agree | Spec §12 names both French headers explicitly. |
| P3 | 2 | Agree | “Néant” works for the required empty lists. |
| P3 | 3 | Agree | “Tests tranchés” conveys the automated decision. |
| P3 | 4 | Agree | Preserves the claim boundary. |
| P3 | 5 | Agree | Both headings are suitable. |
| P3 | 6 | Agree | Masculine agreement with *critère*. |
| P3 | 7 | Agree | G1 hides the sample-level result. Keep the sample-adequacy caveat. |
| P3 | 8 | Agree | Repeat the label on each value row. |
| P3 | 9 | Agree | The shared codes have the same meaning. |
| P3 | 10 | Agree | The documents note correctly assigns human review. |
| P4 | 1 | Agree | One space is sufficient. |
| P4 | 2 | Agree | Preserves the required order and standalone meaning. |
| P4 | 3 | Agree | The count and qualification stay together. |
| P4 | 4 | Agree | Structure §2 specifies four CSV legend items. |
| P4 | 5 | Disagree | Empty covered lists collide with legitimate page text. See finding 4. |
| P4 | 6 | Agree | The designed preamble has variable-width rows. |
| P4 | 7 | Agree | Consistent CRLF termination is appropriate. |
| P6/P7 | 1 | Needs Fabien | Exit 4 extends spec §11. |
| P6/P7 | 2 | Agree | Publication collision is a refusal. |
| P6/P7 | 3 | Agree | Two collisions exhaust the specified retry. Report any created evidence directory. |
| P6/P7 | 4 | Agree | Operational failures belong to the write-failure class, subject to exit-code approval. |
| P6/P7 | 5 | Disagree | Count both patterns, including on existing-output refusal. Avoid claiming a matching name is stale. |
| P6/P7 | 6 | Agree | Appropriate stream separation. |
| P6/P7 | 7 | Agree | The two messages accurately distinguish publication stages. |
| P8 | 1 | Agree | Same reading as P2.1. |
| P8 | 2 | Agree | Keep the isolated C8 case. Add the single-change C3 case separately. |
| P8 | 3 | Agree | Ordered lists follow reducer construction. |
| P8 | 4 | Agree | Include level 4 and add the isolated fixture. |
| P8 | 5 | Agree | Message order is unspecified. Compare sorted lists retaining multiplicity. |
| P8 | 6 | Disagree | Source tables are suitable for placement checks, but P3 does not independently establish wording correctness. |
| P8 | 7 | Disagree | Exercise empty covered lists and distinguish literal page text. |

## Exit code 4

**Recommend approval by Fabien.** Reserve `4` for operational output failures. Keep `2` for invalid input and specified refusals, `1` for the audit failure threshold, `3` for unestablished targets and `0` for successful publication even when cleanup fails. Update spec §11, CLI help and `src/cli/main.ts:4–5` together. Assert exact exit codes in the injected failure tests once approved.

**Ran** read-only diff and source inspection, `pnpm typecheck` (passed), SHA-256 verification and read-only Node probes covering catalogue parity, G5, refusal precedence, path resolution, large lists, Unicode, empty covered lists and simulated filesystem failures. No Vitest suites, browser, site access, edits or bridge posts.
