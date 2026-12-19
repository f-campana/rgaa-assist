# Human review of the offline HTML report

**Pending.** The Q107 implementation is ready for a person to assess. This worksheet covers the report itself. The pages described in the examples are fictional. Record the human result in the [M4 gate report](gate-report.md) after evaluating the final revision. The gate remains open until Fabien decides.

## Prepare the review

Use the French and English HTML files in the private review package. Each pair uses the same synthetic case. Open the saved files directly, with networking off. Start each journey in a fresh document with the disclosures closed. Do the task before looking at the checkpoints below. Keep the two languages separate in the notes.

For a new build, copy each synthetic `run.json` into two new private directories. Run [the report command](../../README.md#use-the-local-cli) once with `--lang en` and once with `--lang fr` on the copies. Preserve the earlier reports. Do not send the underlying JSON or real page content to a third party. An ordinary saved run can contain private text.

| Review record | Fill in |
|---|---|
| Reviewer and date | Pending |
| Rendering commit and SHA-256 of each file | Pending |
| OS, device, browser and versions | Pending |
| Screen reader, version and language settings | Pending |
| Keyboard, touch, zoom, viewport and colour settings | Pending |

## Tasks

Try the keyboard first and then a screen reader. Record the route, what you heard or saw, and where you lost context. Exercise the applicable Level A and AA requirements in [WCAG 2.2](https://www.w3.org/TR/WCAG22/), including the [full page and complete processes](https://www.w3.org/TR/WCAG22/#conformance-reqs). These tasks identify high-risk cases for the [output requirements](../spec.md#12-outputs-q13-amended-q12). They are only part of that evaluation.

| Case | What to do | Human result |
|---|---|---|
| Library · `k3` | Explain what the tool decided, what remains, how entries differ from tests and what the report permits you to conclude. Locate the sample limits and legend. | Pending |
| Library · `k3` | Start at the assistive technology shortcut. Find 1.3.8 on `horaires/detail`, follow its link and return. Repeat for 1.6.6 on this same target. Explain the difference between the destinations. | Pending |
| Library · `k3` | Explain both outcomes for criterion 1.4 on `horaires`. Locate the unestablished state and the missing process step. Find the execution record and the reason. | Pending |
| Demonstration · `demo` | From `inscription`, locate a fault on this page and one on a different page. Follow the latter through both states. Find how many of the untested entries concern an unreached target. | Pending |
| Demonstration · `demo` | On `compte` inspect test 8.3.1. Identify each check, outcome, piece of evidence and fingerprint. Locate the session notice, sample settings and withheld-value labels. | Pending |
| Shared page · `large` | On `notice` compare the saved page and combined results for 8.5. Find the source of the fault and the journey it affects. Navigate the long page names and return to the correct page. | Pending |

## Across all cases

- Verify the title, reading and focus order, section headings, visible focus, and announcement of expanded or collapsed groups. Follow a link into a closed group and continue with Tab and Shift+Tab. Check return destinations and the screen reader’s list of links.
- Check the language switch to French for themes, criteria and questions, and back to the report language. Read inline code and multi-line questions. Review terms and units in context, including the two meanings of NT, and check meaning without colour.
- Use actual browser zoom at 200% and 400%, text spacing, high contrast and a physical phone. Check the initial viewport, touch targets, wrapping, keyboard access, long values, clipping, horizontal scrolling and focus obstruction. Check the same content after opening every disclosure needed for that task.
- Inspect print preview with disclosures closed and open, including the warning about omitted sections. Check legibility without backgrounds and pagination of headings, evidence and long lines. Record print usability separately from the web evaluation.

## Checkpoints after the tasks

| Case | Compare with the saved data |
|---|---|
| Library | Zero automatic decisions. 642 review entries and 132 untested entries. The assistive technology group has 48 entries across 16 distinct tests and three targets. |
| Library | 1.3.8 leads to the page and criterion because its individual record is outside the displayed detail. 1.6.6 has an individual record with no observation. Each route returns to the exact original question and state. |
| Library | Criterion 1.4 on `horaires` needs review and is complete locally. The process result is untested and incomplete. Both use NT. On `reservation/deja-visible` the requested state was already present. The `confirmation` step is outside the sample. |
| Demonstration | The 11.1.1 form fault is local to `inscription`. The 1.1.1 image fault on `recherche` has records for `initial` and `menu-ouvert`. The untested list includes 258 entries on the unreached target out of 473 entries. |
| Demonstration | The custom language check reports a fault. The separate `axe/html-has-lang` observation reports no fault. The fictional session flag on `compte/initial` is true. There is no session file to load. |
| Shared page | `notice` passes 8.5 locally. Its single combined result fails. The empty title is on `reservation` in the booking process. The alert process provides no such source. |

## Record the outcome

For each applicable criterion record the result, supporting observation and file. Explain exclusions. Include the action, actual result, impact, expected result and proposed correction for each defect. Recheck affected journeys after a change. Record the corrected revision and remaining limits.

| Criterion | Language and file | Action and result | Evidence or exclusion | Follow-up and recheck |
|---|---|---|---|---|
| Pending | | | | |

**Human conclusion pending.** Keep the [offline and privacy constraints](privacy-design.md#31-reporthtml) in force during corrections. The HTML declares `width=device-width` after the content security policy and character encoding. The [report structure](report-structure.md#3-reporthtml-reading-order) places eligible evidence inside its criterion cell or in the linked failure record. Rebuild and repeat the affected checks before accepting a corrected version.
