# M4 outputs privacy design

> **Status, 2026-12-12: Codex HOLD** on revision 4 (`docs/m4/codex-review4-structure-and-privacy-2026-12-12.md`). Stopped under Q97: not revised; the next step is Fabien's.

> **Revision 4, 2026-12-12 (Q97).** Revised against Codex's third review (`docs/m4/codex-review3-privacy-design-2026-12-12.md`), with the report structure in `docs/m4/report-structure.md`. The slot map now comes from that structure, and the threat model is Fabien's stable-folder choice (Q97). Section 11 answers each finding. Earlier revisions are in git: 1 at `b690c2c`, 2 at `afda7f6`, 3 at `5d46aa5`.

**M3 orchestrator.** This is a design only: nothing is built, and the build waits for Fabien. It covers what M4 adds to the run folder (spec 12): `grid.csv`, `report.html` and `evidence/`. It extends the M3 privacy sweep (`docs/m3/privacy-design.md`, "M3 design" below). Anything that would need a spec change or a new product choice is listed in section 9 for Fabien and is not decided here.

Sources: spec 2, 7, 8.5, 8.7, 8.8, 11.1, 12, 14.1; Q70; the run schema (`src/schema/run.ts`, `src/schema/statements.ts`, `src/schema/common.ts`); the privacy harness (`tests/privacy/runner.ts`, `tests/privacy/search.ts`).

## 0. Terms and decisions

- **Untrusted text:** every string in `run.json` that the reporter renders, whatever its field. Page-derived text, sample text, and the `TextSchema` fields of the manifest and statements (ruleset id, version and source commit; tool, axe, Playwright and browser versions; OS; locale; `pagesExamined`) are all treated the same way. The schema doesn't constrain their characters, so the reporter doesn't rely on them being safe.
- **Constrained values:** values a schema regex or enum fixes: target, test, check and local ids (`common.ts`), statuses, reasons, warning codes and fixed kinds, integers, booleans. The reporter renders them through the same escaping as untrusted text anyway. "Constrained" only matters for CSV first characters, and even there the rule in 3.2 applies to every dynamic cell.
- **Fixed text:** strings in the tool's source, in English and French: statements' sentences, legend, labels, criterion titles.
- **Reporter:** the code that turns one `run.json` into one output. It is reached through `audit` (both formats, plus `evidence/`, in a fresh run folder) and through `report <run.json> --format html|csv [--lang en|fr]` (spec 11.1).
- **Slot:** an element of the report template that holds exactly one rendered value, marked with the fixed attribute `data-slot="<slot name>"`. Slots never nest. The slot map (section 5.1) lists every slot.

### 0.1 Fabien's decisions

| | Decision |
|---|---|
| D1(a), Q95 | `evidence/` is created empty. Under Q70 the reporter refuses a run with any `evidence[].file` or a non-empty evidence file list, and the report links no file. Nothing schedules screenshots to return; if files ever return, they need their own reviewed design first. |
| D2(a), Q95 | No script in the report. |
| D3(a), Q95 | Authenticated evidence is shown as in `run.json`, with a per-target notice that the saved session was loaded into the target's context. |
| D4(a), Q95 | Target URLs are text only. |
| D5(a), Q95 | Page ids are the grid's column headers. |
| (a), Q96 | No schema-valid run is rejected for its text, and the schema and spec stay unchanged. Every dynamic CSV cell that starts with `=`, `+`, `-`, `@`, tab or CR gets a leading `'`. |
| (b), Q96 | Each `--format` invocation writes only its own file. It refuses if that file already exists, leaves the other output alone, and refuses if `evidence/` exists and isn't empty. |
| (c), Q96 | Tests cover `--lang en` and `--lang fr`, including the fixed statement and legend cells. |

The only runs refused are those Q70 and D1(a) rule out (file references), runs that aren't schema-valid, and the output-state conditions of (b).

## 1. The boundary

**B1. One input.** The reporter reads one file: the `run.json` named by the caller, or the one `audit` just wrote. It reads no sample file, storage-state file, page, browser, network, environment value or temporary file. It validates `run.json` against the run schema and refuses an invalid one with a fixed message.

