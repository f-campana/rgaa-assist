# M4 status

## Q107 · Offline presentation ready for human review

Fabien approved the revised design on 19 December 2026. **Technical GO at [8846080](https://github.com/f-campana/rgaa-assist/commit/8846080a697d3adf0a3969df0de2f2b0b69e0c57).** Start with the [worksheet](m4/human-review.md) and [gate report](m4/gate-report.md). The [three independent reviews](m4/q107-review/README.md) closed all findings. [GitHub Actions 50499079924](https://github.com/f-campana/rgaa-assist/actions/runs/50499079924) passed on the same revision.

The report now opens on the work lists and sample. The reader can follow each official question to the exact finding or its surrounding criterion and return to the same occurrence. The page and criterion views distinguish local status, the saved combined status and any observed source in another step. The [structure](m4/report-structure.md#3-reporthtml-reading-order) and [placement rules](m4/privacy-design.md#51-the-slot-map-build-acceptance) record the new design. The CSV and saved format are unchanged.

**Stopping point.** A human WCAG 2.2 AA review of the final presentation and Fabien’s gate decision are pending. All 258 entries remain disabled. No next milestone has started.

---

## K3 record · Earlier reporting gate

**Technical GO at `5c4fe77`. Pending human review.** See the [original gate report](m4/k3-gate-report.md). The [independent recheck](m4/codex-k3-recheck-2026-12-19.md) closed both review 3 findings. See [the changes and evidence](m4/k3-review-actions.md) for all review responses.

The CI self-audit [passed on Ubuntu](https://github.com/f-campana/rgaa-assist/actions/runs/50483836669), including the real non-UTF-8 filename case that the local volume could not create. All 258 coverage entries remain disabled. The working cases measure candidates only in memory. The held-back corpus, real sites and real accounts were outside this pass.

The presentation was separate at K3. Q107 above records its subsequent approval, implementation and verification.

---

## K2 record · Bilingual reporting

**GO for K2 at `a04fef1`.** [Review 2](m4/codex-k2-review-2026-12-19.md) held `8e3052a` for two data defects. The [independent recheck](m4/codex-k2-recheck-2026-12-19.md) covers the five findings. See [the build plan](m4/build-estimate.md#6-order-and-check-ins) for the separation between K2 and K3. All 258 coverage entries remain disabled.

Fabien assigned this slice to Codex on 19 December 2026 (Q105). The K1 work reached GitHub at `6194de8`. Builders worked in isolated checkouts. The orchestrator inspected the diffs, integrated the work, ran the serial checks and kept Claude informed. A fresh reviewer assessed the build and its corrections. The local verification used synthetic fixtures only. The coverage validator confirmed 258 valid entries with none missing, 238 at candidate `none`, 16 at `fail_only` and 4 at `full`.

### What K2 delivers

- **P5.** `report.html` has the three statements, legend, run metadata, sample and warnings, targets, 106-criterion grid and linked details. It opens offline. The fixed prose is available in English and French. The official criterion titles remain in French. The [structure](m4/report-structure.md) explains when an evidence block appears.
- **P6 and P7.** `audit` requires a new output directory. It saves the run, then publishes the CSV and HTML independently. A later failure leaves earlier outputs in place. `report` produces one requested file beside an existing run. See the [usage examples](../README.md#use-the-local-cli) and [exit codes](spec.md#11-interfaces).
- **P8.** The harness checks the bytes, decoded HTML locations, grid cells, file state, diagnostics and the shared publication rules. The [mutation record](m4/p8-html-mutation-proof.md) covers R1–R23, the positive evidence controls, Unicode and independently asserted wording. The checks project all 123 slot patterns. Ordinary translated labels and the exact stylesheet are shared with the renderer. The tests separately enforce the allowed CSS, fixed claim wording, status meanings and session notices.
- **P9 and P10.** Both languages went through local accessibility checks. The saved working cases were compared to M3, including reading back every HTML file and CSV grid. Details follow below.

### Corrections from review 2

| # | Correction | Evidence |
|---|---|---|
| 1 | `01b2d33` keeps a Unicode pair whole at the 1,000-unit snippet boundary, after masking. | A synthetic duplicate-id audit originally stopped at exit 2. It now saves both expected snippets and publishes both files. The Q104 refusal for malformed input remains. |
| 2 | `3574c6e` and `49babbc` use the five original saved URL strings after schema validation. | Ten bilingual comparisons originally collapsed different strings. Each now preserves the exact decoded text and every unaffected byte. The grid stays identical. |
| 3 | `2b0aa87` separates two CLI outcomes. | A blocked folder exits 4. A real CLI child receives a marked exception, proves the stack was reached over a separate pipe and emits only the fixed diagnostic on stderr with exit 70. |
| 4 | `4a6d341` checks the meanings of statuses, session notices and aggregate limits independently. | Three deliberate changes of meaning failed the targeted language checks. |
| 5 | `4a6d341` includes the seventh evidence kind. | The legacy kind is metadata only. The test still forbids image data and file references. |

The initial control run had two failing expectations, qx210 and qx239. They counted all linked source evidence as visible. Under the S7 inclusion rule, criteria 1.1 and 11.1 have no block in those fixtures. The corrected checks require the original evidence in JSON and verify the missing sibling check and both excluded statuses. All ten targeted cases passed on the next run. The two initial failures left three synthetic folders for inspection. After checking their ownership and contents the orchestrator removed just those three. qx239's separate-element echo remains an M3 limitation. Its marker is absent from both reports on this fixture. A different included finding can still contain ordinary text echoed by the page. Direct fill values and the session file path have no HTML slots.

### Verification at `a04fef1`

The checks ran separately with Node 24.12.0 and the pinned dependencies. The integration checkout used the local executables to avoid reinstalling copied dependencies.

| Check | Result |
|---|---|
| `node_modules/.bin/tsc --noEmit` and `git diff --check` | Clean |
| `node node_modules/vitest/vitest.mjs run --maxWorkers=3` | 1,836 of 1,836 across 88 files in 214.14 s |
| `node node_modules/vitest/vitest.mjs run --config vitest.privacy.config.ts` | 482 of 482 across 8 files in 314.53 s |
| `node scripts/check-report-working-set.ts` | 97 of 97 outcomes matched, 97 CSV and 97 HTML files checked in 131.118 s |
| Q89 watched temporary entries | 0 before and after each suite and the working-set check |

The [M3 step 11 comparison](m3/privacy-baseline.md#step-11-regression-2026-12-08) covers every candidate outcome in memory. All 97 saved audits kept zero enabled levels and zero tests decided. Each produced one grid and one HTML report, alternating 49 English and 48 French cases. There were no refusals. The aggregate counts were 8,868 evidence items and 278 redactions. There were 84 masked snippets and 80 masked locators on 109 items, 55 withheld notes, one withheld fingerprint, zero unknown-context notes and zero check errors. These measurements do not establish per-case evidence identity or byte identity.

### Accessibility and remaining work

The default suite includes [the bilingual self-audit](../tests/report/self-audit.test.ts). Both the reduced test fixture and full local example were checked in Chromium. With coverage disabled, each self-audit returned 214 findings needing review and 44 untested. The in-memory candidate measurement passed 8.5.1, 10.1.1 and 10.1.2, with 11.8.2 inapplicable. It left 210 for review and 44 untested. No provider reported an error or fault.

At 320 CSS pixels, 67 text fragments in the full example extended into the margin even though the document had no horizontal scroll. With `break-spaces` on dynamic values, all 67 fit. The updated test checks fragments in headings, descriptions and code blocks at four widths and in enlarged text and print modes. Its old-code run reproduced a 4.375 px overhang in both languages. All six focused tests passed after the change.

A separate synthetic library page went through the real CLI. Each language had a 382-row CSV and 3,848 HTML value slots. The tool examined the generated HTML. In each language, axe recorded 19 passing rules, zero violations and zero incomplete results in the selected WCAG A and AA rules through 2.2. A keyboard jump from the grid reached the correct evidence block and Tab continued inside it. The reports had zero document overflow at widths 320, 375, 760, 1024, 1280 and 1440 CSS pixels and at 320 pixels with increased text spacing.

Local checks cover keyboard jumps, narrow layout, enlarged text and print media. K2 had no repository CI workflow. K3 added the [manual workflow](../.github/workflows/report-self-audit.yml). A human still needs to review the report against WCAG 2.2 AA, including screen-reader context for repeated page links, language changes, S6 to S7 journeys, long reports, focus visibility, browser zoom, text spacing, phone scaling and print pagination. The approved head omits a viewport directive, so the narrow-layout checks do not establish initial physical-phone scaling.

**K2 stopped here.** Fabien authorised K3 separately in Q106. The human review remains required at the M4 gate. See the [cost record](cost-log.md#m4) for the separate Codex and Claude accounting.

---

## K1 record · CSV reporting

**GO.** The [independent recheck](m4/codex-k1-recheck-2026-12-19.md) closed all eleven findings at `975bb60`. The team stopped at K1 until Fabien authorised Q105.

On 2026-12-19 Fabien assigned the M4 slice 1 correction pass to Codex through K1 (Q104). The [original review](m4/codex-review1-slice1-2026-12-18.md) held `30b456f`. Claude stopped under Q103 and recorded the verdict in `5032808`. Three builders worked separately. The corrections are integrated at `eb512c5` for independent review against report structure 4.2 and privacy design 7.2.

The original 41 readings had 36 agreements, four disagreements and one pending product decision. The [resolution table](m4/slice1-open-questions.md) covers the four disagreements and exit 4. Q104 also records the Unicode rule. The earlier summary counted the pending decision as an agreement.

### Slice 1

- **P1, reporter core and catalogue reader** (`src/report/catalogue.ts`, `input.ts`, `refusal.ts`): narrow `criteres.json` reader with the sha256 check; run schema validation; the ruleset id, version and source-commit match (Q98, G6 a); the Q70/D1 a file-reference refusal. Parity with `loadOfficialData()` on all 106 criteria; R17, R18 and R5's run-content part.
- **P3, fixed text in both languages** (`src/report/text.ts`): en/fr pairs, reason labels, section titles, legend, the G5 (a) title transform.
- **P2, consistency refusals C1 to C8** (`src/report/consistency.ts`): checked in order, the first failing rule named, no `run.json` text quoted; R22 and R23 unit cases.
- **P4, `grid.csv` content** (`src/report/grid-csv.ts`): structure section 2, CSV rules of privacy design 3.2.
- **P6 and P7, CSV parts** (`src/report/write.ts`, `src/cli/commands.ts`): `rgaa-assist report <run.json> --format csv [--lang en|fr]` writes `grid.csv` and an empty `evidence/` by exclusive create, `fsync` and `link()`; refusals and failures as in privacy design 3.3 and 3.4. At K1 only the CSV format was available.
- **P8, CSV parts.** The harness independently checks C1 to C8 and exercises qx248 to qx258 in English and French. The expanded file has 163 cases. See the [regression and mutation evidence](m4/p8-csv-mutation-proof.md).

### What the K1 tests established

The CLI tests check selected fixture values and compare the complete file with bytes submitted to the writer across short writes. The CSV tests reconstruct the grid from fixtures and the catalogue. They pin the claim boundary and representative translations independently. Other fixed labels still come from the source tables. R15 deliberately compares with a separate successful run to verify cleanup behaviour. Neither the transport comparison nor R15 establishes wording correctness on its own.

The CLI startup test observes Node's public file-read calls before and during dispatch, excluding module source and write-only opens. The image scan covers the controlled fixture tree, including each privacy case's own temporary directory. These tests make no system-wide tracing claim.

### K1 verification

The orchestrator ran the following checks separately under Node 24.12.0, using the existing dependency versions in the integration worktree. The local executables avoid an automatic package install in a copied worktree.

| Check | Result |
|---|---|
| `node_modules/.bin/tsc --noEmit` | Clean |
| `node node_modules/vitest/vitest.mjs run --maxWorkers=3` | 1,804 of 1,804 in 85 files, 201.72 s |
| `node node_modules/vitest/vitest.mjs run --config vitest.privacy.config.ts` | 307 of 307 in 5 files, 256.25 s |
| Q89 temporary entry guard and separate before/after counts | 0 new entries after each suite |

The checks used synthetic fixtures. Code and tests stayed at `eb512c5` throughout review and verification. Documentation records the evidence separately. The [mutation table](m4/p8-csv-mutation-proof.md) gives the individual outcomes for 14 targeted changes.

### Remaining at K1

P5, the rest of P6 to P8, the accessibility self-audit, working-set regression and reviews 2 and 3 remained at that point. See the [build plan](m4/build-estimate.md) for K2 and K3.

### K1 cost

Claude's final bridge update put usage through Q103 at about 12 of 20 weekly points. The Q104 corrections use Codex. The original 27–43 point estimate for the later work is in Claude units. Codex usage cannot be converted into those units from this run.
