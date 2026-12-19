# M4 outputs privacy design

> **Revision 7.3, 2026-12-19 (Q107).** [Report structure 4.3](report-structure.md#3-reporthtml-reading-order) revises the offline presentation. The placement rules below replace the original S1–S7 reading order and its block header duplicates. Previous review answers remain as history.

> **Revision 7.2, 2026-12-19 (Q104).** CSV corrections to revision 7.1 under the same stable-folder assumption. See report structure 4.2 and spec 11.1.

> **Status, 2026-12-12: Codex GO WITH CHANGES** on revision 7 (`docs/m4/codex-review7-structure-and-privacy-2026-12-12.md`). Its doc-only changes are made below as revision 7.1 (section 15). Stopped under Q100; the build waits for Fabien.

> **Revision 7, 2026-12-12 (Q100).** Revised against Codex's review 6 (`docs/m4/codex-review6-structure-and-privacy-2026-12-12.md`), with revision 4 of `docs/m4/report-structure.md` (consistency rules C7 and C8, S7 page and missing-step slots, the block rule). Re-read end to end for consistency between the rules, the slot map and the rows. Section 14 answers every point of review 6. Revision 6 is in git at `1a6a9a7`.

> **Revision 6, 2026-12-12 (Q99).** Revised against Codex's review 5 (`docs/m4/codex-review5-structure-and-privacy-2026-12-12.md`), with revision 3 of `docs/m4/report-structure.md` and Fabien's Q99 decisions (G1 to G9 accepted, G7 widened). Section 13 answers every point of review 5. Revision 5 is in git at `0f4cd35`.

> **Revision 5, 2026-12-12 (Q98).** Revised against Codex's review 4 (`docs/m4/codex-review4-structure-and-privacy-2026-12-12.md`), with revision 2 of `docs/m4/report-structure.md` and Fabien's Q98 choice of a bundled criteria catalogue. Section 12 answers every point of review 4. Earlier revisions are in git: 1 at `b690c2c`, 2 at `afda7f6`, 3 at `5d46aa5`, 4 at `191be7f`.

**M3 orchestrator, revised by the M4 orchestrator.** See `docs/m4-status.md` for current implementation coverage. It covers what M4 adds to the run folder (spec 12): `grid.csv`, `report.html` and `evidence/`. It extends the M3 privacy sweep (`docs/m3/privacy-design.md`, "M3 design" below). Anything that would need a spec change or a new product choice is listed in section 9 for Fabien and is not decided here.

Sources: spec 2, 7, 8.5, 8.7, 8.8, 11.1, 12, 14.1; Q70; the run schema (`src/schema/run.ts`, `src/schema/statements.ts`, `src/schema/common.ts`); the privacy harness (`tests/privacy/runner.ts`, `tests/privacy/search.ts`).

## 0. Terms and decisions

- **Untrusted text:** every string in `run.json` that the reporter renders, whatever its field. Page-derived text, sample text, and the `TextSchema` fields of the manifest and statements (ruleset id, version and source commit; tool, axe, Playwright and browser versions; OS; locale; `pagesExamined`) are all treated the same way. The schema doesn't constrain their characters, so the reporter doesn't rely on them being safe.
- **Constrained values:** values a schema regex or enum fixes: target, test, check and local ids (`common.ts`), statuses, reasons, warning codes and fixed kinds, integers, booleans. The reporter renders them through the same escaping as untrusted text anyway. "Constrained" only matters for CSV first characters, and even there the rule in 3.2 applies to every dynamic cell.
- **Fixed text:** strings in the tool's source, in English and French: statements' sentences, legend, labels, reason labels.
- **Catalogue text:** the theme names, criterion ids, test ids, French titles and French task questions of the bundled criteria catalogue (Q98; structure section 0). Public RGAA text in the tool's source, never page content. It is still escaped like untrusted text, placed only in its own slots and cells, and its CSV cells follow the formula rule (3.2).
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
| (a), Q96 as amended by Q104 | The reporter accepts arbitrary well-formed Unicode. It rejects unpaired surrogates in parsed JSON keys or string values before schema validation, with exit 2 and a fixed message. The saved schema is unchanged. Every dynamic CSV cell that starts with `=`, `+`, `-`, `@`, tab or CR gets a leading `'`. |
| (b), Q96 | Each `--format` invocation writes only its own file. It refuses if that file already exists, leaves the other output alone, and refuses if `evidence/` exists and isn't empty. |
| (c), Q96 | Tests cover `--lang en` and `--lang fr`, including the fixed statement and legend cells. |
| Q99 | Structure options G1 to G9 accepted as recommended (structure section 6). G7 widened: the reporter refuses, fixed message, exit 2, nothing written, any run the catalogue can't place and any run whose records don't reference each other consistently (structure section 0, C1 to C6, extended to C1 to C8 under Q100). This narrows Q96 (a) for those runs only. G8 (a): no `storageState` path in any output. G9 (b): no `fill` value in any output. |
| Q98 | The reporter reads `run.json` and a fixed, versioned criteria catalogue bundled with the tool, which must match the run's ruleset id and version; on a mismatch it refuses. The run format does not change. |

Input and output refusals cover malformed input (including Q104), runs that Q70 and D1(a) rule out (file references), runs that aren't schema-valid, runs whose ruleset doesn't match the catalogue (Q98), runs that fail a consistency rule C1 to C8 (Q99, Q100), and the output-state conditions of (b). A declared process step that isn't a sample page is not refused (structure section 0, P1).

## 1. The boundary

**B1. Two inputs (Q98).** The reporter reads one file, the `run.json` named by the caller or the one `audit` just wrote, and the bundled criteria catalogue, which is part of the tool: only the vendored `criteres.json`, through a narrow reader that checks its recorded sha256 and opens no other file (not `loadOfficialData()`, which also reads the glossary and methodologies; structure section 0). It reads no sample file, storage-state file, page, browser, network, environment value or temporary file, and no catalogue from anywhere but the tool itself. The CLI defers audit-only data loading until the corresponding command runs. The reporter first decodes UTF-8 strictly, parses JSON and checks the resulting strings for unpaired surrogates. A valid surrogate pair or literal U+FFFD is allowed. It validates `run.json` against the run schema and refuses an invalid one with a fixed message. It then checks the catalogue match and the consistency rules C1 to C8 (structure section 0, Q99, Q100) and refuses a failure with a fixed message that names the rule and quotes no `run.json` text, exit 2, before any output-state step (3.3, 3.4).

**B2. Fixed names in the run folder.** The reporter writes only `grid.csv` or `report.html` (one per invocation), creates `evidence/` if it is absent, and creates its own partial files (section 3.4). Resolve the existing input file once using native filesystem semantics, following symlinks in path order, including a final symlink. Read that file and use its resolved parent throughout output checks, temporary name counting, creation, publication and cleanup. Resolving `..` lexically before following a symlink can select the wrong folder. Echo only the original spelling in the caller's success message. No path is built from `run.json` text.

**B3. No new content, at named places.** Every untrusted string in an output comes from `run.json`, every catalogue string from the catalogue, and each is rendered in the slot the slot map names for it (or, in the CSV, the cell 2.2 names). Nothing is recomputed, un-masked, widened or moved to another target. The whole-document check (5.3) proves that nothing outside the slots holds anything but fixed text.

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
| O8 | The sample: every field in the S4 inventory of the structure (section 3), including `press` key and locator, `setViewport` width and height, page `service`, `authenticated` and `expect`, state `expect`, `capture`, `model`, `viewport`, `absentKinds`, `safeQueryParams`; `documents` as text, not links. `session.storageState` and `fill` values replaced by fixed text, never shown (Q99, G8 a, G9 b) | sanitised sample | R4 |
| O9 | Manifest: tool version; ruleset id, version and source commit; axe, Playwright and browser versions; OS; locale; start and end times | `manifest` | R12 |
| O10 | Redaction marks and counts | `[redacted]`, `evidence[].redactions` | R7 |
| O11 | Session notice per target: "The saved session was loaded into this target's context." (and its French text) | `targets[].sessionLoaded` | R11 |
| O12 | Anchors and ids | generated from array indexes only (never from `run.json` text) | R6 |
| O22 | Theme names, criterion ids and titles, test ids, official question lines | catalogue (Q98, Q107) | R19 |
| O23 | Source references, page numbers, differences and counts at the positions in section 5.1 | sample, execution, statements, eligible findings and saved results | R6, R16, R20, R21 |

Not shown in v1: check options and timeouts (section 9, F2).

### 2.2 `grid.csv`

| # | Cells | Source |
|---|---|---|
| O13 | The three statements in full, opening rows (structure section 2): ruleset id and version, every `pagesExamined` and `targetsExamined` value, `testsDecided`, every test for review and not tested (test, target, reason, fixed reason label), every target not examined (target, reason, label), "None" rows, the four fixed sentences, "what this is not" | `statements`, fixed |
| O14 | Legend | fixed |
| O15 | Criterion rows: id and French title | catalogue (Q98) |
| O16 | Column headers: "Critères", "Éléments transverses", one page id per page (D5a) | fixed, sample page ids |
| O17 | Cells: C, NC, NA, NT | derived from statuses |

**Every cell whose value comes from `run.json` or the catalogue** (O13's values, O15, O16's page ids) gets the formula rule of 3.2. The grid holds no page-derived snippet, locator or URL.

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

**K2 display convention, 2026-12-19.** HTML parsing drops or substitutes U+0000, even when written as a numeric character reference. To preserve the distinction from literal U+FFFD and visible text, the renderer uses `␀0` for U+0000 and `␀␀` for a literal U+2400 in dynamic text. The legend explains this in both languages. A carriage return uses `&#13;` so decoding preserves CR, LF and CRLF separately. The decoded text checks use these display forms. JSON and CSV keep the original valid text. Q104 still rejects unpaired surrogates.

1. **One escaping function for HTML text.** No `run.json` string ever goes into an attribute: attributes hold fixed values and generated ids only. The template is static markup with slots.
2. **The markup allowlist.** Every element in the document is one of: `html`, `head`, `meta`, `title`, `style`, `body`, `header`, `nav`, `main`, `section`, `footer`, `h1` to `h4`, `p`, `ul`, `ol`, `li`, `dl`, `dt`, `dd`, `table`, `caption`, `thead`, `tbody`, `tr`, `th`, `td`, `pre`, `code`, `a`, `span`, `strong`, `em`, `abbr`, `details`, `summary`. Disclosures start closed. Each has one first-child summary. Only `id` and `class` are permitted on these two tags.
   - Every attribute is one of: `lang`, `charset`, `http-equiv` on the CSP only, `name` on the viewport only, `content` on those two `meta` elements only, `id`, `class`, `href` (a fragment `#…` naming an id in the document), `scope`, `colspan`, `rowspan`, `title` (fixed text only), `data-slot`, `data-i`, `aria-label` and `aria-describedby` (fixed or generated values only).
   - The head starts with the exact CSP, then `<meta charset="utf-8">` and `<meta name="viewport" content="width=device-width">`, followed by the fixed localised title and stylesheet.
   - Nothing else: no `script`, `img`, `link`, `iframe`, `object`, `embed`, `svg`, `form`, `input`, `base`, no other `meta`, and no `on*` or `style` attributes.
3. **The CSS allowlist.** One `style` element with fixed rules. No at-rule except `@media` with print or width queries: no `@import`, `@font-face` or any other. No function (`url()`, `image-set()`, `attr()`, `var()`, `env()`) and no `content` property.
4. **CSP** as the first child of `head`: `default-src 'none'; style-src 'unsafe-inline'; img-src 'none'; font-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'`. It's a second layer: rules 2 and 3 hold without it.
5. **No script (D2a).**
6. **Language.** The report language (`--lang`, else `sample.project.reportLanguage`, default `en`; G2 a, Q99) sets `html[lang]` and every fixed string. Criterion titles, theme names and task questions use the published French text (spec 12).
7. **The self-audit (spec 12)** runs on a report built from a synthetic fixture run, never from a real site.

### 3.2 `grid.csv`

1. UTF-8 with a BOM. Every cell is quoted, and quotes are doubled (RFC 4180).
2. **Formula rule (Q96 a).** A cell whose value comes from `run.json` or the catalogue and starts with `=`, `+`, `-`, `@`, tab (U+0009) or CR (U+000D) is written with a leading `'`. Nothing else in the value changes. Fixed cells are tested not to start with these characters, in both languages.
3. No other rewriting: line feeds inside a value stay inside the quoted cell.

### 3.3 `evidence/`

- `audit` creates it empty, in the run folder it created.
- `report` creates it with `mkdir`. If `mkdir` fails because it exists, `report` checks it with `lstat`: it must be a directory, not a symlink, and empty. Otherwise `report` refuses (Q96 b).
- **Two reporters on one folder** (two formats, or the same one twice): whichever loses the `mkdir` race finds an empty directory and goes on. That's the intended outcome, since an empty `evidence/` is the state both want.
- **Order, five steps:** (1) validate `run.json`; (2) check the catalogue match (Q98) and the consistency rules C1 to C8 (Q99, Q100); (3) check the output name (Q96 b); (4) create or check `evidence/`; (5) write and publish. A refusal at steps 1 to 3 writes nothing. A refusal at step 4 (an `evidence/` that is a symlink, a file or not empty) creates nothing either, since `mkdir` failed. A failure at step 5 may leave an `evidence/` that step 4 of this run created; it is empty, and the failure message reports it.
- The reporter never writes into it in v1.

### 3.4 Writing and publishing

**Threat model (Fabien, Q97).** The output folder is stable and controlled by the user during the run: no other process creates, replaces or removes entries in it while the reporter runs, except another rgaa-assist reporter on the same folder. Within that model the reporter guarantees the rules below. Outside it (another process swapping names mid-run) it guarantees nothing, and the design says so (section 6). The reporter still refuses names that **already** exist before it starts, such as a symlink, a file or a directory at an output name.

1. **Refuse an existing output (Q96 b).** If the output name exists as anything, refuse with a fixed message and write nothing.
2. **Create the partial file exclusively:** `.rgaa-assist-<output>-<pid>-<128-bit random hex>.partial`, created with `O_CREAT | O_EXCL`. If that name exists, the create fails, and the reporter tries one fresh random name, then refuses.
3. **Publish without overwriting:** write and `fsync` the partial file, then `link()` it to the output name. `link()` fails with `EEXIST` if another reporter published first; this reporter then removes its own partial file and refuses with a fixed message saying that the output already exists. **It does not touch the output name, which now belongs to the winner.** Its own output was not published.
4. **Ownership.** The reporter deletes only the partial file it created in this process, by the exact name it holds. It never deletes by pattern. After input validation and consistency checks, report the count and fixed pattern of any matching temporary names for both formats, including on an existing-output or unusable-evidence refusal. A match may belong to a live reporter. Never read or remove it. This covers a kill either side of publication.
5. **Publishing succeeded, cleanup failed.** If `link()` succeeded and unlinking the partial name fails, **the output is complete and published**: both names point to the same finished file. The command prints a fixed message saying the output was written and one temporary name could not be removed (with its name pattern), and **exits 0**. A failed cleanup doesn't make a written output a failure. The message lets the user remove the leftover name.
6. **Other failures.** A specified refusal exits 2. Operational output errors exit 4, including failure to generate a name or a write that makes no progress. The message is fixed, and the reporter's own partial file, if any, is removed; if that removal fails too, the message reports the leftover name pattern.
   - **What this reporter guarantees, in terms of its own actions (review 5, point 3):** on any failure it has not created, written, renamed or removed the output name. It acted only on its own partial file and, at step 4, on `evidence/`. The message says that this reporter published nothing; with `EEXIST` it also says the output already exists.
   - **What it doesn't claim:** whether the output name exists afterwards. Another permitted reporter (Q97) may have published it at any moment, whatever this reporter's own error was, and that output is the other reporter's, complete under item 3. With no concurrent reporter, which is the case a test can control, the output name is absent after a failure before `link()` succeeded.

## 4. Sessions (D3a)

- Each target with `sessionLoaded: true` carries the O11 notice next to its evidence and in the target list, including a target whose steps navigated to another address (M3 qx086).
- The opening sample indicates the number when positive. Scope always states the count, including zero. The execution, page sheet, eligible target block and each separately displayed failed state retain the notice. This follows the saved session flag, even after navigation.
- `grid.csv` holds no evidence.

## 5. Harness and build acceptance

### 5.1 The slot map (build acceptance)

The slots follow the sections of `docs/m4/report-structure.md` (revision 4.3) and the chain in its section 1. Indexes are positions in the run file's arrays (or, for `[i]` in S6, in the catalogue's official order), so each slot names one value of one record. Slots never nest. A list field (such as `reasons` or `notRun`) has one slot per member. The map binds the build: the build writes it once as data (`src/report/slots.ts`), and the harness checks the rendered document against that data and against this table. A slot added or dropped without a design change fails acceptance.