**B2. Fixed names in the run folder.** The reporter writes only `grid.csv` or `report.html` (one per invocation), creates `evidence/` if it is absent, and creates its own partial files (section 3.4). These go into the folder that holds the `run.json`. No path is built from `run.json` text.

**B3. No new content, at named places.** Every untrusted string in an output comes from `run.json` and is rendered in the slot the slot map names for it (or, in the CSV, the cell 2.2 names). Nothing is recomputed, un-masked, widened or moved to another target. The whole-document check (5.3) proves that nothing outside the slots holds anything but fixed text.

**B4. Inert.** No untrusted string becomes markup, an attribute value, a URL that loads, a style, a script or a CSV formula.

**B5. No contact.** Opening `report.html`, or following any link in it, contacts no host. The only links are fragment anchors, and the markup and CSS allowlist (3.1) has no resource-bearing construct.

## 2. Inventory

### 2.1 `report.html`

Each value is escaped as HTML text into its slot. The slot names are in the slot map (5.1).

| # | Content | Source in `run.json` | Rows |
|---|---|---|---|
| O1 | Evidence snippets | `observations[].evidence[].snippet` | R1, R2 |
| O2 | Locators, notes, fingerprints | `evidence[].locator`, `.note`, `observations[].fingerprint` | R1 |
| O3 | Requested and effective URLs, as text (D4a) | `targets[].requestedUrl`, `.effectiveUrl` | R3 |
| O4 | Step actions and errors | `targets[].steps[].action`, `.error` | R1 |
| O5 | Finding status, reason, completeness, `notRun`; reduced results' `reasons`, `notRun`, `complete` | `findings[]`, reduced results | R12 |
| O6 | The three statements: ruleset id and version, `pagesExamined`, `targetsExamined`, `testsDecided`, the review, not-tested and not-examined lists with their reasons, the fixed sentences | `statements` | R8, R12 |
| O7 | Sample warnings, every field: `code`, and per code `kind`, `service`, `process`, `step`, `page`, `randomPages`, `otherPages`, `required` (`run.ts:364`) | `sampleWarnings` | R12 |
| O8 | The sample: project, pages (ids, URLs, kinds, states), `services`, `processes`, `documents` (as text, not links), locators and step values | sanitised sample | R4 |
| O9 | Manifest: tool version; ruleset id, version and source commit; axe, Playwright and browser versions; OS; locale; start and end times | `manifest` | R12 |
| O10 | Redaction marks and counts | `[redacted]`, `evidence[].redactions` | R7 |
| O11 | Session notice per target: "The saved session was loaded into this target's context." (and its French text) | `targets[].sessionLoaded` | R11 |
| O12 | Anchors and ids | generated from criterion ids and array indexes | R6 |

Not shown in v1: check options and timeouts (section 9, F2).

### 2.2 `grid.csv`

| # | Cells | Source |
|---|---|---|
| O13 | The three statements, opening rows: fixed sentences, plus ruleset id and version, page ids, target ids, test ids, reasons, counts | `statements`, fixed |
| O14 | Legend | fixed |
| O15 | Criterion rows: id and French title | ruleset |
| O16 | Column headers: "Critères", "Éléments transverses", one page id per page (D5a) | fixed, sample page ids |
| O17 | Cells: C, NC, NA, NT | derived from statuses |

**Every cell whose value comes from `run.json`** (O13, O15, O16 and the page ids) gets the formula rule of 3.2. The grid holds no page-derived snippet, locator or URL.

### 2.3 Files, console, partial files

| # | Content | Section | Rows |
|---|---|---|---|
| O18 | `evidence/` | 3.3 | R5, R9 |
| O19 | Output names and the output-state rules of Q96 (b) | 3.4 | R5, R14 |
| O20 | Console messages and errors: fixed text and counts. The run path the caller gave is echoed only in the caller's own terminal output, never in an output file | 6 | R10, R13 |
| O21 | Partial files | 3.4 | R10 |

