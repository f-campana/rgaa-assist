# M4 outputs privacy design

> **Status, 2026-12-12: second Codex HOLD** on revision 2 (`docs/m4/codex-rereview-privacy-design-2026-12-12.md`). Hard stop under Q95 and Q66 item 8: not revised; the next step is Fabien's.

> **Revision 2, 2026-12-12 (Q95).** Revised against all nine findings of Codex's HOLD on revision 1 (`docs/m4/codex-review-privacy-design-2026-12-12.md`). Fabien's choices D1(a) to D5(a) are now decisions (section 0.1). Section 9 gives the answer to each finding. Revision 1 is in git at `b690c2c`.

**M3 orchestrator.** This is a design only: nothing is built, and the build waits for Fabien. It covers what M4 adds to the run folder (spec 12): `grid.csv`, `report.html` and `evidence/`. It extends the M3 privacy sweep (`docs/m3/privacy-design.md`, "M3 design" below). Anything that would need a spec change or a new choice is listed in section 8 for Fabien and is not decided here.

Sources: spec 2 (claim boundary and the three statements), 7 (sample, `documents`), 8.5, 8.7, 8.8, 11.1 (the `report` command), 12 (outputs), 14.1 (the M4 row); Q70 (no screenshots in v1); the run schema (`src/schema/run.ts`, `src/schema/statements.ts`, `src/schema/common.ts`); the privacy harness (`tests/privacy/runner.ts`, `tests/privacy/search.ts`).

## 0. Terms and decisions

- **Page-derived text:** strings that came from an audited page: snippets, locators, notes, fingerprints, URLs, step errors. In `run.json` they have already passed the M3 guard and the sanitiser.
- **Sample text:** strings the sample's author wrote: project name, page ids, URLs, `documents`, locators and step values (spec 8.7 "stored as written"), as copied into `run.json`'s sanitised sample.
- **Constrained values:** ids checked by a schema regex (page, target, test, check ids: `src/schema/common.ts`), enums (statuses, reasons), counts and booleans.
- **Fixed text:** strings in the tool's source: statements' fixed sentences (`src/schema/statements.ts`), legend, criterion titles, labels.
- **Reporter:** the code that turns one `run.json` into `grid.csv`, `report.html` and `evidence/`. It is reached through `audit` (which writes the run folder) and through `report <run.json>` (spec 11.1).
- **Output location:** a pair (file, place). For `report.html`, a place is a named slot of the template: for example, "snippet of evidence item *i* of observation *o* on target *t*". For `grid.csv`, a place is a cell, given by its row and column.

### 0.1 Fabien's decisions (Q95)

| | Decision | What follows |
|---|---|---|
| D1(a) | `evidence/` is created, empty | Under Q70 no evidence item has a file. The reporter **refuses** a `run.json` with any `evidence[].file` or a non-empty evidence file list, and the report links no file. Nothing here schedules screenshots to return. If files ever return, they need their own reviewed containment and provenance design first. |
| D2(a) | No script in the report | No `<script>`, no inline handlers, no `javascript:`. The CSP forbids scripts. |
| D3(a) | Authenticated evidence is shown as in `run.json` | It comes with a per-target notice that the saved session was loaded into the target's context. |
| D4(a) | Target URLs are text only | No `href` or `src` holds a run or sample URL. |
| D5(a) | Page ids are the grid's column headers | They're constrained by the page-id regex. |

## 1. The boundary

**B1. One input.** The reporter reads one file: the `run.json` named by the caller (`report`) or just written (`audit`). It reads no sample file, storage-state file, page, browser, network, environment value or temporary file. Spec 8.8 already requires that rendering be deterministic from `run.json`.

**B2. One output folder, fixed names.** The reporter writes only into the folder that holds that `run.json`, and only these names: `grid.csv`, `report.html`, the directory `evidence/`, and its own temporary names (section 3.4). Nothing comes from run or sample text into a path. Before writing, it checks each target name with `lstat`. If the name exists as a symlink, or as anything other than a regular file (`evidence/`: an empty directory), the reporter refuses with a fixed message and writes nothing.

