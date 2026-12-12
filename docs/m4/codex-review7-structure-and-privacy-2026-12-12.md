# Codex: review of the M4 report structure revision 4 and privacy design revision 7 (2026-12-12)

Copied by the M4 orchestrator from the bridge answer, verbatim below the line. Codex's session was read-only, so it could not write its own report file. Reviewed: `docs/m4/report-structure.md` (revision 4) and `docs/m4/privacy-design.md` (revision 7) at `24a2390`. GO WITH CHANGES, all doc-only: made under Q100 in report structure revision 4.1 and privacy design revision 7.1, then stopped. The build waits for Fabien.

---

**Verdict: GO WITH CHANGES.** All five review 6 findings are resolved at design level. The remaining corrections are **doc-only**, before implementation.

1. **Medium — Report structure §0 C2/C7.** C2 and version matching do not guarantee exactly one `reduced` entry. `run.ts` permits an empty array or multiple same-ruleset entries with disjoint records. Explicitly require one reduced result for the bundled ruleset and add refusal fixtures for duplicate entries. Clarify the empty-array case against Q96/G4.

2. **Medium — Report structure §1, privacy §5.1 check 2.** A finding on a page whose levels 2 and 3 both pass has no S7 block. The claim that every finding appears exactly once contradicts the inclusion rule. Require exactly one placement for findings belonging to qualifying blocks and zero otherwise. Apply the same qualification to shared observations.

3. **Medium — Privacy §5.1 checks 3–5.** Containment is explicitly checked only for observation/evidence paths. Swapping two findings’ status slots between their containers, or moving an S6 status into another cell while preserving its name and value, can escape the stated checks. Require every slot to belong to its expected container and ancestor chain, including S6 cells and S7 headers, targets and findings.

4. **Medium — Privacy §5.4 R22.** “Each breaking exactly one consistency rule” is impossible for several fixtures. A foreign-page level-2 target violates C3 and C8; a nonexistent process step violates C6 and C8. Specify deterministic validation precedence and expected first refusal, allowing overlapping violations.

5. **Low — Privacy R16(b), structure §3 S7 links.** The reducer gives `failed` precedence over `not_tested`. C cannot have level 2 `failed` and level 3 `not_tested` through the reducer. R16 permits directly constructed records, so label this explicitly as a schema-valid synthetic case. Also, C8 includes A itself in A’s process pages, so R16(b) must expect A’s self-link alongside B and C.

**Review 6 closure:** C7 supplies the bidirectional chain, C8 matches the reducer’s state and process construction, S7 slots and R23 agree, R10/R15 distinguish publication outcomes, and the inclusion rule correctly wins for R16(e). P1 remains sound.

Reviewed local `24a2390` read-only. No tests, browser activity, edits or bridge posts.