| Section | Slots (`[i]` etc. are array positions) | Source |
|---|---|---|
| S0 | `s0-name`, `s0-date`, `s0-version`, `s0-f[f]-target` | Project name, first ten characters of start time, covered ruleset version and target of a displayed failed finding |
| Overview | `ux-pages`, `ux-targets`, `ux-fail-groups` (when positive), `ux-reviewed`, `ux-not-run`, `ux-unreached`, `ux-missing`, `ux-paper` | Distinct covered page and target ids, failure groups, review entries, untested entries, unreached-list rows, distinct outside steps and documents |
| S1 | `s1-ruleset-id`, `s1-ruleset-version`, `s1-page[i]`, `s1-target[i]`, `s1-tests-decided`; `s1-review[i]-test`, `-target`, `-reason`; `s1-nottested[i]-test`, `-target`, `-reason`; `s1-notexamined[i]-target`, `-reason` | `statements`. For each task list emit the reason at its first original occurrence per group and target at its first original occurrence in that group. Every task retains its own test slot. |
| Question | `s1-review[i]-line[l]-part[k]`, `s1-nottested[i]-line[l]-part[k]` | Official line `l` of that task's test, after G5. Split at backticks, keep nonempty segments at their original indices and wrap odd ones in `code`. |
| S3 | `s3-tool`; `s3-ruleset[m]-id`, `-version`, `-commit`; `s3-axe`, `s3-playwright`, `s3-browser`, `s3-os`, `s3-locale`, `s3-start`, `s3-end` | `manifest` |
| S4 | `s4-project-name`, `-ruleset`, `-regime`, `-language`; `s4-model-enabled`, `-allow-auth`, `-provider`, `-model`;  `s4-viewport-w`, `-h`; `s4-absent[i]`; `s4-service[i]-id`, `-name`; `s4-process[i]-id`, `-name`, `-step[k]`; `s4-document[i]-url`, `-service`; `s4-page[p]-id`, `-url`, `-kind[k]`, `-service`, `-auth`, `-expect-visible`, `-expect-url`, `-capture-screenshots`, `-capture-mask[k]`; `s4-page[p]-state[q]-id`, `-expect-visible`, `-expect-url`; per step `s4-page[p]-state[q]-step[s]-action`, then by action `-url` (navigate), `-locator` (click, fill, press), `-key` (press), `-w`, `-h` (setViewport); `s4-safeparam[i]`; `s4-warning[w]-code`, `-kind`, `-service`, `-process`, `-step`, `-page`, `-random`, `-other`, `-required` | sanitised sample, `sampleWarnings` |
| S5 | `s5-target[t]-id`, `-requested-url`, `-effective-url`, `-vp-requested-w`, `-vp-requested-h`, `-vp-applied-w`, `-vp-applied-h`, `-session`, `-prereq[k]`, `-step[s]-action`, `-step[s]-ok`, `-step[s]-error`, `-expect-declared`, `-expect-before`, `-expect-met`, `-established` | `targets[t]` |
| S6 | `s6-crit[i]-id`, `s6-crit[i]-title`; `s6-r[r]-c[c]-page`, `-status`, `-reason[k]`, `-complete`, `-notrun[k]`, `-missing[k]`, `-pages[k]`; `s6-r[r]-p[p]-status`, `-reason[k]`, `-complete` | catalogue; `reduced[r].criterionOnPageInProcess[c]`; `reduced[r].criterionOnPage[p]`. Every (catalogue criterion `i`, sample page `j`) cell is a container with id `s6-i[i]-j[j]`, with or without a level-3 entry (G4) |
| S7 | Block `s7-r[r]-p[p]` shares the S6 page, criterion, title, both statuses, pages and missing steps. No duplicate block header slots. Level 1 (container `…-t[t]`): `s7-r[r]-p[p]-t[t]-target`, `-status`, `-reason[k]`, `-complete`, `-notrun[k]`. Finding (container `…-f[f]`): `s7-r[r]-p[p]-t[t]-f[f]-test`, `-status`, `-reason`, `-complete`, `-notrun[k]`. Observation (container `…-o[o]`): `s7-r[r]-p[p]-t[t]-f[f]-o[o]-check`, `-outcome`, `-fingerprint`. Evidence: `s7-r[r]-p[p]-t[t]-f[f]-o[o]-e[e]-kind`, `-locator`, `-snippet`, `-note`, `-redactions` | Level 1, `findings[f]`, `observations[o]`, `evidence[e]` |
| Reference | `ref-ROLE[i]-use[u]` | A named source record and display occurrence, as defined below |
| Count | `count-ROLE[i]` | One named numeric quantity per appearance, as defined below |