**B3. No new content.** Every page-derived or sample string in an output is a string from `run.json`, rendered at a location the design names (section 2). Nothing is recomputed, un-masked, widened or moved to another target. The harness checks this against each fixture's expected placements, not just "present somewhere in the input" (section 5).

**B4. Inert.** No string from `run.json` becomes markup, an attribute value, a URL that loads, a style, a script or a CSV formula.

**B5. No contact.** Opening `report.html`, or following any link in it, contacts no host. Under D1(a) and D4(a), the only links are fragment anchors within the report. Resource-bearing elements aren't used at all (section 3.1).

B1 and B2 close the routes from outside `run.json`. B3 to B5 govern what is done with what is inside it. They're separate properties, each with its own tests.

## 2. Inventory

Every value the outputs show, with its source and its rule. **C** is constrained, **F** fixed, **P** page-derived, **S** sample text. Test rows are in section 5.3.

### 2.1 `report.html`

| # | Content | Source in `run.json` | Kind | Rule | Rows |
|---|---|---|---|---|---|
| O1 | Evidence snippets | `observations[].evidence[].snippet` | P | Escaped text inside `<pre><code>` at its evidence slot | R1, R2 |
| O2 | Locators, notes, fingerprints | `evidence[].locator`, `.note`, `observations[].fingerprint` | P | Escaped text at its slot | R1 |
| O3 | Requested and effective URLs | `targets[].requestedUrl`, `.effectiveUrl` | P/S | Escaped text, never in `href` or `src` (D4a) | R3 |
| O4 | Step errors | `targets[].steps[].error` | P | Escaped text | R1 |
| O5 | Finding status, reason, completeness, `notRun` | `findings[]`, reduced results (`reasons`, `notRun`, `complete`) | C | Rendered through a fixed label table; a value outside the enum or regex is a reporter error | R12 |
| O6 | The three statements | `statements` | C/F | Ids and enums as O5; fixed sentences as written. `pagesExamined` is `TextSchema` in the schema, so the reporter also checks it against the page-id regex and refuses otherwise | R8, R12 |
| O7 | Sample warnings | `sampleWarnings` | C | Code, page id and fixed text | R12 |
| O8 | The sample: project, pages, states, `services`, `documents`, locators and step values | sanitised sample | S | Escaped text. `documents` are listed as work for the human (spec 12), as text only, not links | R4 |
| O9 | Manifest values shown (tool, ruleset, axe, Playwright and browser versions; times) | `manifest` | C/F | Escaped text. Check options and timeouts aren't shown in v1; showing them later needs an inventory row | R12 |
| O10 | Redaction marks and counts | `[redacted]`, `evidence[].redactions` | F/C | Shown as written. No recomputed or unmasked form | R7 |
| O11 | Session notice per target | `targets[].sessionLoaded` | C | Fixed text: "The saved session was loaded into this target's context." It doesn't claim the login worked | R11 |
| O12 | Anchors and ids | generated | F | From criterion ids and array indexes only, never from run or sample text | R6 |
| O13 | The report's own resources | none | F | Inline CSS only. No resource-bearing element. CSP in section 3.1 | R6 |

### 2.2 `grid.csv`

