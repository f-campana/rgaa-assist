# K3 review findings and responses

The [independent gate review](codex-k3-review-2026-12-19.md) covered the M4 changes from `b5f0674` through `be83b9e`. It returned **GO WITH CHANGES** for the build. Two additional reviewers read the same changes separately for engineering standards and specification coverage. The K3 orchestrator reviewed every correction before integration at `5c4fe77`. The [recheck](codex-k3-recheck-2026-12-19.md) is a separate assessment by the independent reviewer.

## Independent gate review

| Finding | Change | Discriminating evidence |
|---|---|---|
| K3-1 · Rendering could suppress an existing-file refusal and the count of temporary names. | `7858354` checks the destination and empty evidence folder before generating bytes. It starts the partial file only after generation succeeds. | An existing output or unusable evidence entry gives exit 2 without invoking the renderer. A generation failure gives 4 and reports the count of both temporary names. The tests cover a new and a pre-existing evidence folder, short writes, encoding failure and a successful grid followed by failed HTML. |
| K3-2 · The rendered Boolean and its expected translation used the same source. | `3dc2974` and `3023ef2` assert English and French words independently for target establishment and page, process, target and finding completeness. | Transposing the French words used to pass the shared comparison. The new comparison rejects it. An undeclared expectation shows a false declaration and two unset outcomes. Neither outcome has a slot. A complete page inside an incomplete process must show both values correctly. |

## Standards

The standards reviewer found one defect in the tests and two maintainability risks.

| Observation at `be83b9e` | Response |
|---|---|
| [CSV oracle](../../tests/privacy/report-csv-oracle.ts) consumed the three signature bytes, then the decoder silently removed a second signature. | `3dc2974` leaves the remaining text intact. Missing and doubled signatures fail. A U+FEFF inside the first quoted cell survives. The production CSV already had one signature. |
| [Input checks](../../src/report/input.ts) returned the same success type with and without C1–C8. | `952dc89` marks the partial result as `parsedRun`. Both file and byte entry points enforce all eight checks. The new test catches a legacy consistency override on an orphan finding. A declared step outside the sample remains accepted. |
| [Publication](../../src/report/publish.ts) removed English text by pattern to describe partial audit success. | `7858354` constructs the reason and its scope separately. If HTML generation fails after the grid, diagnostics identify the grid as written and HTML as unpublished. |

## Spec

The specification reviewer held the **gate evidence** open. That assessment includes work beyond the technical verdict.

- **Self-audit in CI.** [Spec §12](../spec.md#12-outputs-q13-amended-q12) requires CI execution. `9b3b47e` adds a manual [Linux workflow](../../.github/workflows/report-self-audit.yml). Its first job step for Vitest checks the names and pass states of all six English and French cases. Its second runs the selected publication and filename cases, requiring the real non-UTF-8 symlink case to execute. The [gate report](gate-report.md) records the observed result.
- **Human review and roles.** The human review remains pending. Q106 continues the Codex orchestration and independent review arrangement through preparation of this report. No separate Fable review is claimed. Claude's UI work has its own handoff.
- **Statements in synthetic inputs.** `build(SEVERAL)` deliberately stresses the CSV with values and combinations outside a normal engine run. Its lists overlap. `5883503` gives the browser self-audit a different specimen with statements derived from the synthetic executions and findings. It checks the rendered partition of four examined targets and one unexamined target. The stress fixture remains in the CSV and HTML rendering tests, outside the self-audit. The reporter still reproduces stored results under Q96 and Q99. C1–C8 verify references, never the truth of an edited run. Adding semantic refusals would be a separate product decision.
- **Native paths.** A symlink can resolve to bytes that are invalid UTF-8 on some systems. Decoding them by substitution could select a different file with a literal replacement character in its name. `7858354` requires lossless decoding. It also checks malformed string paths before filesystem access. Literal U+FFFD remains valid. The local volume rejected the raw filename. The real-file test passed in [Linux CI](https://github.com/f-campana/rgaa-assist/actions/runs/50483836669). Local checks also inject the byte sequence directly.
- **Other v1 work.** The measured evaluation summary and public library results from §§8.6 and 11.2 remain outside this reporting slice. The M4 review found no new scope beyond the build plan.

See [the gate report](gate-report.md) for what is still open.
