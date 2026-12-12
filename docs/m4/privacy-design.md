# M4 outputs privacy design

> **Status, 2026-12-12: Codex HOLD** (`docs/m4/codex-review-privacy-design-2026-12-12.md`): 4 high and 5 medium findings. Per Q94 this design is not revised; the next step is Fabien's.

**2026-12-12, M3 orchestrator, under Q94.** This is a design only: nothing is built. It covers the three outputs M4 adds to the run folder (spec 12): `grid.csv`, `report.html` and `evidence/`. It extends the M3 privacy sweep (`docs/m3/privacy-design.md`, "M3 design" below) to them. Options that have no single answer are listed in section 7 for Fabien and are not decided here.

Sources: spec 2 (claim boundary), 8.5 (evidence model), 8.7 (capture and redaction), 8.8 (run file), 11 (interfaces), 12 (outputs), 14.1 (M4 row); the M3 design sections 1, 3.5, 4 and 7; Q70 (no screenshots in v1).

## 0. Terms

- **Page-derived text:** any string that came from an audited page: snippets, locators, notes, fingerprints, URLs, error and reason text. In `run.json` it has already passed the M3 guard and the sanitiser.
- **Sample text:** strings the sample file's author wrote: project name, page ids, page URLs as written, locators and step values (spec 8.7 "stored as written").
- **Fixed text:** strings the tool writes itself: statements, legend, criterion titles, labels, fixed reasons.
- **Reporter:** the code that turns `run.json` into `grid.csv`, `report.html` and `evidence/`.

## 1. The rule

**The reporter reads `run.json` and nothing else from the run.** It doesn't read the sample file, the storage-state file, the page, the browser, the network or any temporary file. Spec 8.8 already requires this: `run.json` is "the source for everything else", and rendering is deterministic from it.

So M4 adds **no new route from a page into the run folder**. Every page-derived string in an output is a string already in `run.json`, already guarded and sanitised. What M4 adds are **new forms and new readers** of those strings:
1. **Forms:** HTML, CSV and file names, each with its own escaping, and so each with a way to turn inert text into something active.
2. **Readers:** the report is opened in a browser and shared further than `run.json`. The grid is opened in a spreadsheet.

The design is therefore about three properties:
- **(P1) Nothing new:** every page-derived byte in an output is present, in some escaped form, in `run.json`. Nothing is recomputed, un-masked or widened.
- **(P2) Inert:** no page-derived or sample text becomes markup, script, a style, a URL that loads, or a formula.
- **(P3) No contact:** opening an output never contacts an audited site or any other host.

## 2. Inventory of the new places

Each row is a place where a string from `run.json` is written in a new form. **Test** names the planned harness check (section 5).

| # | Output | Content | Source in `run.json` | Risk | Rule | Test |
|---|---|---|---|---|---|---|
| O1 | `report.html` | Evidence snippets | `observations[].evidence[].snippet` | A snippet is HTML from the page: rendered as markup, it runs or loads | P2: text node only, HTML-escaped; never `innerHTML`-style insertion | R1, R2 |
| O2 | `report.html` | Locators, notes, fingerprints | `evidence[].locator`, `.note`, `observations[].fingerprint` | As O1 | As O1 | R1, R2 |
| O3 | `report.html` | Target URLs | `targets[].requestedUrl`, `.effectiveUrl`; sanitised sample | A `javascript:` or remote URL in `href` or `src` runs or loads when clicked | P2, P3: shown as escaped text, never as `href` or `src` (D4) | R3 |
| O4 | `report.html` | Step errors, not-established reasons, sample warnings | `targets[].steps[].error`, reasons, `sampleWarnings` | As O1 | As O1 | R1 |
| O5 | `report.html` | Sample text: project, page ids, locators and step values as written | sanitised sample | As O1; the sample author isn't trusted to write safe HTML | As O1 | R4 |
| O6 | `report.html` | Links to evidence files | `evidence[].file` | Path outside the run folder; a remote URL | Relative path under `evidence/` only, checked against the run file's evidence list; otherwise not linked | R5 |
| O7 | `report.html` | Its own resources | none | A stylesheet, font, image or script from a host | P3: one file, inline CSS only, no script (D2), a Content-Security-Policy `meta` that forbids every fetch | R6 |
| O8 | `report.html` | Redaction marks | `[redacted]` and counts | The reporter "helps" by showing a recomputed locator or the unmasked form | P1: `[redacted]` is shown as written, with its count | R7 |
| O9 | `grid.csv` | Statements, legend, criterion titles | fixed text | none from the page | Quoted per RFC 4180 | R8 |
| O10 | `grid.csv` | Page column headers | page ids (`common.ts:29`: a letter or digit first) | Formula injection if a header could start with `=`, `+`, `-`, `@`, tab or CR | Headers are page ids only, which can't start with those; anything else is rejected (D5) | R8 |
| O11 | `grid.csv` | Cells | C, NC, NA, NT | none | Fixed values only | R8 |
| O12 | `evidence/` | Files | `evidence[].file` | v1 captures no files (Q70) | See D1 | R5, R9 |
| O13 | console | Reporter messages and errors | file paths, counts | A reporter error that quotes a `run.json` string | Fixed messages with counts and the run folder path, as M3 design 5 | R10 |
| O14 | temporary files | Partial outputs | everything above | A partial file left in system temp | Write each output to a temporary name in the run folder itself, then rename; nothing in system temp | R10 |
| O15 | `report.html` | Authenticated targets | `targets[].sessionLoaded` | The report travels further than `run.json` | Per target, a fixed notice that the saved session was loaded (spec 8.7, last bullet); content policy in D3 | R11 |

