> **K3 archive.** These figures describe the earlier presentation. For the report approved for implementation under Q107 see the [current gate report](gate-report.md).

# M4 gate report

**19 December 2026 · K3 complete · M4 remains open for human review**

The [independent recheck](codex-k3-recheck-2026-12-19.md) gave the corrected build [`5c4fe77`](https://github.com/f-campana/rgaa-assist/commit/5c4fe773494a5d34510bbda36bf073760dab8ade) a technical **GO**. The audit saves its run, writes a CSV grid and an offline HTML report in English or French, and leaves the evidence folder empty. The mandatory human WCAG 2.2 AA review is pending. **Review the final HTML after the approved design is integrated.** Claude's separate prototype is outside this build. All 258 coverage entries stay disabled.

## Gate evidence

| Requirement | Evidence at the reviewed revision |
|---|---|
| Three statements and legend | The [CSV controls](../../tests/privacy/report-csv.privacy.ts) and [decoded HTML checks](../../tests/privacy/report-html-oracle.privacy.ts) verify the two outputs in both languages. The reports carry the scope, omissions and disclaimer. NT combines two statuses in the grid. The detailed report and run file retain the distinction. |
| Correct placement and privacy | [R1 to R23](privacy-design.md#54-new-rows-planned-ids-qx248-onward) exercise both formats. The harness covers 123 HTML slot patterns, the ordered C1–C8 rules, missing steps, simultaneous reporters and interrupted writes. [Mutation evidence](p8-html-mutation-proof.md) records the negative controls. |
| Independent review and diff review | [Review 3](codex-k3-review-2026-12-19.md) identified two medium issues. Both were fixed and independently rechecked. The Codex orchestrator reviewed the integration diffs under [Q106](../decisions.md). No separate Fable pass was performed. See [the full response](k3-review-actions.md) for the separate standards and specification reviews. |
| Tool checks its own HTML in CI | [GitHub Actions run 50483836669](https://github.com/f-campana/rgaa-assist/actions/runs/50483836669) passed on `5c4fe77` on Ubuntu 24.04. All six bilingual tests and all 12 selected publication and filename cases passed. The real non-UTF-8 filename case ran here. The other 48 cases in the CLI file were outside that job’s filter. |
| Corpus bar for enabled entries | No enabled entries. The baseline comparisons below exercise candidates in memory. The held-back acceptance set was untouched. The v1 bar for the agreed minimum useful set still needs to be met. |
| Manual WCAG 2.2 AA review | **Pending.** Use the [human review worksheet](human-review.md) on the final presentation. No human result is inferred from the automation. |

## What changed at K3

The publisher checks existing output names and the state of `evidence/` before rendering. If encoding fails, the reporter names the missing outputs and gives a count whenever it found matching temporary files. The reviewer independently checked 12 combinations on real local files. The Boolean checks now reject reversed translations. When the reviewer swapped the French words in memory, the French check caught the error and the English check still passed. Restoring the words restored both passes.

The additional fixes reject a duplicate CSV signature in the test reader, prevent reopening a different file under a lossy spelling, make both input entry points enforce all eight consistency checks, and give the self-audit a coherent target list. The [manually triggered CI job](../../.github/workflows/report-self-audit.yml) runs only when requested. It has read access to the repository. No branch protection was changed.

## Verification of the corrected build

The local checks ran sequentially with Node 24.12.0 and the pinned dependencies. No changes were made to the rules, coverage map, reference data or working cases.

| Check | Result |
|---|---|
| TypeScript, coverage validation and diff whitespace | Clean. 258 valid records. Candidate counts are 238 `none`, 16 `fail_only` and 4 `full`. |
| Default Vitest | 1,847 passed in 88 files, 213.08 s. One additional test was skipped because the local volume could not create the raw filename. |
| Privacy Vitest | 487 of 487 in 8 files, 326.40 s on the full rerun. |
| [97 working cases](../../scripts/check-report-working-set.ts) | 97 expected candidate outcomes matched. 97 grids and 97 HTML reports checked, 136.967 s. |
| Deliberate changes in a disposable copy | All 46 changes detected across separate runs. The 514 files matched the reviewed build after restoration. |
| Q89 | Zero watched names before and after each successful run. No new Playwright artifact directories remained. Four older directories from outside this pass were left untouched. |

The [M3 baseline](../m3/privacy-baseline.md#step-11-regression-2026-12-08) matched across the pinned 97 cases, with 49 English and 48 French output pairs. Every saved run had zero enabled levels and zero decided tests. There were 8,868 evidence items and 278 redactions. A total of 109 items had a masked snippet or locator, with 84 masked snippets and 80 masked locators. Another count identified 55 items with a note indicating withheld fields and one fingerprint with a withheld part. There were no unknown-context notes, check errors or report refusals. The comparison covers individual candidate outcomes and aggregate counts. It cannot establish byte equality or identical evidence for every case.

### Why the first privacy run failed

The first privacy run passed 485 tests and failed two controls, `qx200` and `qx210`. The scanner saw images in Chrome extension installation folders that appeared in the shared system temporary directory. All 82 diagnostics named those folders. The harness kept the three synthetic runs for inspection and its cleanup check correctly failed. The orchestrator moved the three retained test folders to private local storage. They contained no images. The saved runs, grids and decoded HTML passed on replay. Both controls passed on fresh fixtures. The full rerun used the original scan, fixtures and assertions.

### What the self-audit checks

The [six self-audit tests](../../tests/report/self-audit.test.ts) have two distinct inputs. The first is a small synthetic run containing a mix of statuses. The rendered report must match its three pages, four examined targets and one unexamined target. Its 14 decided tests belong to that example alone.

The second input is the resulting HTML itself. In both languages the tool runs every provider on it and checks for faults and errors. The test derives results at the disabled settings and again using candidate settings in memory. Both must produce zero failed findings. The candidate check also requires actual passes for 8.5.1, 10.1.1 and 10.1.2. The remaining cases exercise axe, keyboard navigation, enlarged text, narrow layouts and print media. This is limited to the tested browser and output.

### Bilingual example

A real CLI audit examined a fictional library served locally. Three of four targets were established. The booking state already met its expectation, so the command exited with 3 and still published both reports. The saved run and HTML report identify `confirmation` as a declared step absent from the sample. The French replay used the identical saved run. Both format commands exited with 0.

Each language has 901 CSV rows, 9,075 HTML value slots, 212 grid cells, 79 detail blocks and 809 working fragment links. S1 lists 642 results needing review and 132 untested results for established targets. The CLI counts all targets, including the 258 untested results for the unestablished state. That gives 390 untested in the CLI.

**One reading risk matters for the redesign.** In 79 cells the page and process statuses differ. For example, criterion 1.4 on `horaires` needs review on the page but is untested for the process. Both status codes translate to NT. The CSV cell contains only the process result. The HTML shows both levels. In the HTML grid, 158 links labelled `horaires` lead to 79 different detail blocks. Each has a reference to its criterion heading. A human reviewer should check whether readers keep that context in a screen-reader links list and on the way back from the evidence.

When the tool examined each generated HTML file, no provider reported an error or fault. Both languages returned 214 findings needing review and 44 untested with coverage disabled. The in-memory candidate measurement yielded 3 passes, 1 inapplicable, 210 needing review and 44 untested. In each language, axe recorded 19 passing rules, zero violations and zero incomplete results for the selected WCAG A and AA rules through 2.2. A keyboard jump from the grid reached its detail block and Tab continued inside it. The document showed no horizontal scrolling at 320, 375, 760, 1024, 1280 and 1440 CSS pixels and at 320 pixels with increased text spacing. The HTML head has no viewport directive. These checks do not establish initial scaling on a physical phone.

## Limits and next step

- **Human review.** Recheck the rendered output after the UI changes, including keyboard navigation, screen-reader context, language changes, zoom, phone scaling and print. Keep the approved content, privacy and offline constraints. Record the revised commit and rerun the affected checks before considering the gate.
- **Trust in the source.** The reporter checks the schema, catalogue identity and specified record relationships. It cannot authenticate an edited run or verify the truth of manually changed findings. Use original saved runs from a known source.
- **Confidentiality.** Keep the entire folder private. HTML omits the direct fill values and storage-state path. The saved run can include sample values. Ordinary page text, including an echo or content from an authenticated target, can remain in linked evidence. See [privacy limits](privacy-design.md#6-limits) and the [M3 carry-over](../m3/gate-report.md#4-open-items).
- **File handling.** The folder must stay under the user's control. Two reporters can compete for the same destination. An interruption can leave an empty directory or a partial file. Matching names may still be active. A failed HTML publication never rolls back the saved run or an already published grid. CSV is for manual transfer. Spreadsheet display conversions were outside this check.
- **Remaining v1 work.** This report leaves corpus enablement, the public library surface, evaluation summaries, model integration and the final trial to their respective stages. K3 ends here.

The [cost log](../cost-log.md#m4) separates historical Claude points from this Codex pass. The human review is outside those figures. [K1 and K2 records](../m4-status.md) describe the earlier decisions and their evidence.