Not in M4: model rationales (M6). When M6 adds them, they are untrusted text and follow O1.

## 3. Rules per output

### 3.1 `report.html`

1. **One escaping function for HTML text.** No `run.json` string ever goes into an attribute: attributes hold fixed values and generated ids only. The template is static markup with slots.
2. **The markup allowlist.** Every element in the document is one of: `html`, `head`, `meta`, `title`, `style`, `body`, `header`, `nav`, `main`, `section`, `footer`, `h1` to `h4`, `p`, `ul`, `ol`, `li`, `dl`, `dt`, `dd`, `table`, `caption`, `thead`, `tbody`, `tr`, `th`, `td`, `pre`, `code`, `a`, `span`, `strong`, `em`, `abbr`.
   - Every attribute is one of: `lang`, `charset`, `http-equiv` and `content` (on the CSP `meta` only), `id`, `class`, `href` (a fragment `#…` naming an id in the document), `scope`, `colspan`, `rowspan`, `title` (fixed text only), `data-slot`, `data-i`, `aria-label` and `aria-describedby` (fixed or generated values only).
   - Nothing else: no `script`, `img`, `link`, `iframe`, `object`, `embed`, `svg`, `form`, `input`, `base`, no other `meta`, and no `on*` or `style` attributes.
3. **The CSS allowlist.** One `style` element with fixed rules. No at-rule except `@media` with print or width queries: no `@import`, `@font-face` or any other. No function (`url()`, `image-set()`, `attr()`, `var()`, `env()`) and no `content` property.
4. **CSP** as the first child of `head`: `default-src 'none'; style-src 'unsafe-inline'; img-src 'none'; font-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'`. It's a second layer: rules 2 and 3 hold without it.
5. **No script (D2a).**
6. **Language.** `--lang en|fr` sets `html[lang]` and every fixed string. Criterion titles are always in French, as published (spec 12).
7. **The self-audit (spec 12)** runs on a report built from a synthetic fixture run, never from a real site.

### 3.2 `grid.csv`

1. UTF-8 with a BOM. Every cell is quoted, and quotes are doubled (RFC 4180).
2. **Formula rule (Q96 a).** A cell whose value comes from `run.json` and starts with `=`, `+`, `-`, `@`, tab (U+0009) or CR (U+000D) is written with a leading `'`. Nothing else in the value changes. Fixed cells are tested not to start with these characters, in both languages.
3. No other rewriting: line feeds inside a value stay inside the quoted cell.

### 3.3 `evidence/`

- `audit` creates it empty, in the run folder it created.
- `report` creates it with `mkdir`. If `mkdir` fails because it exists, `report` checks it with `lstat`: it must be a directory, not a symlink, and empty. Otherwise `report` refuses (Q96 b).
- **Two reporters on one folder** (two formats, or the same one twice): whichever loses the `mkdir` race finds an empty directory and goes on. That's the intended outcome, since an empty `evidence/` is the state both want.
- **Order:** validate `run.json`, check the output name (Q96 b), create or check `evidence/`, then write and publish. A refusal at the second step writes nothing. A refusal at the third may leave an `evidence/` this run created, which is empty and is reported in the refusal message.
- The reporter never writes into it in v1.

### 3.4 Writing and publishing

**Threat model (Fabien, Q97).** The output folder is stable and controlled by the user during the run: no other process creates, replaces or removes entries in it while the reporter runs, except another rgaa-assist reporter on the same folder. Within that model the reporter guarantees the rules below. Outside it (another process swapping names mid-run) it guarantees nothing, and the design says so (section 6). The reporter still refuses names that **already** exist before it starts, such as a symlink, a file or a directory at an output name.

