# M4 K3 independent recheck

19 December 2026 · Frozen integration `5c4fe773494a5d34510bbda36bf073760dab8ade`

Both medium findings from `docs/m4/codex-k3-review-2026-12-19.md` are closed. The integration is ready for serial verification. I found no further engineering correction in the reviewed changes.

I reviewed `git diff be83b9e...5c4fe77` across 18 files, checked the call sites and ran focused, synthetic probes on the frozen integration. `git diff --check` passed. The checkout remained clean. I used disposable test data outside the repository and removed it. No external page, saved session, held-back case, screenshot or persistent coverage change was involved.

## Review 3 findings

### K3-1 · Closed · Output-state checks precede generation

`src/report/publish.ts:41–72` passes a generator to `src/report/write.ts:120–182`. The writer now counts matching names, checks the output and creates or checks the evidence directory before invoking the generator. Generation finishes before exclusive creation of a partial. Fixed diagnostics retain the notices already collected. Audit wording is selected explicitly in `src/report/refusal.ts`.

I ran a separate Node process with the real publication path and a synthetic accepted run. For each of HTML and CSV, I created two matching partials, one per format, and injected an exception at the selected format's encoding step. I counted directory reads and actual exceptions, checked exit codes and notices, and compared the names, inodes and contents of both prior partials. **All 12 combinations passed.**

| State tested in both formats | Observed |
|---|---|
| Invalid input | Exit 2, no folder enumeration, no encoding attempt. |
| Existing requested output | Exit 2, both temporary names counted, no encoding attempt, prior output intact. |
| Evidence entry is a symlink | Exit 2, both names counted, no encoding attempt. |
| Clear destination or existing empty evidence directory | Exit 4 after the injected exception, both names counted, no new partial, no output, no private exception text. |
| Audit publication with a failure in the chosen format | Exit 4 with the missing reports named accurately. Failure in HTML left a readable French grid in place. |

The committed tests at `tests/cli/report-csv.test.ts:589–658` also inject faults directly in the renderers, check exact messages and distinguish a newly created evidence directory from an existing one.

### K3-2 · Closed · Boolean words have an independent expected value

`tests/privacy/report-html-expected.ts:17–19,42–45,409` supplies literal Boolean translations independently of the renderer. `tests/privacy/report-html-oracle.privacy.ts:107–134` checks decoded establishment and completeness, including a complete page in an incomplete process and an absent outcome distinct from false.

I loaded synthetic English and French reports in headless Chromium with requests blocked. In each language I read S5 establishment on two targets, S6 process and page completeness, S7 target completeness and the absence of an undeclared pre-step outcome. English gave `yes, no, no, yes, no, absent` and French gave `oui, non, non, oui, non, absent`. Both decoded-document checks passed.

I then reversed only the reporter's French pair in process memory. The French reads reversed and the oracle rejected the first discrepancy at event 99, `s4-model-enabled`. English still passed. After restoring the pair, both languages passed again. This exercised the actual failure without editing tracked files.

## Supplementary corrections

| Change | Evidence and limits |
|---|---|
| CSV signature | I verified that `tests/privacy/report-csv-oracle.ts:19–24` rejects a duplicate UTF-8 signature while preserving a literal U+FEFF at the start of the first quoted cell. The production CSV writer is unchanged. |
| Native paths | `src/native-path.ts:3–16`, `src/report/publish.ts:21–27` and `src/engine/run-file.ts:169–179,196` reject malformed JS paths and strictly decode resolved bytes. I verified that an unpaired surrogate did not select a literal U+FFFD sibling, that a new audit folder was rejected on the malformed path and that a valid final symlink published beside the literal U+FFFD target. The real non-UTF-8 filename case requires a supporting filesystem. |
| Required consistency | Both accepted-input functions at `src/report/input.ts:120–151` now require C1–C8. The earlier-stage helper returns a distinct `parsedRun`. I removed a finding, passed the former override and saw the expected C7 refusal from both bytes and disk. I also checked the corresponding audit failure scope. No production caller uses the earlier-stage helper to publish. |
| P9 sample | At `tests/report/self-audit.test.ts:28–67,107–117`, a synthetic unestablished state now has a declared owner, the previously missing chain is restored, and the fixture is reduced again. Statements are built from its executions and findings. Independently stated assertions cover three pages, four examined targets, one unexamined target, 14 distinct decided tests, 12 review entries and six untested entries. These numbers describe the synthetic input to the self-audit. The checks run against the resulting HTML remain separate. |
| Manual CI | `.github/workflows/report-self-audit.yml:3–23,25–65` uses manual dispatch, read-only contents permission, pinned actions and sequential checks. It requires the exact six bilingual self-audit cases to pass. It also checks for a passing generation case and the exact real Linux raw-filename case with status `passed`. A missing or skipped raw-filename case cannot satisfy that assertion. I checked the names against the suites and status mapping against the installed Vitest JSON reporter. This review did not execute the hosted workflow. |

## Remaining gate evidence

The orchestrator should record typecheck, default suite, privacy suite, 97-case working-set comparison, full bilingual synthetic runs and the manually dispatched Linux workflow for the checked revision. A filesystem-dependent local skip supplies no passing evidence for the raw-filename case. The workflow is manually triggered and establishes no automatic branch enforcement.

The human WCAG 2.2 AA pass remains required by `docs/spec.md:681,726`. Review the report people will use, including language changes, repeated link context, keyboard and assistive-technology journeys from grid to evidence, zoom, phone scaling, text spacing and print. Later presentation changes should be checked on the changed output. This recheck grants no M4 approval or check enablement.

**Technical verdict for `5c4fe77` — GO.**
