# M4 K2 independent recheck

19 December 2026 · Q105 · `8e3052a..a04fef1`

All five findings in the [initial review](codex-k2-review-2026-12-19.md) are closed. I repeated the five checks at `a04fef1` after reviewing the additional P9 change. This lifts my hold on K2.

## Independent checks

I reviewed the changes, ran `git diff --check` and used synthetic Node probes and real CLI children in disposable folders. I removed my fixtures. I ran no Vitest or browser and used no network, real session or acceptance corpus.

1. **Snippet truncation · `01b2d33`.** I passed emoji starting at UTF-16 offsets 998, 999 and 1000 through the actual sanitiser. Only the first fitted. All three results matched the exact intended prefix and truncation mark. I wrote them as evidence with `writeRunFile`. Both report formats exited 0 in English and French. I checked the three escaped snippets in HTML and parsed each grid. A separately supplied lone surrogate still triggered `run_unicode_invalid`. I also inspected the new duplicate-ID audit test covering the producer through publication.

2. **Saved URLs · `3574c6e` and `49babbc`.** I changed the page, page expectation, state expectation, navigation and document URLs together after fixture creation. Each had a distinct path, spaces, CRLF, a tab, an ampersand and angle brackets. In each language the entire CLI HTML matched the previous report with exactly the five expected escaped S4 values substituted. CSV stayed byte-identical. An invalid scheme in each position was still refused, and omitting the authentication flag retained its default. The paired tests keep the saved text separate from the schema's normalized expectation.

3. **qx064 · `2b0aa87`.** I installed the child-only launch replacement in both audit calls. A blocked directory returned 4 before reaching it. The second call returned 70 with the separate marked-stack signal, the fixed `E-CLI-01` diagnostic and an empty output folder. Both had empty stdout and exact expected stderr. No browser started.

4. **Claim wording · `4a6d341`.** In actual HTML I checked the five status translations, S2 sample qualification and S5 and S7 session notices against literal English and French expectations. The new DOM assertions pin these meanings independently of the production tables.

5. **Evidence inventory · `4a6d341`.** I extracted slots from the rendered fixture set in each language, independently of the expected event stream. Both covered all 123 patterns and every S7 status, reason, outcome and evidence kind. The `screenshot` item contains metadata only. Adding a synthetic file reference still triggered `file_reference`.

## P9 follow-up · `49babbc..a04fef1`

I compared the emitted CSS with the earlier stylesheet. Only the dynamic slots change from `pre-wrap` to `break-spaces`, which allows preserved spaces to wrap instead of hanging past a line ending. In both languages my Node probe found all 24 spaces and escaped tags in each of the eight eligible S7 snippet placements for criterion 1.1. The six other references on the same target belonged to criterion 1.2 with no qualifying S7 block and stayed out.

The new test measures line fragments against their nearest `dd`, `h3` or `code` box with a one CSS pixel tolerance. It requires all three box types, checks four widths, then repeats with enlarged text at 320 pixels and print styles at 760. This addresses overhang that a document-width check misses. Other containers and actual print pagination remain outside that assertion.

I inspected the coordinator's browser comparison. At 320, 760, 1024 and 1280 pixels the recorded excess counts fell from 67, 8, 16 and 6 respectively to zero, while document overflow was zero throughout. The six incomplete axe results cleared. Both variants had zero recorded violations. The builder separately reported reproducing a 4.375-pixel overhang in both languages and passing all six P9 tests after the change. The test logs axe incompletes for review, so a passing suite alone cannot establish that none occurred.

## Separate evidence and limits

The coordinator's focused log records five passing tests, 135 filtered out, and a failure for each deliberate change to the French status, French session notice and English scope text. I inspected that record. Full suites, Q89 checks and post-correction P10 comparisons remain for the coordinator to confirm.

No product decision remains open from these findings. I did not independently verify browser layout or CI. The human accessibility review described in the initial report remains at the M4 gate. This verdict covers K2 at `a04fef1` only and grants no gate approval or check enablement.

**GO**
