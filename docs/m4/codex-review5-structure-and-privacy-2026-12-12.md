# Codex: review of the M4 report structure revision 2 and privacy design revision 5 (2026-12-12)

Copied by the M4 orchestrator from the bridge answer, verbatim below the line. Codex's session was read-only, so it could not write its own report file. Reviewed: `docs/m4/report-structure.md` (revision 2) and `docs/m4/privacy-design.md` (revision 5) at `0f4cd35`. HOLD: stop under Q98, nothing fixed, no further round without Fabien.

---

**Verdict: HOLD.** Review 4’s seven points are substantially addressed, but the revised design introduces a broken-link case for ordinary process samples and leaves some evidence-placement cases unresolved. The changes below are **doc-only**; no build is authorized by this review.

1. **High — report structure §3, S7 links.** A process can name a step absent from `sample.pages`; the reducer includes it in `pages` and `missingSteps`. The design requires a link to that page’s S7 block or S6 cell, but neither exists for an absent sample page. This also conflicts with the requirement that every fragment link resolve. Show the missing step as text with its reason, or define an existing destination, and add this case to R16.

2. **High — report structure §1 and S7; privacy design §5.1.** The chain assumes references are consistent, but `RunFileSchema` does not enforce that a level-2 target belongs to its page, a level-1 test belongs to its criterion, or a linked observation belongs to the finding’s target. A schema-valid run can therefore place another page’s evidence under the wrong criterion or page. G7 covers unknown catalogue IDs and duplicate identities, but does not state how to handle broken cross-record relationships. Expand G7 to present a choice for these cases, including missing references, and specify fixtures and placement/refusal behavior for the selected choice.

3. **Medium — privacy design §3.3–3.4 and R10.** The race correction remains too broad: a reporter can fail its own write, `fsync`, or non-`EEXIST` link while a concurrent reporter successfully publishes the same output. R10 says the name is absent for a non-`EEXIST` failure. State the guarantee in terms of **this reporter’s** actions, and account for a concurrent winner independently of the loser’s error. Also, §3.3 calls the output-name check the “third” step both in the no-write claim and in the claim that it may leave `evidence/`; creating `evidence/` is the fourth step.

4. **Medium — report structure §3 S4 and privacy design R21.** The claim that samples differing in *any* field render differently conflicts with the recommended G8 and G9 omissions: two different storage-state paths or fill values can intentionally render identically. R21 also says every pair differs in exactly one slot. Make those claims conditional on Fabien’s choices and test both disclosure and withholding behavior.

5. **Low — report structure §0; privacy design B1.** The docs describe `criteres.json` as the sole bundled catalogue input while naming `loadOfficialData()`, which also reads the vendored methodologies and glossary files. Clarify whether the reporter uses that loader and its bundled inputs or a narrower catalogue reader. This does not change Q98’s bundled-catalogue decision.

Review 4 points **1, 3, 5 and 6** are resolved at design level. Point **2** is improved by the full-path slots and page-local blocks, but finding 2 above leaves its placement guarantee incomplete. Point **4** has the requested inventory and slots, subject to finding 4’s conditional acceptance test. Point **7** correctly handles `EEXIST`, but finding 3 identifies a remaining concurrent-failure case.

G1–G9 and F1–F4 need not be decided for this review; G7 needs the additional choice described above. I reviewed local commit `0f4cd35` read-only. I did not edit files, post to the bridge, run Vitest or Playwright, or load a website.