| # | Content | Source | Kind | Rule | Rows |
|---|---|---|---|---|---|
| O14 | The three statements, opening rows | `statements` | C/F | As O6. Every cell's first character is checked: `=`, `+`, `-`, `@`, tab or CR is a reporter error, not something to rewrite. Constrained values can't start with these (the ids' regexes start with a letter or digit, and enums are lowercase words), and the fixed sentences are tested not to | R8 |
| O15 | Legend | fixed | F | As O14 | R8 |
| O16 | Criterion rows: id, French title | ruleset ids and titles | C/F | As O14 | R8 |
| O17 | Column headers | page ids (D5a) | C | As O14 | R8 |
| O18 | Cells | C, NC, NA, NT | C | As O14 | R8 |

The grid holds no page-derived text and no URL. Every cell is quoted and quotes are doubled (RFC 4180).

### 2.3 Files, console and temporary files

| # | Content | Rule | Rows |
|---|---|---|---|
| O19 | `evidence/` | Created empty (D1a), after the `lstat` check (B2). The reporter refuses any run with a file reference (0.1) | R5, R9 |
| O20 | Output names and paths | Fixed names only (B2). Symlinks and non-regular files are refused | R5 |
| O21 | Console messages and errors | Fixed text with counts. The path the caller gave is echoed only in the caller's own terminal output, never written into an output file. That echo is the caller's own input: a secret placed in a path is shown back to them, and the design says so (section 6) | R10, R13 |
| O22 | Temporary and partial files | Section 3.4 | R10 |

Not in M4: model rationales (`ModelSuggestion.rationale`, M6). When M6 adds them, they are P and follow O1.

## 3. Rules per output

### 3.1 `report.html`

1. **One escaping module, two functions:** HTML text, and HTML attribute value (used only for generated ids and fixed values). No other code inserts a `run.json` string. The template is static markup with named slots, and each slot names its source field. That list is what the oracle checks (section 5).
2. **Text, never markup.** Snippets go inside `<pre><code>`, escaped. No highlighting that parses them.
3. **No run or sample string in any attribute.** Attributes hold fixed values and generated ids only. Links are fragment anchors (`href="#c-1-1"`) built from criterion ids.
4. **No script (D2a). No resource-bearing element:** no `img`, `picture`, `source`, `video`, `audio`, `iframe`, `frame`, `object`, `embed`, `link`, `svg` `image` or `use`, no CSS `url()`, `@import` or `@font-face`.
5. **CSP**, as the first child of `head`: `default-src 'none'; style-src 'unsafe-inline'; img-src 'none'; font-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'`. Rule 4 doesn't depend on it. The CSP is a second layer for viewers that honour it.
6. **The self-audit (spec 12)** runs on a report built from a synthetic fixture run, never from a real site, so its own `run.json` holds no audited-site evidence.

### 3.2 `grid.csv`

UTF-8 with a BOM. Every cell quoted, quotes doubled. The content rules are in section 2.2. The BOM is a format choice, not a privacy rule.

### 3.3 `evidence/`

Created empty (D1a). The reporter never writes into it in v1. Its refusal rule covers any `run.json` that carries a file reference: it's an error, not something to sanitise.

### 3.4 Writing, failure and cleanup

1. Each output is written to `.<name>.partial-<random>` in the run folder, flushed, then renamed onto its name. Nothing goes to system temp.
2. On a write or rename error, the reporter removes its partial file and exits with a fixed message.
3. **A crash between write and rename** (the process killed) can leave one `.<name>.partial-*` file in the run folder. It holds only `run.json` content in rendered form, it sits beside `run.json` in the same folder, and the next reporter run on that folder removes every `.*.partial-*` entry before writing. **These are the only files allowed to remain**, and the design states it (section 6).
4. The reporter never deletes anything outside those names.

## 4. Sessions (D3a)

- Each target with `sessionLoaded: true` carries the O11 notice next to its evidence and in the target list. That includes a target whose steps navigated to another address (M3 qx086).
- The report's opening section gives the number of such targets.
- The evidence itself is shown as in `run.json`.
- `grid.csv` holds no evidence, so it needs nothing more than the legend.

## 5. Harness

### 5.1 How rows run the reporter

- **Existing rows** run `audit` as today. Once `audit` writes the M4 outputs, the run folder they search holds `grid.csv`, `report.html` and `evidence/` too.
- **New rows (R1 to R13)** write a synthetic `run.json`, built in the fixture from stated values, into a fresh folder. They run `rgaa-assist report <run.json> --format html` and `--format csv` as a child process, as the runner does today. Nothing comes from a browser, so the expected values are exactly the fixture's.

### 5.2 Two oracles

**(H1) Absence: the byte search, unchanged.** `searchTree` (`runner.ts:200`) already reads every file under the run folder in raw, HTML, percent and JSON forms (`search.ts:37`). A marker a row withholds must be absent from every new file. Absence in every form is a sound check, so the byte search stays as it is for this.

**(H2) Placement: a parsed oracle.** Codex is right that the byte search can't tell report text from an attribute: for a plain marker, the raw and HTML-text forms are the same bytes. So placement is checked separately:
- `report.html` is loaded in Chromium with JavaScript off and every request blocked. The DOM is walked.
  - Each element's text is the concatenation of its text descendants, so text split across nodes is still found. Entities are decoded by the parser.
  - Every attribute value, comment, `style` and `script` content, and the `head` are collected as their own locations.
- `grid.csv` is parsed with a strict RFC 4180 reader into cells.
- For each marker, the oracle lists every occurrence as (file, location, count). The row states its expectation as an exact list of (marker, file, location, count). The test fails on any extra occurrence, any missing one and any wrong count.
  - So a marker copied to the wrong target, or into an attribute, fails, because its location differs.
  - A marker shown twice fails, because its count differs.
- **Existing control rows** (17 rows whose `saved.kind` is `text`) get no blanket permission. Until a control row states its report placements, any occurrence of its marker in `report.html` or `grid.csv` fails it. The M4 build adds each row's placements from its fixture: the check, the target and the slot its plain value is rendered in, and the count.

### 5.3 New rows (planned ids qx248 onward)

Every expected value comes from the row's own fixture `run.json` and the template's slot list. None comes from an earlier output.

| Row | Fixture | Exact expectation |
|---|---|---|
| R1 | Snippet, locator, note, fingerprint and step error, each holding a marker inside `<img src=x onerror=…>`, `</code><script>…</script>` and `<a href="javascript:…">` | Each marker at exactly its slot (H2), with the decoded text equal to the fixture string. No element, attribute or script was created from it: the element count of each slot equals the template's |
| R2 | A snippet holding `<base href>`, `<meta http-equiv=refresh>`, `<link rel=stylesheet>` and `<style>@import</style>` | As R1. The `head` holds only the template's children |
| R3 | `requestedUrl` and `effectiveUrl` as `javascript:qx…` and `http://qx…/` | Text at the URL slots of that target only. No attribute holds them |
| R4 | A sample with markup in project, page and document fields, and in locators and step values | Each at its sample slot, as text |
| R5 | `evidence[].file` set to `../outside`, `/abs`, `evidence/link` and `http://…`; and, as separate cases, `grid.csv`, `report.html` and `evidence/` existing as symlinks to a folder outside the run | Each case: a fixed refusal message, exit 2, and no file written or changed inside or outside the run folder (both folders listed before and after) |
| R6 | Any fixture run | The `head` starts with exactly the CSP of 3.1. There are no resource-bearing elements, no `script` and no `on*` attributes. Every `href` starts with `#` and names an existing id |
| R7 | Redacted items with stated counts | Each `[redacted]` and each count at its slot, as in the fixture |
| R8 | A full statements block (pages, targets, tests, reasons) and page ids at the regex's edges | The CSV parsed cell by cell equals the cells stated from the fixture: statements, legend, criterion rows, headers, letters. No cell starts with a formula character. A `pagesExamined` value that isn't a page id: refused with a fixed message |
| R9 | Any fixture run | `evidence/` exists, is a directory and not a link, and is empty. No image signature anywhere (the M3 4.10 scan) |
| R10 | Failures injected at write, at rename, and a kill between them (through a test seam), and a truncated `run.json` | Fixed messages. After a failed write or rename: no partial file. After a kill: exactly one `.*.partial-*` file, removed by the next run. The system temp listing shows no new entry the scan can enumerate (the scan only sees what it can list and read, and the row says so) |
| R11 | M3's qx083 to qx086 runs, re-rendered | The notice at exactly the targets with `sessionLoaded: true`, including `home/account` (qx086), and nowhere else. Each row's withheld markers absent everywhere (H1). qx083's allowed ordinary text at its stated slots only |
| R12 | A run whose findings, reduced results, reasons, `notRun`, warnings and manifest are set to stated values, plus one out-of-enum reason | The labels at their slots. The out-of-enum value is refused with a fixed message |
| R13 | `report` called with a run path containing a marker | The marker appears only in the command's own stdout or stderr line of fixed form, never in any output file |

## 6. Limits

- **Escaping proves inertness, not secrecy.** The outputs show what `run.json` holds. Whatever M3's guard let through, they show too. This design adds no redaction, and M3 design 7 applies unchanged.
- **The report travels further** than `run.json`. Under D3(a) it shows the same sanitised evidence, authenticated targets included, with the notice. The design doesn't make the report safer to share than `run.json`.
- **A killed reporter** can leave one `.*.partial-*` file beside `run.json` until the next run (3.4).
- **A path the caller gives** is echoed to the caller's own terminal (O21).
- **Spreadsheets vary.** Quoting and the first-character rule stop formula injection in the cells the tool writes. How a spreadsheet converts values on opening (`1.10` as a date, say) is a display issue, not privacy.
- **CSP** is a second layer. Rules 3.1.3 and 3.1.4 hold without it.
- **The system-temp check** sees only entries it can list and read.

## 7. Not covered by this design

These are M4 gate items (spec 12, 14.1). They're part of the build, and this design doesn't replace them:
- the three statements and the legend in every output, proven by test;
- the report's self-audit producing no failed finding;
- the manual WCAG 2.2 AA review of the report.

## 8. For Fabien (not decided here)

- **F1. Where `report` writes.** Spec 11.1 gives `report <run.json> --format html|csv`, and spec 12 puts both files in the run folder. This design assumes `report` writes into the folder holding the given `run.json`. If Fabien wants `report` to write elsewhere (stdout, or `--out`), B2 and R5 need that destination's own rules. **Recommended:** the run folder, as assumed.
- **F2. Check options and timeouts in the report.** Not shown in v1 (O9). Showing them later is a new inventory row.

No other finding needed a spec change or a new choice.

## 9. Answers to Codex's review of revision 1

| # | Finding | Answer |
|---|---|---|
| 1 | Evidence paths not contained | D1(a) plus a refusal: any file reference is an error (0.1, 3.3); fixed output names with an `lstat` check against symlinks (B2); R5 covers traversal, absolute, symlink and URL cases. Generated file names dropped: no file is written in v1 |
| 2 | The grid has dynamic text | Inventoried (O14 to O18). The statements' dynamic values are constrained ids and enums (`statements.ts`); `pagesExamined` is checked against the page-id regex; first characters are checked, not rewritten; R8 compares the whole CSV cell by cell |
| 3 | The byte search can't place markers | H1 keeps the byte search for absence only. H2 is a parsed oracle with exact (marker, file, location, count) lists. Control rows get no blanket permission (5.2). Reporter invocation defined (5.1) |
| 4 | "Nothing new" not testable as worded | B3 restated as placement. Each row states expected values and slots from its fixture, including omission and multiplicity (5.2, 5.3); R7 restated |
| 5 | Failure and temp incomplete | Residual files named (3.4); write, rename and kill injected separately (R10); the temp scan's reach stated (6) |
| 6 | No-contact too broad | No resource-bearing elements, `img-src 'none'` (3.1); B5 covers opening and clicking, true under D4(a); R6 tests the markup and the exact CSP |
| 7 | Inventory incomplete | Added: finding reasons, `notRun`, reduced results (O5), statements (O6), warnings (O7), the whole sample and `documents` (O8), manifest (O9), output names (O20), the caller's path (O21). O11 says "saved session was loaded" |
| 8 | Options pre-decided | They're now Fabien's decisions (Q95, 0.1). What remains open is in 8 |
| 9 | Acceptance coverage incomplete | Section 7 keeps the M4 gate items apart. R11 has fixture-specific expectations for both session cases, `home/account` included |

## 10. Build estimate (the build waits for Fabien)

| Piece | Points |
|---|---|
| Reporter privacy core: escaping module, slot template, CSP, `lstat` and refusal rules, partial-file handling | 3 to 5 |
| H2 parsed oracle, placements for the 17 control rows, rows R1 to R13 | 6 to 9 |
| Codex review of the build, and corrections | 3 to 5 |
| **Privacy part of M4** | **12 to 19** |

That's above the 10 points the gate report proposed for M4's privacy rows: H2 and the control-row placements are new work. The reporters themselves are M4's build and aren't counted here.