**References.** The role is a closed set. `i` is the zero-based source position. `u` counts uses of that role and that source in document order from zero. The expectation identifies the precise position, value and owning record independently. For example, a link from an affected page to a source names the owning process and step by its position, while its page and test references identify the observed fault. Swapping two otherwise valid destinations must fail.

| Role | Value and index |
|---|---|
| `page`, `process`, `processid`, `document` | Page id, process name, process id (to distinguish identical names), document URL as text, each in its sample array |
| `target`, `state` | Full target id or its state suffix in `run.targets` |
| `outside` | Step id in the list of distinct steps outside the sample, in first declaration order |
| `check` | Check id in the observations array |
| `criterion`, `title`, `theme`, `test` | Criterion id or title in flattened catalogue order, theme name in topic order, test id in flattened official order |

**Counts.** Here `i` is the occurrence of the named role in document order from zero. `page` and `document` are one-based labels, including the S4 page heading. `order` distinguishes repeated test and target occurrences across the manual and untested lists, or identifies a disputed or repeated gap by its one-based position in the unreached list. `decided` is the positive saved count. `failures` counts local groups. `entries` counts task occurrences. `tests` counts distinct group tests or linked findings in a block. `targets` counts states or targets in the indicated set. `checks` counts other observations. `results` counts statuses or differences within the displayed scope. `sessions` counts targets with a saved session. Counted dimensions stay distinct. These are navigation and scope aids. No status, rate or score is derived.

