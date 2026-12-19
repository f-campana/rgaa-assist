# Q107 · Review of the offline presentation

**GO for human review at [8846080](https://github.com/f-campana/rgaa-assist/commit/8846080a697d3adf0a3969df0de2f2b0b69e0c57).** Fabien approved the revised design on 19 December 2026. Three builders worked in isolated checkouts on the browser journeys, independent HTML expectations and privacy controls. The coordinator integrated the report, reviewed the diffs, verified the output and handled the corrections. Three fresh reviewers assessed the same frozen revision (`204a52c`). No reviewer built the feature under review.

| Review | First decision | Recheck |
|---|---|---|
| Report engineering | [HOLD](independent.md) | [GO](independent-recheck.md) |
| Reading journeys and language | [GO WITH CHANGES](reading.md) | [GO](reading-recheck.md) |
| Independent expectations and privacy | [GO WITH CHANGES](assurance.md) | [GO](assurance-recheck.md) |

## What the reviews changed

Some findings overlap. All three reviews found cases accepted by the file checks in which the presentation implied more than the saved records supported. These cases do not establish that the normal reducer produces contradictory records.

| Example | Correction and regression check |
|---|---|
| A page belongs to no process but the two saved outcomes differ. | Keep both outcomes. Separate a difference without a process in theme totals, summary, page and cell. No process source is implied. |
| A reached target appears twice in the unreached list, or an unreached target has no entry. | Count list entries when the records disagree. Explain the execution on the page sheet and link each listed reason. Link directly to the execution when the reason is absent. |
| Covered lists are empty or repeat a target. | Count distinct identities in the overview and retain all occurrences in the statement. Check both the execution and the covered list before describing an untested target as examined. |
| Two processes share a name. | Disambiguate them throughout the reading journey with the saved identifiers. A second review caught uppercasing on the map. The final regression opens it and checks rendered `Réserver · book` and `Réserver · BOOK`. |
| A test has records on several states. | Label the total as test records in both languages. Reserve distinct-test counts for counts over distinct ids. |
| A page number was emitted outside the checked locations. | Bind the inventory ordinal to the same declared count pattern as the other ordinals and check it in the independent projection. |

Four targeted cases failed in both languages before the corrections. Corrections landed in `1317c45` and `b7ec2cc`. The [browser checks](../../../tests/report/self-audit.test.ts) reproduced the final capitalisation issue in both languages and passed after `3260c34`. The [fixture expectations](../../../tests/privacy/report-html-expected.ts) and [reader assertions](../../../tests/privacy/report-journeys.ts) are separate from the renderer.

## Session fixture correction

The first full privacy suite found one reversed expectation in R11. The fixture describes the initial target before the account state. The [saved run contract](../../../src/schema/run.ts) sorts targets by id, so `home/account` precedes `home/initial`. Both notices appeared on the correct targets, in saved order. The address marker and field value were absent from the saved run, HTML and grid. The guard retained the failure for inspection.

The identical output failed before the expectation change and passed afterwards. The coordinator replayed it from a private copy and checked both fresh session cases in English and French. The engineering and assurance reviewers confirmed that `8846080` changed only the R11 expectation and its comment. Both exact orders, both counts, the public target exclusion and the independent document projection remain enforced. The report renderer is unchanged.

The reviewers checked the corrected behavior at `e2ebc85` and the final five-file delta at `3260c34`. They reviewed the supplied browser logs for that delta. Their independent in-memory checks, the coordinator's browser runs and the hosted job serve different purposes. See the [gate report](../gate-report.md) for the automated evidence and [human review](../human-review.md) for the remaining work. Human accessibility review and the milestone decision are pending.
