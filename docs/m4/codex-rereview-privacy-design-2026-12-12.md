# Codex: re-review of the M4 outputs privacy design, revision 2 (2026-12-12)

Copied by the M3 orchestrator from the bridge answer, verbatim below the line. Codex's session was read-only, so it could not write its own report file. Reviewed: `docs/m4/privacy-design.md` at `afda7f6`. This is the second HOLD on this design: a hard stop under Q95 and Q66 item 8. Nothing was fixed.

---

**Verdict: HOLD.** Revision 2 addresses much of the original review, and Q95 resolves the five choices. Two material design gaps remain: the cleanup rule can delete unrelated files, and the CSV formula rule does not account for all strings permitted by the run schema. The placement oracle also needs a precise way to count occurrences without counting the same text through every ancestor.

This is a read-only review of `afda7f6`. I did not run Vitest or Playwright or load a website. I assume the reporter must accept runs valid under the current schema unless a narrower contract is explicitly agreed.

1. **Evidence paths — substantially addressed; new high-severity issue in B2 and §3.4.** Refusing both `evidence[].file` and nonempty `evidenceFiles` resolves the original file-reference problem under Q95. But deleting every `.*.partial-*` entry on the next run can delete an unrelated user file such as `.notes.partial-archive`. Restrict recovery to verifiably reporter-owned names and define how collisions, symlinks, and concurrent runs are handled. Also, a one-time `lstat` followed by a later open or rename does not itself prevent a target being swapped between the check and use; state the filesystem threat model and use operations consistent with it.

2. **CSV dynamic content — high, still open, §§2.1 O6, 2.2 O14 and R8.** `StatementsSchema` constrains `pagesExamined` only as text, but also permits arbitrary `TextSchema` values for `covered.ruleset.id` and `.version`. A schema-valid run with ruleset version `=1+1` can reach a required statement: it is neither an enum nor an ID covered by the proposed regex. The new page-ID refusal also narrows the existing schema, so it needs reconciliation rather than being presented as an existing constraint. Inventory every statement cell, including translated fixed prose, and define safe representation and handling of valid input.

3. **Marker placement — high, partially addressed, §5.2 H2.** Separating absence from placement and retaining individual controls is the right direction. However, “each element’s text is the concatenation of its text descendants” counts one occurrence in its slot and again in each ancestor. For `<main><p>qx083-ordinary</p></main>`, the same bytes appear in `p`, `main`, and `body` under that rule. Define non-overlapping logical locations and how split-node matches are assigned, while still checking attributes, comments and head content. H1’s byte search also cannot alone rule out an absent marker split across nodes or encoded in forms `formsOf` does not enumerate; apply the decoded placement/absence check to withheld markers too.

4. **Fixture-derived exactness — medium, partially addressed, B3 and §§5.2–5.3.** Named slots and fixture expectations improve the contract, but the design still does not enumerate the actual slot list or establish expected omission and multiplicity for the existing controls. A fixture marker copied into a second unlisted body location must fail even if the intended slot is correct. Make the slot map and a disjoint whole-document check part of the build acceptance, not expectations inferred from the implementation.

5. **Failure and temporary files — high, partially addressed, §3.4 and R10.** Separate write, rename and kill cases and the stated scan limit answer the original gaps. The broad deletion rule above is unsafe, and “exactly one” residual file is not established if a prior partial exists or two reporters run concurrently. Test recovery with an unrelated matching filename, an existing partial, and concurrent or explicitly rejected concurrent runs. Specify behavior if cleanup itself fails.

6. **No contact — addressed at design level, B5, §3.1 and R6.** The previous failing case—a same-origin image loaded when the report is served over HTTP—is now prohibited by both markup rules and CSP. R6 should enforce the complete permitted markup and CSS, rather than only the listed element examples, so another resource mechanism cannot slip through. This is a design conclusion, not a browser verification.

7. **Inventory — medium, partially addressed, §2 and R12.** The major missing categories have been added. However, manifest version fields and `statements.covered.ruleset` are `TextSchema`, not inherently fixed or enum-constrained. For example, a schema-valid manifest version containing markup must be treated as untrusted text and covered by escaping tests; it cannot safely be classified C/F solely because it is a version. Warnings also have service, process, step and count fields, not just code and page ID. Inventory the actual displayed fields and their validation or escaping.

8. **Choices — addressed, §0.1 and Q95.** The earlier failing case—presenting D2(a), D4(a), and D5(a) as binding before Fabien chose them—is resolved. The rejection of file references matches Q95. The additional schema and output-contract questions identified below should nevertheless be listed for Fabien rather than silently decided.

9. **Acceptance coverage — addressed in the design, §§5.3 R11 and 7.** The self-audit’s no-failed-finding condition, manual WCAG review, and statements-and-legend gate are retained. R11 explicitly includes the navigated authenticated target and fixture-specific withheld markers. Actual acceptance remains pending implementation and execution.

**New matters for Fabien:**

- **Spec/schema compatibility:** Should the reporter reject schema-valid statement values that are not page IDs or contain formula-leading characters, or should the schema/spec and representation be changed? The current design chooses rejection for `pagesExamined` without recording that compatibility decision.
- **Report destination and format:** F1 correctly identifies the output destination as an assumption. Also clarify whether each `--format` invocation writes only its selected file and what happens if the other output or `evidence/` already exists; the current fresh-folder and “writes nothing on refusal” rules do not fully specify sequential HTML and CSV invocations.
- **Language:** Spec §11.1 permits `--lang en|fr`, and §12 requires prose in the report language. The design and R8 need both languages covered, including their fixed statement and legend cells.

The cleanup ownership and oracle corrections can be specified without choosing a new product direction. The schema compatibility and CLI questions should be presented as options under §8.

**HOLD**