The `session.storageState` line ("a saved session file is named" or "none") and the `fill` value line ("value not shown") are fixed text chosen by presence, not slots (Q99, G8 a, G9 b). Fixed text that the run file fixes by schema, such as the four `sampleUnverifiable` sentences and the "what this is not" sentence (literals in `statements.ts`), and reason labels chosen by a reason code, is template text in the chosen language, not a slot. Ids on containers are generated from indexes only (O12) and are not slots.

**Placement follows the full path (review 4, point 2).** Every S7 slot name carries its full path (r, p, t, f, o, e) from structure section 1. The harness checks, for each fixture:

1. **Unique names.** No slot name occurs twice in the document.
2. **Expected paths, exactly.** From the fixture's `run.json`, by the chain and the block-inclusion rule (structure S7: a block when level 2 or level 3 is `failed` or `needs_review`; the inclusion rule wins over G3), the harness derives the set of S7 paths the report must hold: which blocks, and in each block which level-1 entries, findings, observations and evidence items. A missing or extra path fails. A finding has exactly one path if its (r, p) block qualifies and none otherwise (review 7, point 2). An observation has one path per linking finding that has a path, and none otherwise; an observation no finding links has none, and none of its values appears in `report.html`. An observation linked by several findings appears once under each, at distinct paths.
3. **Containment.** Check the whole ordered body against the independently specified template, including every attributed record boundary, heading, disclosure and link. A task lives in its list, reason and target. The test and question remain in that occurrence. Technical records stay in their indexed containers. An S6 cell has id `s6-i[i]-j[j]` under `s6-crit[i]` and holds its page and combined results plus the qualifying S7 block. Each level-1 entry, individual finding, observation and evidence item has its full path as container id. A displayed failed finding moves as a unit into its page-and-test group, preserving that id and all descendant paths. Its S7 row links to the group. In all other cases descendants stay inside their parent record. Shared references have their own checked locations.
4. **Values.** Each slot's decoded text equals the fixture value at its path, with the control-character convention of section 3.1 and the catalogue text after G5.
5. **Links.** Check each destination against its origin as well as resolving every fragment. A process step links to the other sampled page’s S6 cell for this criterion. Its own page is text. An outside step has an absence label and no destination. Links from tasks go to the exact finding or to the page and criterion when no individual record is included. Check each reciprocal link against the original list index. A link from a process step to a fault requires an observed source on that journey under [section 3](report-structure.md#s7-links-between-pages). Names, document URLs, session fields, evidence and other arbitrary text never form an attribute.

So a snippet copied under another criterion, page, target or finding either sits in a slot whose name has a different path (fails 2 and 4) or reuses a name (fails 1).

### 5.2 How rows run the reporter

**R21 under Q107.** Compare every file with the independent projection. For one-field changes, also compare all bytes outside the declared slots. Include any repeated references. Renaming a page or changing a process step can change membership, so exercise each change twice. Check the step, absence notice, and separate pages against the expected map when membership changes. Use an already absent step to keep the structure fixed for the byte comparison. The withheld-value pairs remain byte-identical. Changing just the presence of the storage-state path changes the fixed notice.

**Earlier controls retained from K2.** R21 changes one input at a time. Changing a page or state id also changes the corresponding S5 target ids under C8. Switching from click to navigate changes the fixed operand label and the slot kind along with the action. The checks compare those dependent fields explicitly. In the existing M3 controls, criteria 1.1 and 11.1 are `not_tested` at both page levels because a sibling check is missing. The tests require the original saved evidence, verify the missing check and exclude these blocks from S7. For example, qx239 has two linked source occurrences and zero report occurrences.

- **Existing rows** run `audit` as today. Its run folder now holds `grid.csv`, `report.html` and `evidence/` as well.
- **New rows (R1 to R23)** write a synthetic `run.json` (schema-valid unless the row is a refusal fixture, 5.4), built from stated values, into a fresh folder. They run `report <run.json> --format html` and `--format csv` with both `--lang` values, each into its own fresh folder because of Q96 (b).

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
3. **Whole document.** The remainder must equal the template's fixed text for that language, which is derived from the template source with every slot emptied, never from a rendered output. Where the template repeats fixed text per record (a label per list item, a reason label chosen by a reason code, "None" for an empty list), the expected remainder is built from the template source and the fixture's list lengths and enum values only, never from its text values. Every attribute must be in the allowlist (3.1 rule 2) with a fixed or generated value.
4. **Existing control rows** (the 17 with `saved.kind` `text`) get no blanket permission. Until a row states its report placements, any occurrence of its marker in `report.html` or `grid.csv` fails it. The build adds each row's placements from its fixture and the slot map.

### 5.4 New rows (planned ids qx248 onward)

Every expectation comes from the row's fixture, the catalogue and the slot map, in both languages.

**Two kinds of fixture (review 4, point 5).**

- **Valid adversarial fixtures.** A `run.json` that is valid under the run schema **and** passes the catalogue match and C1 to C8. The harness validates the schema before running the reporter, and the row fails if validation fails. Its reduced results are built by the shared reducer (`reduce`) from its stated sample, targets and findings (one finding per test and declared target, as `reduce` requires), so they are consistent by construction; rows that state reduced entries directly (R12, R16, R23) are checked against C1 to C8 by the harness's own checker, written from the structure's rules, not by calling the reporter's. Hostile values go only into fields whose schema accepts them, per the table below.
- **Refusal fixtures.** A `run.json` that is deliberately invalid (R17), or valid but refused by a stated rule: Q70 and D1(a) file references (R5), catalogue mismatch (R18), consistency rules C1 to C8 (R22, Q99, Q100). Each states which rule refuses it.

**What each field accepts** (from `run.ts`, `sample.ts`, `common.ts`, `statements.ts`):

| Schema type | Fields | Valid adversarial values |
|---|---|---|
| Any non-empty text (`TextSchema`) or any string | evidence `snippet`, `note`, `locator`; observation `fingerprint`; target `requestedUrl`, `effectiveUrl`, step `error`; manifest `toolVersion`, ruleset `id`, `version`, `sourceCommit` (subject to the catalogue match, R18), `versions.*`, `os`, `locale`; `statements.covered.ruleset.id` and `.version` (same), `pagesExamined[i]`; sample `project.name`, `project.ruleset`, `model.provider`, `model.model`, `session.storageState`, `services[].name`, `processes[].name`, every locator (`click`, `fill.locator`, `press.locator`, `expect.visible`, `capture.mask[]`), `fill.value`, `press.key`, `safeQueryParams[]`; evidence `file` and `evidenceFiles[].path` (refused by D1a, R5) | Markers, markup (`<img src=x onerror=…>`, `</code><script>…`, `<a href="javascript:…">`, `<base>`, `<meta>`, `<link>`, `<style>@import`), entities, formula first characters, line feeds, `javascript:` and `http://` strings |
| http(s) URL (`z.url({ protocol: /^https?$/ })`) | sample `pages[].url`, `expect.url`, `navigate`, `documents[].url` | Only `http:` or `https:` URLs with markers in host, path and query, such as `https://qx260.example/qx260-path?q=qx260`. Never `javascript:`. Markup characters only where the harness's schema validation accepts the exact string; the fixture states the string |
| Pattern ids | test, criterion, target, check, local ids (`common.ts`) | The longest, ids with `.`, `_` and `-`; never markup or formula first characters, which the patterns forbid |
| Enums, booleans, integers, datetimes, sha256 | statuses, reasons, warning codes, kinds, step `action`, `regime`, `reportLanguage`, `absentKinds`, `outcome`, `established`, `ok`, viewport sizes, counts, `startedAt`, hashes | Every enum value; edge integers (1, large); valid datetimes and lowercase hex. Never markers |

Revision 4's R3 (a `javascript:` sample URL) and R4 (markup in every sample field) are corrected by this table: `javascript:` goes only into the target URL fields, which are text, and R4 now names its fields.

| Row | Fixture | Exact expectation |
|---|---|---|
| R1 | Snippet, locator, note, fingerprint and step error, each with a marker inside `<img src=x onerror=…>`, `</code><script>…</script>` and `<a href="javascript:…">` | Each marker at exactly its slot, with the decoded text equal to the fixture string; no other location; the whole-document check passes |
| R2 | A snippet holding `<base href>`, `<meta http-equiv=refresh>`, `<link rel=stylesheet>` and `<style>@import</style>` | As R1. The `head` holds only the template's children |
| R3 | Target `requestedUrl` and `effectiveUrl` (text fields) set to `javascript:qx…` and `http://qx…/`; sample URL fields set to valid `https://` URLs with markers | Each at its URL slot only (S5, S4). No attribute holds them |
| R4 | Markup and markers in every **text** field of the sample (table above); valid boundary values in every other sample field | Each value at its S4 slot, except `session.storageState` and every `fill.value`: their markers are **withheld markers** for `report.html` and `grid.csv` (absent under H1's forms and H2.2), and the fixed lines stand in their place (Q99). `run.json` in the same folder still holds them, so for this row H1 is applied to the two outputs, not the whole folder |
| R5 | Valid run with `evidence[].file` set to `../outside`, `/abs`, `evidence/link` or `http://…` (text fields, schema-valid); valid run with a non-empty `evidenceFiles` (`path` text, valid sha256). Output state: `evidence/` as a symlink, a file, and a non-empty directory | Fixed refusal (Q70, D1a; Q96 b), exit 2. No file written or changed inside or outside the run folder (both listed before and after) |
| R6 | Any fixture run, both languages | Every element, attribute and CSS construct is in the 3.1 allowlists. The CSP is exact. Every `href` is a fragment naming an existing id |
| R7 | Redacted items with stated counts | Each `[redacted]` and count at its slot |
| R8 | Ruleset id and version cannot carry formula characters here, because R18 requires them to equal the catalogue's; so `pagesExamined` values each starting with `=`, `+`, `-`, `@`, tab and CR; page and target ids at the edges of their patterns; ordinary values | The parsed CSV equals the cells stated from the fixture, both languages: dynamic cells starting with a formula character carry exactly one leading `'`, ordinary cells are unchanged, fixed and catalogue cells match the source |
| R9 | Any fixture run | `evidence/` is an empty directory and not a link. No image signature anywhere (M3 4.10) |
| R10 | Failures **before publishing** (review 6, point 4): injected at write, at `fsync`, at `link()` (`EEXIST` and another error); each of these again with the cleanup unlink of its own partial file also made to fail; and a kill between write and link. (A failed unlink **after** a successful `link()` is not a failure: it is R15, exit 0) | Non-zero exit and fixed messages, each saying this reporter published nothing. No partial file remains, except where the cleanup unlink was made to fail: then that one partial file remains and the message reports its name pattern. Run alone (no concurrent reporter): for a non-`EEXIST` failure the output name is absent. For `EEXIST` (another reporter's output placed first): it is that entry, byte-identical and with the same inode. After a kill: the partial file remains; the next run reports it and deletes nothing it didn't create. An **unrelated file** named like a partial file (`.rgaa-assist-x.partial`, `.notes.partial-archive`) is never deleted |
| R11 | M3's qx083 to qx086 runs, re-rendered | The notice at exactly the targets with `sessionLoaded: true`, including `home/account` (qx086), and nowhere else. Withheld markers absent (H1, H2.2). qx083's allowed text at its stated slots |
| R12 | Findings, reduced results, every warning code with all its fields, manifest and statements set to stated values, including untrusted manifest text holding markup and markers | Each at its slot as text |
| R13 | `report` with a run path that contains a marker | The marker only in the command's own fixed-form stdout or stderr line, never in an output file |
| R14 | `report --format html` with `report.html` existing (as a file, a symlink, a directory); with `grid.csv` existing; two reporters with the same format started together; two with different formats started together on a folder without `evidence/` | First: refusal, the existing entry unchanged. Second: `report.html` written, `grid.csv` untouched. Third: exactly one publishes; the other refuses with the "already exists" message and leaves the winner's output byte-identical (same inode); no partial file remains. Fourth: both publish, `evidence/` exists once, empty |
| R15 | Publishing succeeds and the unlink of the partial name is made to fail (test seam) | Exit 0, the fixed message naming the leftover pattern, the output complete and equal to a clean run's output |
| R16 | Chain fixtures: (a) one observation linked by two findings of tests of two criteria on one target; (b) a process with pages A, B and C where A's level 3 is `failed` while A's level 2 is `passed`, B's level 2 is `failed`, and C's level 3 is `not_tested` while C's level 2 is `failed` (C is a **synthetic**, schema-valid case stated directly: the reducer gives `failed` precedence over `not_tested`, so it can't produce it; it still passes C1 to C8); (c) a criterion with several reasons at levels 3 and 2; (d) a finding whose target is in a process page, so several level-3 cells draw on it; (e) a page D in a process whose level 2 is `not_tested` and whose level 3 is `failed` because another step failed; (f) an observation that no finding links | (a) the observation's values at exactly two paths, one per finding. (b) blocks for A, B and C; A shows only its own chain, with A as text and links to B and C in S6. Each displayed finding has exactly one home. (c) each reason at its own slot. (d) the finding at exactly one path. (e) D has a block (the inclusion rule wins over G3), with its `not_tested` findings and reasons, and anchors to the failing pages’ cells. (f) none of its values in `report.html`. All per the five checks of 5.1, and the grid letter per page as the structure gives it |
| R17 | Refusal fixtures that are not schema-valid: a missing required field, a wrong type, a `javascript:` sample URL, an id breaking its pattern. Also check Q104 separately with an unpaired surrogate in an otherwise valid run | Fixed refusal, exit 2, nothing written, no `evidence/` created |
| R18 | Valid runs whose ruleset id, or version, differs from the catalogue's in `statements`, in one `manifest.rulesets[]` entry, in `reduced[].ruleset` or in `findings[].ruleset`; the mismatching text holds a marker | Fixed refusal, exit 2, nothing written; the marker in no output and no console line. With G6 (a), the same for `sourceCommit` |
| R19 | Any valid fixture, both languages | Each catalogue criterion in official order, once, in the grid and S6; each title at its slot and CSV cell, equal to the catalogue text after G5; no catalogue title cell starts with a formula character (checked over all 106) |
| R20 | Statements with several, one and no entries in each not-covered list, and several pages and targets examined | The CSV holds every item, in run order, with the reason code and its fixed label; "None" rows for empty lists; the four sentences and "what this is not", both languages. The same items at their S1 slots |
| R21 | Pairs of valid samples differing in exactly one S4 field (each field in turn, including `press.key`, `press.locator`, `setViewport` width and height, page `service`, page and state `expect`); and pairs differing only in the `storageState` path or only in a `fill` value; and a pair where one has `storageState` and the other none | Shown fields change only their declared slots, dependent references and navigation. If membership changes, check map topology independently as well as testing a pair with stable membership. Withheld values (Q99, G8 a, G9 b): the two reports are byte-identical. Presence of `storageState`: they differ exactly in the fixed session line |
| R22 | One schema-valid fixture per case, each built to break the named rule; where the fault also breaks a later rule (a level-2 target of another page breaks C3 and C8; an undeclared process step breaks C6 and C8), the fixture states the **first** rule in C1 to C8 order, which is the one expected. Markers in the run's text fields (such as the snippets of the affected observations). C1: a criterion or test not in the catalogue. C2: a duplicate identity at each level; an empty `reduced` array; two `reduced` entries for the catalogue ruleset with disjoint records. C3: a level-2 `targets` entry of another page; a target id with no `targets` record. C4: a level-1 test of another criterion. C5: a finding linking an observation on another target; one linking a missing id. C6: a level-3 `pages` id that is neither a sample page nor a declared step. C7: a finding with no level-1 entry; a level-1 test with no finding; a level-2 target with no level-1 entry; a level-1 entry outside its level-2 entry; a level-3 entry without its level-2 entry, and the reverse. C8: a target `A/ghost` for a state A doesn't declare; a declared target with no record; a level-2 `targets` list missing a declared target; a level-3 entry citing a process that doesn't contain its page, or `pages` or `missingSteps` that differ from what the sample gives | Fixed refusal naming the first failing rule, as the fixture states, exit 2, nothing written, no `evidence/` created; the marker in no output and no console line |
| R23 | A valid run whose sample declares a process with a step that isn't a sample page (with its `process_step_not_in_pages` warning), the reducer having listed it in `pages` and `missingSteps`, and another step of that process `failed`, so the process pages' level-3 results are `failed` and each has an S7 block | Accepted. The step id at its S6 `-pages[k]` and `-missing[k]` slots without an anchor, each followed by "not in the sample". The other sample pages in these lists link as in check 5; every `href` resolves (R6); the warning at its S4 slots |

**Q107 reader cases.** The [fixture set](../../tests/privacy/fixtures/report-html.ts) includes qx275 and qx276 for failure grouping, source eligibility and the second check on one test. Each observation keeps its own outcome, evidence and fingerprint. An excluded finding, unlinked observation or failed test without support cannot supply an observed source on another page. The additional named cases cover repeated questions, missing individual records, shared pages, uncovered and conflicting target statements, missing steps, saved differences without a process, identical process names and all 258 official questions across three targets. [Reader assertions](../../tests/privacy/report-journeys.ts) specify concrete units, states, statements and destinations separately from the whole-document oracle. The [browser checks](../../tests/report/self-audit.test.ts) exercise closed and expanded disclosures, keyboard returns and visible text.

## 6. Limits

- **Escaping proves inertness, not secrecy.** The outputs show what `run.json` holds. M3 design 7 applies unchanged.
- **The report travels further** than `run.json`. Under D3(a) it shows the same evidence, with the notice.
- **The threat model is a stable folder (Q97).** If another process (not a reporter) changes the folder during a run, the reporter's guarantees don't hold. For example, a partial file swapped before `link()` could be published.
- **A killed reporter** can leave a partial name. The next invocation that passes the input checks reports matching names, even if the output already exists (3.4).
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
| Reporter privacy core: escaping, slot template and map, catalogue match, allowlists, CSP, formula rule, exclusive-create and link publishing, refusals | 4 to 6 |
| H2 decoded oracle and whole-document check, full-path placement checks, consistency refusals C1 to C8 and the harness's own checker, control-row placements, rows R1 to R23 in both languages | 11 to 14 |
| Codex review of the build, and corrections | 3 to 5 |
| **Privacy part of M4** | **18 to 25** |

## 9. For Fabien (not decided here)

- **F1. Where `report` writes.** This design assumes the folder holding the given `run.json`, as spec 12 lists both files in the run folder. Writing elsewhere (stdout, `--out`) would need its own rules for B2 and 3.4. **Recommended:** the run folder.
- **F2. Check options and timeouts in the report.** Not shown in v1. Showing them later is a new inventory row and slots.
- **F4. The structure's open point P1.** G1 to G9 are decided (Q99). `docs/m4/report-structure.md` section 6 keeps P1 only as a possible spec change: refusing a declared process step that isn't a sample page. M1 confirmed (Q99) that the current reading, shown as text (R23), is what Fabien accepted, and Codex's review 6 found it sound.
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

## 12. Answers to Codex's review 4 (revision 4 and the structure draft)

Every point of `docs/m4/codex-review4-structure-and-privacy-2026-12-12.md`, with where each is answered in this design (PD) and in `docs/m4/report-structure.md` revision 2 (RS).

| # | Finding | Answer | Open for Fabien |
|---|---|---|---|
| 1 | CSV gives counts and a pointer instead of the not-covered statement (spec 2.3) | RS 2: the CSV lists every test for review and not tested with its target, reason code and fixed label, every target not examined with its reason, "None" rows for empty lists, the four sentences, and the covered lists in full. PD O13; R20 tests it in both languages | None |
| 2 | Slot identity lacks the enclosing criterion, page and level 1; repeated findings under process-aware cells; reaching another page's evidence | RS 1: full path (r, p, t, f, o, e); each finding in exactly one block; an observation repeated per linking finding at distinct paths. RS S7: one block per level-2 entry, included when its level 2 or level 3 is failed or needs review, so a page whose level 3 is `not_tested` but whose level 2 failed has its block; links from cells and blocks reach it. PD 5.1: full-path slot names and five placement checks (unique names, exact expected paths, containment, values, links); R16 (a) to (d) | G3 (unchanged) |
| 3 | Criterion list, order and French titles aren't in `run.json` | Q98: bundled catalogue. RS 0: its source (the vendored official data, `SOURCE.md`), what is used, the id and version match over `statements`, `manifest`, `reduced` and `findings`, refusal with a fixed message quoting no run text; "nothing recomputed" restated. PD 0 (catalogue text), B1, B3, O15, O22, 3.3 order; R18, R19 | G5 (title links), G6 (source commit), G7 (runs the catalogue can't place) |
| 4 | Sample fields without slots (`press` key, `setViewport` size, page `service`, `expect`) | RS S4: inventory of every sample schema field with how it is shown. PD 5.1 S4 gives each a slot; S5 now also has width and height, prerequisites and the three `expect` values. R21 checks that samples differing in one field render differently | G8 (`storageState` path), G9 (`fill` values) |
| 5 | Fixtures not schema-valid: R4 markup in every field, a `javascript:` sample URL, R5 unchecked | PD 5.4: valid adversarial fixtures and refusal fixtures separated; a table of what each field type accepts, from the schema. `javascript:` only in target URL fields (text); sample URLs are http(s) with markers. R4 names its text fields. R5's `file` values and `evidenceFiles` paths checked against the schema (text, valid sha256). R17 holds the invalid-input fixtures | None |
| 6 | G2 ignores `project.reportLanguage` and its `en` default | RS G2 rewritten: the schema field, its default, and options (a) `--lang`, else the stored value; (b) `--lang`, else French; (c) required. Recommended (a) | G2 |
| 7 | "Output name untouched" is wrong when another reporter wins | PD 3.4 items 3 and 6: on `EEXIST` the output belongs to the winner and this reporter does not touch it; distinguished from failures where nothing is published, where the output name is absent. R10 and R14 check the winner's output stays byte-identical | None |

On Codex's assessment of the six answers in section 11: 1 is completed by point 7; 2 and 6 by points 2 and 3; 4 by point 5; 3 and 5 stand.

**Not changed:** the spec, the schema and the run format; Q95 to Q97's decisions; the threat model (Q97). No build was started.

## 13. Answers to Codex's review 5 (revision 5 and structure revision 2)

Every point of `docs/m4/codex-review5-structure-and-privacy-2026-12-12.md`. PD is this design, RS `docs/m4/report-structure.md` revision 3.

| # | Finding | Answer | Open for Fabien |
|---|---|---|---|
| 1 | A process step absent from `sample.pages` sits in `pages` and `missingSteps` with no link destination | RS 0 (C6) and S7 links: a declared step that isn't a sample page is shown as text with "not in the sample", in no anchor; every sample page has an S6 cell container `s6-i[i]-j[j]` for every criterion, so every link resolves. PD 5.1 check 5; R23; R16 (b) unchanged | P1: Q99's literal words would refuse these runs, which conflicts with spec 7.5 |
| 2 | Cross-record relationships aren't enforced; G7 didn't cover them | Q99 (G7 widened). RS 0: rules C1 to C6 (catalogue ids; one record per identity; target in its page; test in its criterion; observation on its finding's target, including missing ids; pages and process steps), refused before any output step with a message naming the rule and quoting no run text. PD 0.1, B1, 3.3 step 2; R22, one fixture per rule | None |
| 3 | Publish-race wording too broad; 3.3 step count | PD 3.4 item 6: guarantees stated only for this reporter's own actions (it never creates, writes, renames or removes the output name on failure), with no claim about whether the name exists, since another reporter may publish whatever this one's error. R10's absence check runs without a concurrent reporter. PD 3.3: five numbered steps, and what each refusal can leave | None |
| 4 | R21 and "any field renders differently" conflict with G8 and G9 | Q99 decided G8 (a) and G9 (b). RS S4: the two withheld fields render as fixed text. PD 5.1: no slots for them; R4 treats their markers as withheld in the outputs; R21 tests shown fields (differ in one slot), withheld values (byte-identical) and `storageState` presence (fixed line differs) | None |
| 5 | Which catalogue reader | RS 0 and PD B1: a narrow reader opening only `criteres.json`, checking its recorded sha256 and refusing on a difference, tested equal to `loadOfficialData()` for every criterion | None |

**Not changed:** the spec, the schema and the run format; Q95 to Q98; the threat model (Q97). No build was started.

## 14. Answers to Codex's review 6 (revision 6 and structure revision 3)

Every point of `docs/m4/codex-review6-structure-and-privacy-2026-12-12.md`. PD is this design, RS `docs/m4/report-structure.md` revision 4.

| # | Finding | Answer | Open for Fabien |
|---|---|---|---|
| 1 | The chain isn't required in both directions: orphan finding, level-1 test without finding, level-2 target without level-1 entry | RS 0, C7: within the reduced result, every finding has its level-1 entry and every level-1 test its finding; every level-2 target its level-1 entry and every level-1 entry its level-2 entry; levels 2 and 3 pair. Orphan observations allowed, shown nowhere in `report.html`, stated. PD 5.1 check 2; R22 (C7 cases); R16 (f) | None |
| 2 | Undeclared states and unrelated processes pass | RS 0, C8, against the sample as `reduce.ts` builds it: target ids name `initial` or a declared state of their page; every declared target has one record; level-2 `targets` are the page's declared targets; level-3 `processes`, `pages` and `missingSteps` are exactly what the sample gives. No status is derived. R22 (C8 cases) | None |
| 3 | R23's S7 `-pages[k]` and `-missing[k]` slots undefined; check 5 required every link slot in an anchor | PD 5.1: S7 block slots `-pages[k]` and `-missing[k]` replace `-link[k]`. Check 5 now covers every such slot in S6 and S7: a sample page id is the only content of an anchor; a declared step that isn't a sample page is in no anchor, followed by "not in the sample"; no other slot is in an anchor. R23's fixture now fails another step so its pages get blocks | None |
| 4 | R10 mixes the published-then-unlink-failed case into "nothing published" | PD R10 covers only failures before publishing, including a failed cleanup unlink after such a failure (non-zero, nothing published, leftover reported). The failed unlink after a successful `link()` stays in R15 (exit 0, published), and R10 says so | None |
| 5 | Level 2 `not_tested` with level 3 `failed`: inclusion rule versus G3 | RS S7 links: the inclusion rule wins; the page has a block. PD 5.1 check 2 says so; R16 (e) tests it | None |

**Also fixed on the end-to-end re-read (Q100):** the slot map pointed at structure revision 2 (now 4); the formula rule (3.2) now names catalogue cells, as 0 and 2.2 already did; 3.1 rule 6 states the decided language rule (G2 a); every "C1 to C6" became C1 to C8; R22's fixtures no longer claim a marker in records that have no text field; valid fixtures are stated to pass C1 to C8, and how (5.4); structure S5 no longer claims reasons for targets not established, which are in S1.

**Not changed:** the spec, the schema and the run format; Q95 to Q99; the threat model (Q97). No build was started.

## 15. Revision 7.1: Codex's review 7 changes (GO WITH CHANGES, doc-only)

`docs/m4/codex-review7-structure-and-privacy-2026-12-12.md` found all five review-6 points resolved and asked for five doc-only changes, made here and in structure revision 4.1:

| # | Finding | Change |
|---|---|---|
| 1 | C2 doesn't guarantee one `reduced` entry; empty array versus G4 | RS 0, C2: exactly one `reduced` entry, refused if empty or duplicated; G4 covers missing level-3 entries inside it, not a missing reduced result. R22 adds both cases |
| 2 | "Every finding shown once" contradicts the inclusion rule | RS 1 and 5.1 check 2: exactly one placement if the finding's block qualifies, none otherwise; shared observations once per shown linking finding |
| 3 | Containment checked only for S7 observation and evidence paths | 5.1 check 3: every slot inside its section container and every container named by a prefix of its name, S6 slots inside their own (criterion, page) cell |
| 4 | "Exactly one rule" impossible for overlapping faults | RS 0: rules checked in order C1 to C8, first failure refused and named; R22 states the expected first rule |
| 5 | R16 (b)'s C can't come from the reducer; A's self-link | R16 (b): C labelled synthetic; A's block links to itself as well as B and C |

Stopped here under Q100. The build waits for Fabien.
