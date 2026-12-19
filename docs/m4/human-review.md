# M4 human review of the HTML report

**Pending.** Use this worksheet after Claude's UI and UX pass. Record the actual reviewed revision, languages, documents, environment and findings. An automated result cannot complete this review. [M4 gate report](gate-report.md) · [Output rules](../spec.md#12-outputs-q13-amended-q12)

## What to have open

Use the final, offline English and French HTML produced from the same **synthetic** saved run. After a renderer change, copy the saved run into two new private directories. Run [the report command](../../README.md#use-the-local-cli) once with `--lang en` and once with `--lang fr` on those copies. Preserve the earlier files for comparison. Include a long report with more than one page, a state the tool established, a state it could not establish, a declared step outside the sample and linked evidence. Use the synthetic test fixtures to inspect the other status combinations and saved-session wording. No real account is needed.

Record the commit, a digest of each document, the OS, browsers, assistive technologies, zoom and viewport settings, the reviewer's name and the date. Record the document language for each finding. Keep evidence private. A rendered report can include ordinary text from the examined page.

## Example of a task with a known answer

For the two-page K3 library example, ask the reviewer to explain criterion 1.4 on `horaires` using the report. Record the route they took and any context they lost. Then compare with the saved run. The page needs review and its result is complete. The process is untested and incomplete. The report should expose the unestablished state on `reservation` and the missing `confirmation` step. Both status codes translate to NT. The CSV cell contains only the process result. Ensure both levels remain distinguishable in the HTML.

## Reading tasks

Use these journeys to exercise the interface. Complete the evaluation against the applicable Level A and AA requirements in [WCAG 2.2](https://www.w3.org/TR/WCAG22/), covering the [full page and complete processes](https://www.w3.org/TR/WCAG22/#conformance-reqs). The tasks highlight risks in this renderer. They do not form a complete checklist.

| Journey | What to check | Human result |
|---|---|---|
| Open an offline report and explain its scope | The title, primary language, headings, navigation and reading order identify the report. Locate the covered and excluded targets, sample limits and disclaimer without reading hundreds of findings. | Pending |
| Interpret the legend | Distinguish a local result from a conclusion about a site. Tell a test awaiting review from one never run. Check how shared NT cells are explained. Look for meaning lost without colour. | Pending |
| Check a sample and an unestablished state | Find the sample warning, absent step, target, reason and target status in S1, S4 and S5. Verify how the page distinguishes absent, false, zero and withheld values. | Pending |
| Follow a grid result to evidence | With keyboard only and then a screen reader, identify the criterion and page, follow an S6 link into S7, verify the target and observation, then continue and return. Test repeated page links in context and in a links list. Check focus location, order, visibility and obstruction. | Pending |
| Follow a process across pages | Compare the page's result to the process result. Check that the missing step reads as unexamined text and offers no dead link. Check French criterion titles and switches back to English prose in the English report. | Pending |
| Read long values and dense lists | Exercise narrow and wide layouts, browser zoom to 200% and 400%, text spacing, high contrast, keyboard focus, touch targets and a physical phone's initial scaling. Check for clipping, overlapping text, lost context or unwanted horizontal scrolling. | Pending |
| Review print output separately | Inspect pagination of headings, evidence, labels, warnings and long lines. Check legibility without backgrounds. Record print usability separately from the web evaluation. | Pending |

## Record the disposition

For each applicable criterion, record the result and supporting observation. Explain exclusions. For a defect, include the section, the action, the observed result, its impact, the expected result and the corrected revision tested. Recheck affected journeys after changes. Record the remaining limitations and the human review conclusion in the gate record.

## Constraints for Claude's presentation pass

Keep the three statements, legend, status meanings, French criterion titles, target and process relationships, notices and the withheld fields intact. Preserve the [S1–S7 information and links](report-structure.md) and [privacy design](privacy-design.md) including the position of each dynamic value. The report opens offline, with a fixed CSP, fragment links and no scripts, embedded resources or image files. The current allowlist excludes a viewport meta tag. If phone testing points to a change there, review the design and its checks together.

Rerun the self-audit on the revised rendering and review any affected template, slot and accessibility assertions independently. Record the new commit before manual review. K3 evidence describes the earlier HTML.