1. **Refuse an existing output (Q96 b).** If the output name exists as anything, refuse with a fixed message and write nothing.
2. **Create the partial file exclusively:** `.rgaa-assist-<output>-<pid>-<128-bit random hex>.partial`, created with `O_CREAT | O_EXCL`. If that name exists, the create fails, and the reporter tries one fresh random name, then refuses.
3. **Publish without overwriting:** write and `fsync` the partial file, then `link()` it to the output name. `link()` fails with `EEXIST` if a second reporter published first; this reporter then removes its own partial file and refuses.
4. **Ownership.** The reporter deletes only the partial file it created in this process, by the exact name it holds. It never deletes by pattern. A stale partial file left by a killed run is reported by the next run (count and fixed name pattern) and is never deleted.
5. **Publishing succeeded, cleanup failed.** If `link()` succeeded and unlinking the partial name fails, **the output is complete and published**: both names point to the same finished file. The command prints a fixed message saying the output was written and one temporary name could not be removed (with its name pattern), and **exits 0**. A failed cleanup doesn't make a written output a failure. The message lets the user remove the leftover name.
6. **Every other failure** (validation, refusal, write, `fsync`, `link()`) exits non-zero with a fixed message. The output name is untouched, and the reporter's own partial file is removed. If that removal fails too, the message reports the leftover name pattern.

## 4. Sessions (D3a)

- Each target with `sessionLoaded: true` carries the O11 notice next to its evidence and in the target list, including a target whose steps navigated to another address (M3 qx086).
- The report's opening section gives the number of such targets.
- `grid.csv` holds no evidence.

## 5. Harness and build acceptance

### 5.1 The slot map (build acceptance)

The slots follow the sections of `docs/m4/report-structure.md` and the chain in its section 1. Indexes are positions in the run file's arrays, so each slot names one value of one record. Slots never nest. A list field (such as `reasons` or `notRun`) has one slot per member. The map binds the build: the build writes it once as data (`src/report/slots.ts`), and the harness checks the rendered document against that data and against this table. A slot added or dropped without a design change fails acceptance.

| Section | Slots (`[i]` etc. are array positions) | Source |
|---|---|---|
| S1 | `s1-ruleset-id`, `s1-ruleset-version`, `s1-page[i]`, `s1-target[i]`, `s1-tests-decided`; `s1-review[i]-test`, `-target`, `-reason`; `s1-nottested[i]-test`, `-target`, `-reason`; `s1-notexamined[i]-target`, `-reason`; `s1-unverifiable[i]`; `s1-not` | `statements` |
| S3 | `s3-tool`, `s3-ruleset-id`, `s3-ruleset-version`, `s3-ruleset-commit`, `s3-axe`, `s3-playwright`, `s3-browser`, `s3-os`, `s3-locale`, `s3-start`, `s3-end` | `manifest` |
| S4 | `s4-project`; `s4-page[p]-id`, `-url`, `-kind[k]`; `s4-page[p]-state[q]-id`, `-step[s]-action`, `-locator`, `-value`; `s4-service[i]`; `s4-process[i]-id`, `-step[k]`; `s4-document[i]-<field>`; `s4-warning[w]-code`, `-kind`, `-service`, `-process`, `-step`, `-page`, `-random`, `-other`, `-required` | sanitised sample, `sampleWarnings` |
| S5 | `s5-target[t]-id`, `-requested-url`, `-effective-url`, `-vp-requested`, `-vp-applied`, `-established`, `-session`, `-step[s]-action`, `-step[s]-ok`, `-step[s]-error`, `-expect` | `targets[t]` |
| S6 | `s6-l3[r][c]-criterion`, `-page`, `-status`, `-reason[k]`, `-complete`, `-notrun[k]`, `-missing[k]`, `-pages[k]`; `s6-l2[r][c]-status`, `-reason[k]`, `-complete` | `reduced[r].criterionOnPageInProcess[c]` and the matching `criterionOnPage` |
| S7 | `s7-l1[r][c]-target`, `-status`, `-reason[k]`, `-complete`, `-notrun[k]`; `s7-f[f]-test`, `-status`, `-reason`, `-complete`, `-notrun[k]`; `s7-f[f]-o[o]-check`, `-outcome`, `-fingerprint`; `s7-f[f]-o[o]-e[e]-kind`, `-locator`, `-snippet`, `-note`, `-redactions` | level 1, `findings[f]`, `observations[o]` by id, `evidence[e]` |

