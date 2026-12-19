# M4 privacy tests and mutation evidence

## Method

The first set used a disposable copy of `d447ff4`, with the same dependencies as the integration worktree. Only source, test and build inputs were copied. The working and acceptance corpora were unnecessary. Each experiment made one exact change, ran the selected cases with the serial Vitest privacy configuration, inspected the failed assertions and restored the source. The experiments used their own temporary roots. The second set covers review corrections.

These are controls on particular assertions. They do not measure a percentage of faults detected. The unmodified suites and the [K1 mutation record](p8-csv-mutation-proof.md) provide the comparison. Where a single refusal case exercises both formats in sequence, a broken shared validator fails first on CSV. The unmodified case must exercise both formats.

## First set

All 31 changes were detected. They produced 67 failing test cases across separate runs. R9 changed a controlled observation point in the test. The other changes altered production behaviour inside the disposable copy. The count excludes a malformed first attempt at the R6 edit that prevented CLI startup. A corrected edit emitted valid HTML with the extra attribute and failed the decoded attribute check in both languages.

| Rule | Isolated change | Cases that rejected the result | Failed |
|---|---|---|---:|
| R1 | Drop opening angle brackets from the evidence note | qx259, decoded note | 2 |
| R2 | Lose the literal base tag prefix in a snippet | qx260, decoded second snippet | 2 |
| R3 | Use the requested URL in place of the effective URL | qx261, duplicate marker | 2 |
| R4 | Display the direct fill value | qx264, byte scan | 2 |
| R4 | Display the session file path | qx263, byte scan | 2 |
| R5 | Accept a file reference | qx248-f1, expected refusal | 2 |
| R6 | Add an unapproved attribute to the footer | qx267, invalid attribute | 2 |
| R7 | Change a count of two redactions to zero | qx265, count slot | 2 |
| R8 | Remove formula quoting | qx249, parsed CSV | 2 |
| R9 | Add a JPEG signature in a private temporary .bin file before the scan | qx267, image signature | 2 |
| R10 | Skip HTML file sync | qx250, injected sync error with and without a cleanup error | 4 |
| R10 | Suppress matching temporary name notices for HTML | qx250-k, child stopped either side of publication | 4 |
| R11 | Omit the notice beside evidence | qx083 and qx086, S7 | 2 |
| R11 | Show the session notice on every execution | qx083, public target in S5 | 1 |
| R12 | Substitute the browser version for the Playwright version | qx266, missing marker | 2 |
| R13 | Omit the caller's path from the success line | qx267, exact stdout | 2 |
| R14 | Ignore the pre-existing HTML output at the first check | qx251, wrong refusal and folder state | 2 |
| R15 | Hide a cleanup failure after publication | qx252, missing notice | 2 |
| R16 | Use only the page status to include details | qx268–269, missing evidence | 2 |
| R16 | Use only the process-aware status | qx268–269, missing evidence | 2 |
| R16 | Drop a shared observation | qx268–269, missing evidence | 2 |
| R17 | Accept the wrong type for the covered count | qx253-2, expected refusal | 2 |
| R17 | Skip Q104 Unicode validation | qx253-u, malformed keys and values | 4 |
| R18 | Skip the catalogue match | qx254-5, source commit | 2 |
| R19 | Show the criterion id in the title slot | qx267, first title | 2 |
| R20 | Keep at most one test requiring review | qx270, two-item CSV list | 2 |
| R21 | Always show Enter as the key | qx271, changed key | 2 |
| R22 | Ignore the first failed consistency rule | qx257-32, ordered targets | 2 |
| R23 | Lose the missing page explanation | qx273, fixed text | 2 |
| Q104 | Stop doubling the literal null symbol | qx274, distinct strings no longer preserved | 2 |
| S7 controls | Force the excluded 1.1 and 11.1 blocks into the report | qx210, extra occurrence and qx239, withheld marker | 2 |

R11 counts the two existing synthetic session cases. qx083 includes markers qx084 and qx085 as well. In qx086 both executions legitimately have `sessionLoaded` true, so the second change only fails qx083. Both cases check the saved inputs again through each format and language in separate directories on an unmodified build.

The H2 negative controls also damage a completed specimen without changing the renderer. They cover wrong containment, duplicate slots, a different but valid fragment, unresolved links, misplaced notices, fixed text, extra markup, CSP, CSS, split markers, entity decoding, attributes, comments and document head content.

## Independent review corrections

Two extra browser assertions read the rendered legend, limits and both session notices directly. Their expected words and code-to-letter mappings are literal in the test. They passed in both languages before the following edits to the source tables. H2 alone shares these tables with the renderer and could accept a change to both sides.

