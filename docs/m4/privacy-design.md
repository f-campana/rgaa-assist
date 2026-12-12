# M4 outputs privacy design

> **Status, 2026-12-12: third Codex HOLD** on revision 3 (`docs/m4/codex-review3-privacy-design-2026-12-12.md`): filesystem race claims, slots for reduced results and criterion associations, split allowed markers, fixture schema validity, the evidence-folder race. Stopped under Q96: not revised; the next step is Fabien's.

> **Revision 3, 2026-12-12 (Q96).** Revised against every open point of Codex's re-review of revision 2 (`docs/m4/codex-rereview-privacy-design-2026-12-12.md`), with Fabien's decisions Q95 (D1a to D5a) and Q96 (a) to (c). Section 10 answers each point. Earlier revisions are in git: revision 1 at `b690c2c`, revision 2 at `afda7f6`.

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

- `audit` creates it empty.
- `report` uses it as follows: if it's absent, `report` creates it. If it exists, `report` checks it with `lstat`: it must be a directory, not a symlink, and empty (Q96 b). Otherwise `report` refuses.
- The reporter never writes into it in v1.

### 3.4 Writing: ownership, collisions, concurrency, failure

**Threat model.** The run folder belongs to the caller. The reporter defends against **names already present** in it: a symlink, a directory or another file at an output name, and stale or unrelated files. It doesn't defend against another process changing the folder **while** the reporter runs. Against that, the operations below fail closed: a change between check and use makes the call fail instead of writing through a link or over a file. It doesn't promise to finish.

1. **Refuse an existing output (Q96 b).** If `report.html` (or `grid.csv`) exists as anything, the invocation refuses with a fixed message and writes nothing.
2. **Create the partial file exclusively.** The name is `.rgaa-assist-<output>-<pid>-<128-bit random hex>.partial`, opened with `O_CREAT | O_EXCL | O_NOFOLLOW` (Node `fs.openSync(path, "wx")` gives `O_CREAT | O_EXCL`, which already fails on an existing name or symlink). A collision fails. The reporter then tries a fresh random name once and refuses after that.
3. **Publish without overwriting.** After writing and `fsync`, the partial file is hard-linked to the output name with `link()`, which fails with `EEXIST` if the name appeared in the meantime. Then the partial name is unlinked. So two concurrent reporters can't both publish: the second fails at `link()`, removes its own partial file and refuses.
4. **Ownership.** The reporter deletes **only** the partial files it created in the same process, by the exact names it holds in memory. It never deletes by pattern. A stale partial file from a killed run is **not** removed: the next run lists the `.rgaa-assist-*.partial` names it finds and reports their count with a fixed message, and the caller removes them.
5. **Cleanup failure.** If unlinking its own partial file fails, the reporter exits with a fixed message giving the count and the fixed name pattern. That partial file holds only rendered `run.json` content, in the run folder beside `run.json`.
6. **`audit`** writes `run.json`, then both outputs through the same steps, then creates `evidence/`, in a run folder it created itself.

## 4. Sessions (D3a)

- Each target with `sessionLoaded: true` carries the O11 notice next to its evidence and in the target list, including a target whose steps navigated to another address (M3 qx086).
- The report's opening section gives the number of such targets.
- `grid.csv` holds no evidence.

## 5. Harness and build acceptance

### 5.1 The slot map (build acceptance)

The slot map is part of this design, and the build must match it. One slot per rendered value, named as below; `[t]`, `[o]`, `[e]`, `[f]`, `[s]`, `[w]` are generated indexes.

| Slot | Source |
|---|---|
| `stmt-ruleset-id`, `stmt-ruleset-version` | `statements.covered.ruleset` |
| `stmt-page[i]`, `stmt-target[i]`, `stmt-tests-decided` | `statements.covered` |
| `stmt-review[i]-test`, `-target`, `-reason` | `statements.notCovered.testsForReview` |
| `stmt-nottested[i]-test`, `-target`, `-reason` | `.testsNotTested` |
| `stmt-notexamined[i]-target`, `-reason` | `.targetsNotExamined` |
| `stmt-unverifiable[i]`, `stmt-not` | fixed sentences carried in `statements` |
| `manifest-<field>` | each O9 field |
| `sample-project`, `sample-page[i]-id`, `-url`, `-kind[k]`, `sample-state[i]-id`, `sample-step[t][s]-action`, `-locator`, `-value`, `sample-service[i]`, `sample-process[i]`, `sample-document[i]-<field>` | sanitised sample |
| `warning[w]-<field>` | each O7 field |
| `target[t]-id`, `-requested-url`, `-effective-url`, `-established`, `-session`, `-viewport-requested`, `-viewport-applied`, `-step[s]-action`, `-step[s]-error` | `targets[t]` |
| `finding[f]-test`, `-target`, `-status`, `-reason`, `-complete`, `-notrun[k]` | `findings[f]` and reduced results |
| `obs[o]-check`, `-target`, `-outcome`, `-fingerprint` | `observations[o]` |
| `obs[o]-ev[e]-kind`, `-locator`, `-snippet`, `-note`, `-redactions` | `observations[o].evidence[e]` |

The build writes this map once as data (`src/report/slots.ts`). The harness checks the rendered document against it **and** against this table. A slot the build adds or drops without a design change fails the acceptance test.

### 5.2 How rows run the reporter