**Placement follows the chain.** An S7 slot holds a value only under the (criterion, page, target, finding) path that section 1 of the structure gives for it. A fixture's expected placements are derived from its own `run.json` by that chain. So an observation's snippet expected under criterion 1.1 and found under 8.2 fails, because the slot's path differs, even though the value and the slot type match.

### 5.2 How rows run the reporter

- **Existing rows** run `audit` as today. Its run folder now holds `grid.csv`, `report.html` and `evidence/` as well.
- **New rows (R1 to R14)** write a synthetic, schema-valid `run.json`, built from stated values, into a fresh folder. They run `report <run.json> --format html` and `--format csv` with both `--lang` values, each into its own fresh folder because of Q96 (b).

### 5.3 Oracles

**(H1) Bytes, unchanged.** `searchTree` (`runner.ts:200`) reads every file in the run folder in raw, HTML, percent and JSON forms (`search.ts:37`). A withheld marker must be absent everywhere, as today.

**(H2) Decoded locations.** `report.html` is loaded in Chromium with JavaScript off and every request blocked, and its DOM is read into **non-overlapping locations**:
- one location per slot: the slot element's `textContent` (split text nodes inside the slot join; entities are decoded by the parser);
- **the remainder:** the body's text with every slot element removed, one location;
- each attribute value of each element, the `title`, every comment, and the `style` element's text: one location each.

Each character of the document's text belongs to exactly one location, because slots don't nest and the remainder excludes them.

**The text stream.** The body's text, in document order, forms one stream, and each character carries the location it belongs to. Attribute values, comments, the `title` and the `style` text are separate streams, so concatenation never joins text across them. Every occurrence of a marker in a stream is found once. Its location is the location of its first character.
- **An occurrence that lies inside one location** counts for that location.
- **An occurrence whose characters span two or more locations** is a failure for every marker, allowed or withheld. No legitimate rendering splits one value across slots.
- **A marker prefix** (`prefixOf`, `search.ts:26`) that appears in a stream outside the locations stated for that marker is a failure too. That catches a marker copied in pieces, as `qx083-` in one slot and the rest in the next.

`grid.csv` is parsed with a strict RFC 4180 reader. Each cell is a location.

1. **Placement (allowed markers).** Each row states an exact list of (marker, file, location, count), taken from its fixture and the slot map. The test fails on any extra occurrence, missing occurrence or wrong count.
2. **Withheld markers, decoded.** A withheld marker, and its prefix, must be absent from every stream. That catches a marker split across nodes, slots or entities, which H1's byte forms miss.
3. **Whole document.** The remainder must equal the template's fixed text for that language, which is derived from the template source with every slot emptied, never from a rendered output. Every attribute must be in the allowlist (3.1 rule 2) with a fixed or generated value.
4. **Existing control rows** (the 17 with `saved.kind` `text`) get no blanket permission. Until a row states its report placements, any occurrence of its marker in `report.html` or `grid.csv` fails it. The build adds each row's placements from its fixture and the slot map.

### 5.4 New rows (planned ids qx248 onward)

Every expectation comes from the row's fixture and the slot map, in both languages. **Every fixture `run.json` is valid under the run schema**, and the harness validates it before running the reporter. Markers and markup go only into fields whose schema allows any text: snippet, locator, note, fingerprint, step error, URLs, the sample's free-text fields and locators and step values, and the `TextSchema` fields of the manifest and statements (ruleset id and version, `pagesExamined`, versions, OS, locale). Constrained fields (ids, enums, step `action`, reasons, warning codes) get valid values at the edges of their patterns: the longest id, ids with `.`, `_` and `-`, every enum value.