| Changed text in the disposable copy | Rejected by the new check | Other language |
|---|---|---|
| French `passed` said “échoué” | French status list | Passed |
| French session notice said the session had not loaded | French session notice | Passed |
| English limit asserted that the sample was adequate | English scope sentence | Passed |

The fixture inventory test compares expected paths to all 123 slot patterns and checks that every S7 status, finding reason, outcome and evidence kind is exercised. The legacy `screenshot` kind is a string in synthetic metadata only. There is no capture, image content or file reference.

## Final repeat at `a04fef1`

All 38 changes were detected in separate runs, with 85 failing test cases in total. The 509 copied source, test and configuration files matched the reviewed revision before and after the experiments. The first 31 changes and three wording changes gave the same results as above. Four additional checks covered the following changes.

| Change | Failure observed | Failed |
|---|---|---:|
| Skip escaping ampersands | The decoded step error differed in both languages | 2 |
| Keep the URL validator’s transformed output instead of the original strings | All five S4 positions differed in each language | 10 |
| Return exit 4 on the unexpected CLI rejection | The internal-error case expected 70 | 1 |
| Replace the metadata-only evidence kind with `text` | The decoded kind differed in both languages | 2 |

Q89 found zero watched entries before and after the repeat. The deliberately failing synthetic session controls retained diagnostics inside the disposable test roots only. Those roots were removed between experiments. The complete unmodified privacy suite passed all 482 cases.

## K3 repeat and review corrections at `5c4fe77`

The orchestrator repeated the previous 38 changes in a new disposable copy of the corrected build. For R22 the edit used the new mandatory consistency call. These changes triggered the same 85 test failures. Eight additional controls exercised the K3 changes. Together the 46 deliberate faults caused 104 failing test cases across separate runs. Each run restored the file it changed. All 514 copied source, test and configuration files matched the reviewed build before and after the experiments.

| Change in the disposable copy | Failure observed | Failed |
|---|---|---:|
| Reverse the French Boolean translations | French decoded Boolean slots differ. The English case passes. | 1 |
| Show `no` for an unset English expectation | An empty outcome reads as false in the English expectation list. | 1 |
| Let the decoder consume a second CSV signature | A double signature is accepted by the damaged reader. | 1 |
| Clear the count of existing temporary names on a generation error | Missing counts in the fixed diagnostic. | 4 |
| Invoke the generator ahead of the destination check | A rendering exception hides an existing-output or evidence refusal. | 6 |
| Always say nothing was published | Incorrect audit message after an earlier publication. | 2 |
| Allow replacement characters when decoding invalid native path bytes | The resolved filename no longer reliably identifies the intended file. | 3 |
| Allow the former consistency override | An orphan finding reaches the accepted result instead of a C7 refusal. | 1 |

The negative controls deliberately fail selected assertions. They cover these specific changes and cannot establish exhaustiveness. The unmodified [K3 checks](k3-gate-report.md) ran separately.

## Q107 · Offline presentation at `8846080`

A fresh disposable copy held only the program, tests, scripts, configuration and pinned dependencies. Each controlled edit was applied alone and restored before the next run. The temporary root for each run was separate. Comparison of all 532 tracked inputs with the reviewed code showed zero differences before and after the exercise.

All 69 changes were detected. They triggered 150 test failures across separate runs. The first 38 accounted for 85 failures and the eight K3 additions for 19. The same behaviours were targeted at their current source locations. The 23 presentation controls accounted for 46 failures. The coordinator checked each failure against the intended assertion and excluded runner errors, test timeouts and invalid programs as evidence.

| Deliberate changes | Changes | Failed cases across runs |
|---|---:|---:|
| Count repeated page ids twice, describe all untested targets as examined, use one row to override the execution or drop the reason when none is listed. | 4 | 8 |
| Attribute an unassigned difference to a process, hide it, remove the ids of same-named processes or uppercase both ids. | 4 | 8 |
| Cross processes, count another observation as a fault, ignore the local page outcome or release an excluded finding. | 4 | 8 |
| Emit an untracked page ordinal, call records tests or reuse the same occurrence index. | 3 | 6 |
| Omit one return, send a task to the wrong page or begin at the second question. | 3 | 6 |
| Cut multi-line questions short or repeat the first question everywhere. | 2 | 4 |
| Suppress a session notice, drop the empty-record marker or set a fixed desktop viewport. | 3 | 6 |

The three controls that deliberately broke saved reports for the session and marker fixtures also caused their harness to retain six synthetic folders. Each had already failed an assertion on a missing or unexpected value. The temporary-file guard reported exactly the six named folders inside the disposable roots. The roots were removed after those runs. A guard warning alone does not count as detection.

The process-name control uses rendered text with the map open. It demonstrates a case that a source-text comparison would miss. The [review record](q107-review/README.md) explains the defect. These deliberate edits establish that specific regressions are detectable. They cannot exhaust the set of possible errors.