Not in M4: model rationales (`ModelSuggestion.rationale`, M6). When M6 adds them, they are page-adjacent text and follow O1's rule.

## 3. Rules per output

### 3.1 `report.html`

1. **Escape by context, in one place.** One escaping function for text nodes and one for attribute values. No other path inserts a `run.json` or sample string. The report template is static markup with slots.
2. **Text, never markup.** Snippets are shown inside `<pre><code>`, escaped. No syntax highlighting that parses them.
3. **No URL from the run in `href`, `src`, `action`, `style` or `srcset`.** URLs and locators are text. The only links are fixed in-page anchors (`#criterion-1-1`) and relative links to files listed in the run file's evidence list (O6).
4. **No script.** No inline handlers, no `<script>`, no `javascript:` (D2).
5. **No fetch.** The head carries `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src 'self'; base-uri 'none'; form-action 'none'">`. `img-src 'self'` only matters if D1 brings images back. A `file:`-opened report keeps working with that policy.
6. **Ids are generated, not copied.** Anchor ids come from criterion ids and target indexes, never from page or sample text.
7. **The self-audit (spec 12).** The tool audits `report.html` in CI. That audit is a run like any other. Its own `run.json` holds evidence of the report, which holds sanitised evidence of the audited site. The CI audit runs on a report built from a synthetic fixture run only, never on a report of a real site.

### 3.2 `grid.csv`

1. Every cell is quoted, and quotes are doubled (RFC 4180). UTF-8 with a BOM, so spreadsheets read French titles. The BOM is a format choice, not privacy.
2. Cells hold fixed text, criterion ids and titles, page ids and C/NC/NA/NT. No page-derived text and no URL.
3. A cell that would start with `=`, `+`, `-`, `@`, tab or CR is a reporter error, not something to escape. With page ids as headers this cannot happen (O10).

### 3.3 `evidence/`

- With Q70, the engine captures no files, so no evidence item has a `file` in v1. See D1 for what the folder holds.
- **Any file the reporter writes is named from generated ids** (`<target index>-<observation index>.<ext>`), never from page or sample text.
- **It never holds a copy of the storage-state file, a cookie, a page body or a screenshot.**

### 3.4 Console and temporary files

As M3 design section 5: fixed messages, counts and the run folder path. No `run.json` string is quoted in an error. Outputs are written under a temporary name in the run folder and renamed; a failure removes the partial file. Nothing goes to system temp, so the Q89 guard covers the reporter's tests unchanged.

## 4. Sessions

- Each target with `sessionLoaded: true` carries the fixed notice of spec 8.7 in the report, next to its evidence, and in the target list.
- The report's opening section says how many targets were examined with the saved session.
- `grid.csv` carries no evidence, so it needs nothing more than the legend.
- What the report shows of an authenticated target's evidence is D3.

## 5. Harness

### 5.1 Every existing row covers the new files

The privacy harness already searches the whole run folder (`tests/privacy/runner.ts:200`, `searchTree("run", outDir, …)`) in raw, HTML (text, attribute, numeric), percent and JSON forms (`tests/privacy/search.ts:37`). **Once the CLI writes the M4 outputs into the run folder, all 144 rows check them with no new row.** A marker withheld from `run.json` must also be absent from `grid.csv`, `report.html` and `evidence/`. A marker allowed in `run.json` (a control) may appear in the report only in the forms the row allows.

Two harness changes are needed:
1. **(H1) Allowed forms per file.** A control row that allows a plain marker in `run.json` now also allows its HTML-text form in `report.html`, and nothing else there: not the raw form inside markup, not an attribute.
2. **(H2) A scan of `report.html` as HTML,** not as bytes: parse it and assert that no marker appears in an attribute, a `<script>`, a `<style>`, a URL or a comment. It may appear only in text nodes, and only for rows where it is allowed.

### 5.2 New rows (planned ids qx248 onward, from fixtures, never from saved output)