- **Existing rows** run `audit` as today. Its run folder now holds `grid.csv`, `report.html` and `evidence/` as well.
- **New rows (R1 to R14)** write a synthetic, schema-valid `run.json`, built from stated values, into a fresh folder. They run `report <run.json> --format html` and `--format csv` with both `--lang` values, each into its own fresh folder because of Q96 (b).

### 5.3 Oracles

**(H1) Bytes, unchanged.** `searchTree` (`runner.ts:200`) reads every file in the run folder in raw, HTML, percent and JSON forms (`search.ts:37`). A withheld marker must be absent everywhere, as today.

**(H2) Decoded locations.** `report.html` is loaded in Chromium with JavaScript off and every request blocked, and its DOM is read into **non-overlapping locations**:
- one location per slot: the slot element's `textContent` (split text nodes inside the slot join; entities are decoded by the parser);
- **the remainder:** the body's text with every slot element removed, one location;
- each attribute value of each element, the `title`, every comment, and the `style` element's text: one location each.

Each character of the document's text belongs to exactly one location, because slots don't nest and the remainder excludes them. A marker found in a location is counted once there. A marker split across two locations is found by the withheld check below, not counted as placed.

`grid.csv` is parsed with a strict RFC 4180 reader. Each cell is a location.

1. **Placement (allowed markers).** Each row states an exact list of (marker, file, location, count), taken from its fixture and the slot map. The test fails on any extra occurrence, missing occurrence or wrong count.
2. **Withheld markers, decoded.** A withheld marker, and its prefix as the M3 harness defines it (`prefixOf`, `search.ts:26`), must be absent from **every** decoded location and from the concatenation of all locations in document order. That catches a marker split across nodes, slots or entities that H1's byte forms miss.
3. **Whole document.** The remainder must equal the template's fixed text for that language, which is derived from the template source with every slot emptied, never from a rendered output. Every attribute must be in the allowlist (3.1 rule 2) with a fixed or generated value.
4. **Existing control rows** (the 17 with `saved.kind` `text`) get no blanket permission. Until a row states its report placements, any occurrence of its marker in `report.html` or `grid.csv` fails it. The build adds each row's placements from its fixture and the slot map.

### 5.4 New rows (planned ids qx248 onward)

Every expectation comes from the row's fixture and the slot map, in both languages.

| Row | Fixture | Exact expectation |
|---|---|---|
| R1 | Snippet, locator, note, fingerprint, step action and error, each with a marker inside `<img src=x onerror=…>`, `</code><script>…</script>` and `<a href="javascript:…">` | Each marker at exactly its slot, with the decoded text equal to the fixture string; no other location; the whole-document check passes |
| R2 | A snippet holding `<base href>`, `<meta http-equiv=refresh>`, `<link rel=stylesheet>` and `<style>@import</style>` | As R1. The `head` holds only the template's children |
| R3 | URLs `javascript:qx…` and `http://qx…/` | At the target's URL slots only. No attribute holds them |
| R4 | Markup and markers in every sample field of O8 | Each at its sample slot |
| R5 | `evidence[].file` set to `../outside`, `/abs`, `evidence/link` or `http://…`; `evidence/` as a symlink, a file, and a non-empty directory | Fixed refusal, exit 2. No file written or changed inside or outside the run folder (both listed before and after) |
| R6 | Any fixture run, both languages | Every element, attribute and CSS construct is in the 3.1 allowlists. The CSP is exact. Every `href` is a fragment naming an existing id |
| R7 | Redacted items with stated counts | Each `[redacted]` and count at its slot |
| R8 | Statements whose ruleset id and version, page ids and other dynamic cells start with each of `=`, `+`, `-`, `@`, tab and CR, plus ordinary values | The parsed CSV equals the cells stated from the fixture, both languages: dynamic cells starting with a formula character carry exactly one leading `'`, ordinary cells are unchanged, fixed cells match the source |
| R9 | Any fixture run | `evidence/` is an empty directory and not a link. No image signature anywhere (M3 4.10) |
| R10 | Injected failures: at write, at `fsync`, at `link()` (`EEXIST`), at the unlink of its own partial file; and a kill between write and link | Fixed messages. After a failure the reporter handled: no partial file, except after a failed unlink, where the count is reported. After a kill: the partial file remains; the next run reports it and deletes nothing it didn't create. An **unrelated file** named like a partial file (`.rgaa-assist-x.partial`, `.notes.partial-archive`) is never deleted |
| R11 | M3's qx083 to qx086 runs, re-rendered | The notice at exactly the targets with `sessionLoaded: true`, including `home/account` (qx086), and nowhere else. Withheld markers absent (H1, H2.2). qx083's allowed text at its stated slots |
| R12 | Findings, reduced results, every warning code with all its fields, manifest and statements set to stated values, including untrusted manifest and ruleset text holding markup and markers | Each at its slot as text |
| R13 | `report` with a run path that contains a marker | The marker only in the command's own fixed-form stdout or stderr line, never in an output file |
| R14 | `report --format html` with `report.html` existing (as a file, a symlink, a directory); with `grid.csv` existing; two reporters started together on one folder | First case: refusal, and the existing entry is unchanged. Second: `report.html` is written and `grid.csv` is untouched. Third: exactly one publishes, the other refuses, and no partial file remains |

## 6. Limits

- **Escaping proves inertness, not secrecy.** The outputs show what `run.json` holds. M3 design 7 applies unchanged.
- **The report travels further** than `run.json`. Under D3(a) it shows the same evidence, with the notice.
- **Concurrent changes to the run folder** by another process can make the reporter fail. It fails closed (3.4) and doesn't promise to finish.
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
