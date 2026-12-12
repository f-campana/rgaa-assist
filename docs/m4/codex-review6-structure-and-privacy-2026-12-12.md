# Codex: review of the M4 report structure revision 3 and privacy design revision 6 (2026-12-12)

Copied by the M4 orchestrator from the bridge answer, verbatim below the line. Codex's session was read-only, so it could not write its own report file. Reviewed: `docs/m4/report-structure.md` (revision 3) and `docs/m4/privacy-design.md` (revision 6) at `1a6a9a7`. HOLD: stop under Q99, nothing fixed, no further round without Fabien.

---

**Verdict: HOLD.** Review 5 points 1, 3, 4 and 5 are substantially resolved. Point 2 remains incomplete. All changes below are **doc-only**.

1. **High — Report structure §0 C3–C5, §1; privacy §5.1, R22.** A finding can reference a valid catalogue test and existing target while no level-1 entry contains that test on that target. Conversely, a level-1 test can lack its finding, and a level-2 target can lack its level-1 entry. All pass C1–C6. Require matching records in both directions along the evidence chain, within the same `reduced[r]`, and add refusal fixtures. Otherwise evidence can silently disappear.

2. **High — Report structure §0 C3, C6.** An execution `A/ghost` passes if page A exists but state `ghost` was never declared. Likewise, a level-3 entry for A can cite an unrelated process or its steps. Require initial or declared states and process membership consistent with the owning page. `reduce.ts` establishes both relationships.

3. **Medium — Report structure §3 S7; privacy §5.1, R23.** R23 expects S7 `-pages[k]` and `-missing[k]` slots that the slot map never defines. S7 defines only `-link[k]`, and check 5 requires every such slot inside an anchor. Specify the unlinked S7 slot, reconcile R23, and ensure its fixture qualifies for an S7 block.

4. **Medium — Privacy §3.4, R10.** R10 includes unlink failure but says every case reports nothing published. After successful `link()` and failed unlink, §3.4 item 5 correctly requires published output and exit 0. Split the two cleanup cases.

5. **Medium — Report structure §3 S7.** A page with level 2 `not_tested` and level 3 `failed` qualifies for a block under the inclusion rule but is explicitly denied one under S7 links. This is a genuine reducer outcome when another process page fails. State which rule wins and test it.

**P1 is sound.** Q99’s relay correction, spec §7.5, `CriterionOnPageInProcessSchema` and `reduce.ts` agree. Accept declared absent steps as unlinked text. No further decision is needed unless Fabien wants to change the spec.

Reviewed local `1a6a9a7` read-only. No tests, browser activity, edits or bridge posts.
