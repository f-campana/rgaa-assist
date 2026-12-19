# M4 K2 privacy tests and mutation evidence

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