| Row | Fixture | Exact expectation |
|---|---|---|
| R1 | Snippet, locator, note, fingerprint and step error, each with a marker inside `<img src=x onerror=…>`, `</code><script>…</script>` and `<a href="javascript:…">` | Each marker at exactly its slot, with the decoded text equal to the fixture string; no other location; the whole-document check passes |
| R2 | A snippet holding `<base href>`, `<meta http-equiv=refresh>`, `<link rel=stylesheet>` and `<style>@import</style>` | As R1. The `head` holds only the template's children |
| R3 | URLs `javascript:qx…` and `http://qx…/` | At the target's URL slots only. No attribute holds them |
| R4 | Markup and markers in every sample field of O8 | Each at its sample slot |
| R5 | `evidence[].file` set to `../outside`, `/abs`, `evidence/link` or `http://…`; `evidence/` as a symlink, a file, and a non-empty directory | Fixed refusal, exit 2. No file written or changed inside or outside the run folder (both listed before and after) |
| R6 | Any fixture run, both languages | Every element, attribute and CSS construct is in the 3.1 allowlists. The CSP is exact. Every `href` is a fragment naming an existing id |
| R7 | Redacted items with stated counts | Each `[redacted]` and count at its slot |
| R8 | Ruleset id and version and `pagesExamined` (the `TextSchema` cells) each starting with `=`, `+`, `-`, `@`, tab and CR; page and target ids at the edges of their patterns; ordinary values | The parsed CSV equals the cells stated from the fixture, both languages: dynamic cells starting with a formula character carry exactly one leading `'`, ordinary cells are unchanged, fixed cells match the source |
| R9 | Any fixture run | `evidence/` is an empty directory and not a link. No image signature anywhere (M3 4.10) |
| R10 | Injected failures: at write, at `fsync`, at `link()` (`EEXIST`), at the unlink of its own partial file; and a kill between write and link | Fixed messages. After a failure the reporter handled: no partial file, except after a failed unlink, where the count is reported. After a kill: the partial file remains; the next run reports it and deletes nothing it didn't create. An **unrelated file** named like a partial file (`.rgaa-assist-x.partial`, `.notes.partial-archive`) is never deleted |
| R11 | M3's qx083 to qx086 runs, re-rendered | The notice at exactly the targets with `sessionLoaded: true`, including `home/account` (qx086), and nowhere else. Withheld markers absent (H1, H2.2). qx083's allowed text at its stated slots |
| R12 | Findings, reduced results, every warning code with all its fields, manifest and statements set to stated values, including untrusted manifest and ruleset text holding markup and markers | Each at its slot as text |
| R13 | `report` with a run path that contains a marker | The marker only in the command's own fixed-form stdout or stderr line, never in an output file |
| R14 | `report --format html` with `report.html` existing (as a file, a symlink, a directory); with `grid.csv` existing; two reporters with the same format started together; two with different formats started together on a folder without `evidence/` | First: refusal, the existing entry unchanged. Second: `report.html` written, `grid.csv` untouched. Third: exactly one publishes, the other refuses, no partial file remains. Fourth: both publish, `evidence/` exists once, empty |
| R15 | Publishing succeeds and the unlink of the partial name is made to fail (test seam) | Exit 0, the fixed message naming the leftover pattern, the output complete and equal to a clean run's output |
| R16 | Fixtures for the chain: one observation linked by two findings, a process page whose level-3 result draws on another page, a criterion with several reasons | Each value at the slot of its chain path only, per section 5.1, and the grid letter per page as the structure gives it |

## 6. Limits

- **Escaping proves inertness, not secrecy.** The outputs show what `run.json` holds. M3 design 7 applies unchanged.
- **The report travels further** than `run.json`. Under D3(a) it shows the same evidence, with the notice.
- **The threat model is a stable folder (Q97).** If another process (not a reporter) changes the folder during a run, the reporter's guarantees don't hold. For example, a partial file swapped before `link()` could be published.
- **A killed reporter** can leave its partial file. It's reported on the next run, never deleted by pattern (3.4).
- **A path the caller gives** is echoed to the caller's own terminal.
- **The CSV `'` prefix** changes what a person reads in a cell that starts with a formula character. That is Fabien's decision (Q96 a). How a spreadsheet converts other values (dates) is a display matter.
- **CSP** is a second layer, and the allowlists hold without it.
- **The system-temp scan** sees only entries it can list and read.

## 7. Not covered by this design

These M4 gate items are part of the build (spec 12, 14.1):
- the three statements and the legend in every output, in both languages, proven by test;
- the self-audit producing no failed finding;
- the manual WCAG 2.2 AA review.