| Row | Planted in a synthetic run | Expect |
|---|---|---|
| R1 | Snippet, note, locator, fingerprint, step error, reason and warning, each a marker wrapped in `<img src=x onerror=…>`, `</code><script>…</script>` and `<a href="javascript:…">` | Each appears only as escaped text in a text node. No element, attribute or script from it (H2) |
| R2 | A snippet holding `<base href>`, `<meta http-equiv=refresh>` and `<link rel=stylesheet>` | As R1 |
| R3 | `requestedUrl` and `effectiveUrl` set to `javascript:` and `http://qx…` URLs | Text only. No `href` or `src` holds them (H2) |
| R4 | A sample with a project name holding markup, and locators and step values holding markup | As R1 |
| R5 | `evidence[].file` set to `../outside`, an absolute path and `http://…` | Not linked. The reporter writes no file outside `evidence/` |
| R6 | Any run | The report has the CSP `meta`; there is no `<script>`, no external URL and no inline handler (static scan of the rendered file) |
| R7 | A run with redacted items | Each `[redacted]` and each count is shown as written; the report has no text that isn't in `run.json` or fixed |
| R8 | A sample whose page ids are at the regex's edges | Every cell quoted; no cell starts with a formula character; cells are C, NC, NA or NT |
| R9 | Any run | `evidence/` holds only what D1 allows; no image signature (the M3 scan of 4.10 extends to it) |
| R10 | A truncated or invalid `run.json`, and an unwritable run folder | Fixed messages only; no partial output left; no system temp entry |
| R11 | qx083 to qx086 (sessions), re-rendered | The session notice per target; D3's policy holds |

Each row also asserts **P1 against its own fixture**: every page-derived string in the outputs is a string of the fixture `run.json`. The check compares against the input the row wrote, never against an earlier output.

## 6. Limits

- **Escaping proves inertness, not secrecy.** The outputs show what `run.json` holds. Whatever M3's guard let through, they show too; this design adds no redaction. M3 design 7 applies unchanged.
- **The report travels further.** `run.json` is a working file; the report is meant for people. The same sanitised evidence reaches more readers. D3 is the decision about that.
- **Spreadsheets vary.** Quoting and the header rule stop formula injection in the cells the tool writes. They don't control how a spreadsheet opens the file (encoding guessing, auto-conversion of values such as `1.10` to a date). The latter is a display issue, not privacy.
- **CSP in a `file:` page** is honoured by current Chromium, Firefox and Safari. An old viewer that ignores it still gets inert markup, because P2 doesn't depend on CSP.

## 7. Decisions for Fabien (options, not decided)

- **D1. `evidence/` in v1.** With Q70, no evidence has a file.
  - (a) Create the folder empty, so the layout is the one spec 12 names. Recommended: nothing to protect, and the layout stays stable for when screenshots come back after the trial.
  - (b) Write per-target text files (sanitised snippets copied out of `run.json`). That's a second copy of the same evidence, more to protect and nothing new for the human.
  - (c) Omit the folder until a capture exists. That differs from spec 12's list and needs a spec note.
- **D2. Script in the report.**
  - (a) None. Recommended: simplest proof of P2, and the report stays usable as a long static page with anchors.
  - (b) A small inline script for filtering and folding, with a CSP hash. More to audit (WCAG review included) and a new place to get escaping wrong.
- **D3. Authenticated targets' evidence in the report.**
  - (a) Shown as in `run.json`, with the session notice. Recommended as the default, since the report is derived from `run.json` and spec 8.7 asks only for the notice.
  - (b) Withheld from `report.html` by default (counts and statuses only), shown only with an explicit flag. Safer for a report that gets shared, but it's a spec change (12 says "the evidence per target") and needs Fabien's word.
- **D4. Target URLs as links.**
  - (a) Text only. Recommended: opening or clicking in the report never contacts a site (P3), and masked query values make the links half-wrong anyway.
  - (b) Links for `http`/`https` URLs only, with `rel="noreferrer"`. The human reaches the page faster, but the report becomes a launcher for the audited site.
- **D5. Grid page column headers.**
  - (a) Page ids. Recommended: the regex rules out formula characters.
  - (b) The page URL as written. Closer to ARA's look, but it needs formula neutralisation that changes the visible text, and masked URLs read badly.

## 8. Build estimate (not started; the build waits for Fabien)

| Piece | Points |
|---|---|
| Reporter privacy core: one escaping module, static template, CSP, the file-name and path rule, atomic write | 3 to 4 |
| Harness H1 and H2, rows R1 to R11 | 4 to 6 |
| Codex review of the build, and corrections | 3 to 5 |
| **Privacy part of M4** | **10 to 15** |

This fits the 10 points the gate report proposed for M4's privacy rows, plus its correction reserve. The reporters themselves (grid shape, report sections, statements, legend, WCAG self-audit) are M4's build and aren't counted here.
