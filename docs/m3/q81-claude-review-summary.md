# Claude review of the Q81 build: summary

A fresh Claude subagent, started from the M1 session, reviewed `7c9991c` read-only on 2026-12-05, with synthetic local fixtures only. **Verdict: GO WITH CHANGES.** It is a Claude review, not Codex's independent check. The full report and probe scripts are outside git (the M1 session's scratchpad, `q81-claude-review.md` and `q81-review-work/`). Fabien's answer is Q83.

## Findings

| # | Severity | Finding | Where (at `7c9991c`) | Q83 answer |
|---|---|---|---|---|
| F1 | medium, predates Q81 | The in-page guard runs in the page's main world, so a page that redefines `assignedSlot` or `attributes` decides the verdict. P6 (getter returning `null` for `assignedSlot`, open root with an editable slot) and P7 (`attributes` dropping `contenteditable`) saved link text with 0 redactions in `axe/link-name` and `custom/6-2-link-content-name`; the unpatched controls were withheld. | `src/engine/editable-context.ts:1001`, `:1432`, `:1446-1453`; verdict reads at `:124-144` | Isolated world for every guard read (design 3.9); rows qx232 to qx234 |
| F2 | low to medium | Rule 2 takes manual-root assignments from a CDP snapshot. An assignment made and undone within one read fires no event, so the piece is kept (P5a, partial: the saved file can't prove the race). | `:1273-1288`, `:159` | Every light-DOM child of a manual-root host protected (3.8 rule 2); row qx235 |
| F3 | low, test validity | qx226, qx227 and qx227n never perform their move: rule 1 withholds before `betweenReads` can fire (0 child-frame hook calls of 15). The real move into a shadow host (P2) is withheld, and engine tests cover it. | `:1392`, `:1416`, `:1520`; `tests/privacy/runner.ts:65-73` | Rows relabelled as rule-1 guards; row qx236 for P2 with the hook asserted |
| F4 | low, docs | Design 4.3's qx032 row says "locator 1", but the engine locator never holds id or class values. A rule-1 frame element's start tag stays in the parent html composite with its `src` sanitised. | `tests/privacy/fixtures/rows.ts:255-276` | qx032 row corrected; a composite holding a rule-1 frame element is withheld whole (3.8) |
| F5 | low | Loose assertions remain: qx215x, and the top html item in qx220 to qx227. The marker search still covers them. | `rows3.ts:18-25`, `rows4.ts:75`, `:95` | Tightened where possible |
| F6 | info | The 10-1 large-page timing test took 16.9 s against 15 s under full-suite load; it passed alone. | `tests/checks/custom/10-1-presentation-elements/elements.test.ts` | Not in Q83 |

## What the review confirmed

- Rules 1 to 3 are built as designed. Both Codex findings are closed by construction: rows qx220 to qx225 pass, and probe P1 confirmed it.
- These routes were withheld, with 0 marker hits: P2 (a closed root attached during a read), P3 (a box attribute set and removed within one read), P8 (a declarative closed root with an editable slot), P9 (a `srcdoc` frame under a declarative open root), P10 (an `about:blank` frame written by script), P11 (`object data=`), and P12 (a nested frame in an editable slot of a closed root).
- Fail-closed works: a missing generation withholds. The own-document exclusion is sound as built, apart from F2.
- The oracle is independent and per item. Error paths are fixed and tested.
- Suites at `7c9991c`: typecheck clean, 1092 of 1093 tests (F6), privacy 114 of 114.

## Not checked by the review

- Whether each leak row fails before the engine change.
- `pnpm evaluate`.
- The qx064 diagnostics.
- An exhaustive composite walk, and family B's CDP paths.
- The `readFrameIdentity` fallback for two frames with the same URL.
- A pure race version of F2.
- Popups.
- `designMode` toggle races. These are listed as a limit in design section 7.