## 8. Build estimate (the build waits for Fabien)

| Piece | Points |
|---|---|
| Reporter privacy core: escaping, slot template and map, allowlists, CSP, formula rule, exclusive-create and link publishing, refusals | 4 to 6 |
| H2 decoded oracle and whole-document check, control-row placements, rows R1 to R14 in both languages | 7 to 10 |
| Codex review of the build, and corrections | 3 to 5 |
| **Privacy part of M4** | **14 to 21** |

## 9. For Fabien (not decided here)

- **F1. Where `report` writes.** This design assumes the folder holding the given `run.json`, as spec 12 lists both files in the run folder. Writing elsewhere (stdout, `--out`) would need its own rules for B2 and 3.4. **Recommended:** the run folder.
- **F2. Check options and timeouts in the report.** Not shown in v1. Showing them later is a new inventory row and slots.
- **F3. Regenerating a report.** Under Q96 (b), `report` refuses when its output exists, so regenerating needs the old file removed by hand. An `--overwrite` flag would need its own rules: what it may replace, and never a symlink. **Recommended:** none in v1.

## 10. Answers to Codex's re-review of revision 2

| # | Point | Answer |
|---|---|---|
| 1 | Cleanup could delete unrelated files; check-to-use gap | Deletion only by exact names created in the same process; stale partials reported, never deleted; exclusive create and `link()` without overwrite; threat model stated (3.4). R10 tests unrelated look-alike names |
| 2 | CSV formula rule misses schema-valid text; the page-id refusal narrowed the schema | Q96 (a): every dynamic cell gets the `'` rule, no schema-valid run is refused, the page-id refusal is dropped (0.1, 3.2). R8 covers every formula character in both languages |
| 3 | H2 counted text in every ancestor; split matches; withheld markers | Non-overlapping locations: slots, the remainder, attributes, comments, style (5.3). Split matches are caught by the decoded withheld check, including the concatenation |
| 4 | Slot map and whole-document check as build acceptance | The slot map is in this design (5.1) and binds the build. The whole-document check uses the template source (5.3 item 3) |
| 5 | Cleanup, prior partials, concurrency, cleanup failure | 3.4 items 2 to 5; R10 and R14 |
| 6 | R6 should enforce all permitted markup and CSS | Full allowlists of elements, attributes and CSS (3.1 rules 2 and 3); R6 checks them |
| 7 | Manifest and ruleset text are untrusted; warning fields missing | Every rendered string is untrusted text (0); O7 lists every warning field; O9 the manifest fields; R12 plants markup in them |
| 8 | New matters listed for Fabien | Schema compatibility: decided by Q96 (a). Per-format writes: Q96 (b), with F3 on regeneration. Language: Q96 (c). F1 and F2 remain open |
| 9 | Acceptance coverage | Unchanged from revision 2 (section 7, R11), plus both languages |

## 11. Answers to Codex's third review (revision 3)

| # | Finding | Answer |
|---|---|---|
| 1 | Filesystem claims too strong; publish then cleanup failure | Threat model narrowed to a stable, user-controlled folder (Q97, 3.4). Within it: exclusive create, `link()` without overwrite, deletion by owned name only. Publish-then-cleanup-failure exits 0 with a fixed message (3.4 item 5, R15) |
| 2 | Slot map can't hold reduced results and grid identity | Structure doc; slots per level and per list member with criterion and page identity (5.1 S6, S7) |
| 3 | Allowed markers split across locations | One text stream per kind; any occurrence spanning locations fails, for every marker; prefixes outside stated locations fail (5.3) |
| 4 | Fixtures not schema-valid | Every fixture validated; markers only in free-text fields; constrained fields at their edges (5.4, R1, R8) |
| 5 | `evidence/` creation race | `mkdir`, then on `EEXIST` an `lstat` and empty check; both reporters proceed; order of steps stated (3.3, R14) |
| 6 | Evidence not tied to criterion and finding | The chain in the structure doc, section 1; S7 slots by path; R16 |
