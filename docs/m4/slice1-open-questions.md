# M4 slice 1 build: open questions from the builders (for Fabien, via M1)

From the M4 build orchestrator, 2026-12-18. This is the original list at `30b456f`. The table below records the Q104 changes. The numbered entries preserve what was reviewed.

## K1 decisions and corrections (2026-12-19)

The [review](codex-review1-slice1-2026-12-18.md) has 36 agreements, four disagreements and one decision left to Fabien. Q104 applies the proposed corrections. The other readings continue unchanged.

| Original item | Resolution |
|---|---|
| P4.5 and P8.7 | Empty covered lists add zero value rows. Test literal “None” and “Néant” separately. Keep absence rows for the not-covered lists. |
| P6/P7.1 | Exit 4 for operational report output failures. A refusal still exits 2 and a successful publication with a cleanup warning exits 0. |
| P6/P7.5 | Count matching names for both formats after the input checks, including on an output-state refusal. No claim that a matching name is abandoned. |
| P8.6 | Check source-table placement against the fixtures. Separately pin the claim wording and representative reason pairs without using the renderer to supply the expected output. |

Additional review findings clarified input paths and Unicode. Use the actual file's parent, including through a final symlink. Reject unpaired surrogates in parsed keys or values before schema validation. R10 gains a real interrupted publication test. The two-format R14 case and the HTML checks of R16 and R23 remain for later slices.

## Original questions

## P1 (reporter core)
1. Where the Q70/D1(a) file-reference refusal sits in the 3.3 order: built after the version match, before C1 to C8.
2. The catalogue is read after run.json validates (a changed criteres.json loses to an invalid run).
3. `effectiveLevels[].ruleset` is not matched against the catalogue (the design doesn't list it).
4. Invalid UTF-8 is refused as `run_not_json`.
5. Refusal message wording is the builder's English; not reviewed.

## P2 (C1 to C8)
1. C3 vs C7 split: a level-1 entry whose level-2 entry is missing falls to C7; if it exists but lacks the target, C3 refuses first.
2. C8 compares a level-2 entry's `targets` in declared order, not as a set.
3. Level 4 (`criterionOnSample`) is checked only by C1 (no duplicate or `pages` check).
4. `statements.covered.pagesExamined` is not checked by C3 or C6.
5. A stray `targets` record on an undeclared state falls to C8, not C3.
Also: no committed reducer-produced run.json exists in the repo; the spec sample reduced by the plug-in passes. Engine-produced runs go through `checkRun` only once the P8 harness does it.

## P3 (fixed text)
1. English grid keeps the French headers "Critères" / "Éléments transverses" (spec 12).
2. French "None" = "Néant".
3. French "Tests decided" = "Tests tranchés".
4. French status words avoid "conforme"/"non conforme" (réussi, échoué, non applicable, à vérifier, non testé).
5. French S1 "Énoncés", S7 "Critères à examiner".
6. "not examined" = "non examiné" (masculine, agreeing with the criterion).
7. The aggregates legend wording leaves out "the sample" (G1 hides level 4).
8. Whether each statement row in the CSV carries its own label cell.
9. `target_not_established` and `expect_already_met` share one label across the not_tested and target-not-examined uses.
10. Documents note wording ("left to a person").

## P4 (grid.csv content)
1. Criterion id and French title share one cell, joined by one space: "1.1 <title>".
2. Statements: a heading row, then value rows with the label repeated; the cannot-verify sentences, "what this is not" and the legend items are each `[heading, text]` rows.
3. The testsDecided note is a third cell on the testsDecided row.
4. The legend leaves out the aggregates item (section 2 item 4 lists four items).
5. "None" rows are also written for empty pagesExamined / targetsExamined (section 2 asks only for the not-covered lists).
6. Rows are not padded to the grid width.
7. Every row, the last included, ends with CRLF.

## P6/P7 CSV parts (writing, CLI)
1. A write failure exits 4 (new code; 1 already means "--fail-on failed met"). **Spec addition awaiting Fabien, not settled:** it extends spec 11's exit codes 0/1/2/3 (M1, 2026-12-18).
2. link() EEXIST is a refusal, exit 2 (3.4 item 3 says "refuses"; R10 says only "non-zero").
3. Partial name taken twice: refusal, exit 2, even though evidence/ may already exist by then.
4. lstat errors other than ENOENT on the output name, and mkdir errors other than EEXIST on evidence/, are write failures (exit 4).
5. The stale-partial count runs just before step 5 and counts both outputs' partial names; a concurrent reporter's live partial would be counted as stale.
6. Success notices go to stdout; refusal and failure lines go to stderr.
7. The step-3 "exists" message and the link-EEXIST message are two different texts.

## P8 CSV rows (privacy harness)
1. C3 is applied only when the level-1 entry's level-2 entry exists, so R22's C7 case "a level-1 entry outside its level-2 entry" can be built (the same reading as P2's question 1).
2. R22's C8 case "a level-2 `targets` list missing a declared target" also breaks C3 on its own; the fixture removes the matching level-1 entry and findings so only C8 breaks. Or should it be the single fault, stated as C3?
3. C8's "exactly" is compared as ordered lists in both the reporter and the harness.
4. C1's "every criterion id in `reduced`": the harness includes level 4; no fixture tests level 4 alone.
5. Line order on a failure with a failing cleanup differs between EEXIST and other failures; rows compare the lines as a set.
6. The rows take fixed labels and messages from `text.ts`, `refusal.ts` and `WRITE_MESSAGES`, so wrong wording is caught only by P3's own tests.
7. An empty `pagesExamined` or `targetsExamined` gets a "None" row (P4 question 5); no fixture makes them empty.
Not done in P8's CSV part: a real kill between write and link (qx250-k sets up the state a kill leaves); R14's two-formats case (needs `--format html`); R16 and R23's HTML slot checks.
