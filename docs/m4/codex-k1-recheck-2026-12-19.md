# M4 CSV reporting · K1 independent recheck

19 December 2026. A fresh read-only Astra 6.3 reviewer at Extra High assessed the integrated changes under Q104. The reviewer's response follows verbatim. See [M4 status](../m4-status.md) for the orchestrator's separate suite results.

---

**Verdict — GO for the K1 CSV correction pass.** All 11 original findings are addressed. I found no material regression within the agreed CSV scope and Q97’s stable-folder assumption. Stop at K1 for Fabien.

I reviewed `5032808...975bb60`. The original implementation at `30b456f` and the corrected implementation at `eb512c5` differ from their respective review snapshots only in documentation. I checked the changes against Q96–104, report structure 4.2, privacy design 7.2, the build estimate §3 and spec §§11–12.

## Original findings

| # | Assessment | Evidence |
|---|---|---|
| 1 | **Resolved.** Native resolution supplies the same file for reading and parent for publication. The success line retains the supplied spelling. | `src/cli/commands.ts:158–169,201–218`, `tests/cli/report-csv.test.ts:412–445` |
| 2 | **Resolved.** Audit dependencies load on audit dispatch. The real CLI startup test observes the run and bundled criteria reads. | `src/cli/commands.ts:9–21,110–112`, `tests/cli/record-data-reads.mjs:8–25`, `tests/cli/report-csv.test.ts:403–410` |
| 3 | **Resolved.** Both checkers iterate target references. Large valid lists and missing final references are exercised. | `src/report/consistency.ts:39–51,83–99,182–190`, `tests/privacy/report-consistency.ts:82–94,129–139,185–196`, `tests/privacy/report-csv.privacy.ts:976–982,1120–1128` |
| 4 | **Resolved under Q104.** Empty covered lists add zero value rows. Literal “None” and “Néant” survive. The three not-covered absence rows remain. | `src/report/grid-csv.ts:91–114`, `tests/privacy/report-csv.privacy.ts:983–1008` |
| 5 | **Resolved.** Both temporary-name patterns count before output-state refusals. The notice makes no claim about abandonment. | `src/report/write.ts:40–44,60–62,139–169`, `tests/cli/report-csv.test.ts:447–471` |
| 6 | **Resolved under Q104.** Strict UTF-8 decoding and iterative key/value validation precede schema parsing. Valid pairs and literal U+FFFD survive. | `src/report/input.ts:48–84`, `src/report/input.test.ts:77–132`, `tests/privacy/report-csv.privacy.ts:876–889` |
| 7 | **Resolved.** The reverse C7 fixture removes dependent lower records. Separate fixtures exercise C1 level 4, C3 membership and C8 order. | `tests/privacy/report-csv.privacy.ts:1078–1088,1108–1118,1140–1154`, `src/report/consistency.test.ts:319–342` |
| 8 | **Resolved.** Real child interruptions cover both sides of publication. Outside entries are compared. Language-distinct contenders pause before linking and the winning inode and bytes are checked across the loser’s attempt. | `tests/privacy/report-paused.ts:13–33`, `tests/privacy/report-csv.privacy.ts:102–124,638–660,665–724,762–814` |
| 9 | **Resolved for controlled locations.** The existing image scanner now covers fixture trees, private temporary directories and failure paths before cleanup. | `tests/cli/report-csv.test.ts:32–39`, `tests/privacy/report-csv.privacy.ts:71–98,417–423,470–479`, `tests/privacy/search.ts:214–245` |
| 10 | **Resolved.** CLI assertions use stated fixture values. Grid tests derive G5 separately. Claim wording and representative bilingual reason pairs are independently pinned. R15 retains its clean-run comparison. | `tests/cli/report-csv.test.ts:56–72,118–139,349–364`, `src/report/grid-csv.test.ts:139–154`, `src/report/text.test.ts:46–89,125–151`, `tests/privacy/report-csv.privacy.ts:336–398,818–852` |
| 11 | **Resolved.** Name-generation failures and stalled writes follow the operational failure path, including evidence and cleanup notices. | `src/report/write.ts:172–189,202–222`, `tests/cli/report-csv.test.ts:492–523` |

## Independent checks and limits

My synthetic Node probes passed. I combined directory symlink traversal, `..` and a final relative symlink in one real CLI invocation. The grid appeared in the resolved parent, the alias directories stayed unchanged, and the startup observer recorded only the two expected data files. Invalid Unicode stopped before the catalogue read.

I verified both languages, all 106 catalogue rows and 258 test identifiers, formula prefixes, empty and literal values, 30,000 nested arrays, 150,000 preserved target references and C3 at reference 150,001. Eight injected writer outcomes matched exits 0, 2 and 4.

I killed real synthetic children before `link()` and before `unlink()`, then checked recovery using the other language. In a separate race I released the second child first. The winner’s bytes and inode survived the loser. Both temporary fixture trees were removed.

Four isolated in-memory mutations independently confirmed the targeted rule distinctions. Removing the C1 level-4 check, reverse C7 check or C8 order check incorrectly accepted its respective fixture. Removing C3 membership changed the first refusal to C7.

The harness has its own catalogue reader and checker. Some logic still closely resembles production, particularly C3 and C7. Stated first-rule expectations and targeted mutations provide additional evidence. Other fixed labels still use source tables, as `docs/m4-status.md:18–22` acknowledges. The read observer covers public Node APIs, and image scans cover readable controlled locations.

I did not run Vitest, pnpm, the full mutation campaign, a browser or any external site. The 163 passing CSV privacy cases and remaining mutation counts are the orchestrator’s recorded results in `docs/m4/p8-csv-mutation-proof.md:3–26`. The historical 26 experiments are identified separately. `git diff --check` passed and the integration tree remained clean. This verdict covers K1 only.
