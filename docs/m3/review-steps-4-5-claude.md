# Review: M3 steps 4 and 5 (main `387aaae`)

Reviewer: independent Claude, read-only. Scope: `git diff 3543ad8 387aaae -- src/engine src/schema src/cli` plus the tests. Probes and saved runs are in this folder (`probe-*.ts`, `probe-*.result.json`, `run-fill-*/`, `run-session-*/`). They use synthetic local servers only. This report names markers and JSON paths, never the bytes around them.

## Verdict: GO WITH CHANGES

The two steps are well built:
- Every error path gives fixed text.
- The session is read once, loaded only for `authenticated` pages and never written back.
- Nothing from a storage-state file reached any output.
- The 10.2 target and session cases behave as the spec says.

One hard rule is broken, though. **`fill` can type into a password field** (spec 7.2, Q17). It reproduced in a saved CLI run with ordinary pages, not hostile ones. It must be fixed before step 10 and the gate. The status claim about `fill` values also needs rewording (F2).

## Suite numbers (run on a `git archive` copy of `387aaae`, with `node_modules` linked)

| Command | Result |
|---|---|
| `pnpm typecheck` | exit 0 |
| `pnpm test` | 74 files: 1185 passed, **5 failed**. All 5 failures were 5 s / 40 s test timeouts in `editable-frame-context`, `axe/provider` (frames) and `10-1-presentation-elements` (large page). My probes were running at the same time. Rerun alone, the 3 files gave **65/65 passed**, so the failures come from load, not from a regression. |
| `pnpm test:privacy` | 3 files, **121 passed**, exit 0 |

## Findings

### F1. HIGH: `fill` types into password fields through a label, and when a field becomes `password` on focus

**Where:** `src/engine/target.ts:456-468`.

**The cause:** The check evaluates the element the locator resolves to. `field.fill()` does not type into that element. Playwright retargets it ("follow-label"): an element that is not an input, textarea, select or editable box, and that sits inside or is a `<label>`, is replaced by `label.control`.

Separately, the check and the fill are two calls. A field that switches to `type=password` on focus is checked while it is still `text`. Some login forms do exactly this.

**Scenarios:**

| Scenario | Result | Saved run? |
|---|---|---|
| `fill` with locator `label[for=pw]`, where `#pw` is a password field | step `ok: true`. The `input` event fired on the password field, so the target was **established**. | Yes, CLI: `run-fill-*/out/run.json`, target `pw/via-label` |
| `fill` with locator `text=Code secret`, where a `<label>` wraps the password input | same, **established** | Yes, target `pw/via-wrapping-label` |
| Control: `fill` on `#pw` directly | refused, with the fixed message | Yes, target `pw/direct` |
| Field that is `text` and becomes `password` on focus | `ok: true`. The value was typed into a password field. | Yes, direct `establishTarget`: `probe-pw-hostile.ts`, case `toctou` |
| Hostile page patches `getAttribute` and the `type` getter (page world) | `ok: true` | Same probe, case `patched` |
| `press` with a locator on a password field | `ok: true` (spec 7.2 does not cover `press`) | Same probe, case `press` |

No password marker reached any output. The harm is that the tool types credentials and can complete a login, which 7.1 and 7.2 rule out.

**Fix:**
1. Judge the element Playwright will type into. Apply the same retargeting in the check: if the element is not `input, textarea, select` and not `isContentEditable`, take `el.closest('label')?.control`.
2. Better still, refuse a `fill` whose resolved element is not itself a fillable control.
3. Close the race. Resolve one `ElementHandle`, focus it, check it again after focus, then call `handle.fill()` on that same handle. State the remaining hostile-page window, the page world and type flips on `input`, as a limit in design section 7. Or run the check in the engine's isolated world, as 3.9 does.
4. Apply the same check to `press` with a locator, and to a bare `press` when `document.activeElement` is a password field. The other option is to say in 7.2 that `press` is not covered.
5. Add the label and focus-flip rows to `states.test.ts`.

### F2. MEDIUM: Step 4's `fill` values reach outputs outside the sample copy when the page echoes them

**Where:**
- `src/engine/target.ts:337`, `effectiveUrl`;
- the evidence of several checks;
- the claim in `docs/m3-status.md:85`: "a marker test finds them in no other channel".

**What reproduced:** The run is CLI, all providers, saved in `run-fill-*/out/run.json` and summarised in `probe-fill.result.json`. Each marker was typed by `fill` on target `form/typed`.

| Page behaviour | Marker found in |
|---|---|
| `history.replaceState` puts the value in the **path** | `targets[form/typed].effectiveUrl`; notes of `custom/11-1-field-label-mechanism`, `custom/11-8-optgroup-label-attribute`, `custom/2-1-frame-title-attribute`, `custom/6-2-link-content-name` |
| value copied into `document.title` | snippet of `custom/8-5-page-title-present` |
| `contenteditable` removed on input (typed text left as plain DOM) | snippets of `axe/aria-prohibited-attr`, `axe/css-orientation-lock` |
| typed text copied from an editable box into a `<p>` | snippet of `axe/css-orientation-lock` |
| value set as another element's `aria-label` | snippet **and fingerprint** of `axe/label-content-name-mismatch` |
| value put in an iframe `src` path | notes of five custom checks |
| control: value set upper-cased on the field's own `aria-label` | nowhere (the live-value match holds) |

**Is it a violation?**
- Under spec 8.7, no. Step values are "stored as written" and must not contain secrets, and URL paths are not masked.
- Under design 2.1 and 7, most of these are stated limits: echoes on another element, in ordinary text, or copied out of a box.
- But the design's row qx055 says "Smp", and the status says no other channel. That holds only for the fixture's reflections.
- The path echo is the most likely case in real use, for example an SPA search at `/search/<term>`. It lands in an engine-written target record, not in check evidence.

**Fix:**
1. Required: reword the status and design rows. The tool writes `fill` values only to the sample copy. A page that echoes them into its address path, title, text or other elements is page content (2.1, 7). Add the path case to design 7.
2. Optional, cheap and strong, but a decision for Fabien: the engine knows every `fill` value. A final pass could mask each non-empty value, normalised as in 2.1, in every string outside the sample copy. That covers run file, messages and fingerprints.

### F3. LOW: The session file is read and validated even when no page is `authenticated` (builders' open question 2)

**Where:** `src/engine/session.ts:79-83`, `src/engine/run.ts:138`.

**Problem:** A sample that declares `session.storageState` but marks no page `authenticated` still reads the sensitive file. A missing or broken file stops the run with exit 2. The spec says the file is "loaded only for pages marked authenticated". Reading is not loading, so this is not a breach, but it reads a credential file the run does not need.

**Reproduced:** by reading the code. Not run.

**Fix:** Read it only when at least one page is `authenticated`. Otherwise ignore it, and optionally add a sample-check warning ("session declared, no authenticated page").

### F4. LOW: The `expect_already_met` step record, and the viewport of a refused session

- **`target.ts:420`:** When `expect_already_met` fires, `steps` is `[]`. When a step fails, the remaining steps are listed as `STEP_NOT_RUN`. Spec 7.4 asks for "the outcome of each step". Listing the declared steps as not run would be consistent. Seen in `states.test.ts:222-231`.
- **`target.ts:282-291`:** When Playwright refuses the session, `viewport.applied` reports the requested size, though no page existed. `applied` should equal what was applied. Suggest leaving it equal to requested but documented, or marking it at item 7.

### F5. INFO: Unknown storage-state keys are dropped (`session.ts:43-54`)

`indexedDB` (Playwright 1.51+) and cookie `partitionKey` are removed. Sites that keep their login in IndexedDB will then not be logged in. Such a target fails closed (`target_not_established` through `expect`), which is safe. Say so in the user documentation.

## Questions answered

### 1. The `fill` channel

Outside the sample copy, I found no `fill` marker in stdout, stderr, the run folder's other files, or the child's temp folder, for:
- plain fields;
- fields that reflect the value into their own attributes (upper-cased too);
- textarea, `contenteditable`, open shadow roots, and `designMode` frames (the builders' test, plus my run).

A `-webkit-user-modify` box cannot be filled. That gives a fixed error, which is correct.

Values reach outputs only when the page itself echoes them elsewhere (F2): the URL path, title, other elements, text left by a box that stopped being editable, or frame URLs. Error messages, notes from the engine, locators and accessible names built by the engine never carried them.

### 2. Errors

Every step, `expect` and session error is fixed or engine-built text:
- `stepFailure` uses a fixed prefix table, then the browser table, then `STEP_FAILURE`;
- `StepRefusal` and `EngineTimeout` messages are constants, and the status code is a number;
- `SESSION_NOT_LOADED` is fixed;
- `readSession` gives the path as written plus an `E…` code, or a fixed reason.

A page-thrown error inside the password evaluation falls back to "the step failed". I found no path that echoes Playwright text, URLs, selectors, file paths or cookie names. `states-errors.test.ts` covers these classes, and I agree with its expectations. Errors thrown outside these paths (`newPage`, `collectFrames`) propagate to the CLI's fixed internal-error line.

### 3. Sessions

The saved run `run-session-*` (CLI, all providers) planted markers in:
- a cookie's name and value;
- a non-`httpOnly` cookie;
- a localStorage name and value;
- a second origin whose name carries a marker;
- a cookie the server rotates.

**Zero hits** in the run file (sample copy included), stdout, stderr, the run folder and temp.

- **Loading:** only into `authenticated` pages. The server saw the cookie only on `account/initial`, `pub/initial` and `pub/to-account`. A direct `establishTarget` with a storage state and `authenticated: false` had 0 cookies in its context.
- **Restoring the second origin** made no network request.
- **The file was never written back:** same hash and mtime after the server rotated the cookie. `storageState(` is never called in `src`.
- **Not covered by me:** a page that copies a non-`httpOnly` cookie into its own text. That would be page content (Q66 item 5).

### 4. Spec fidelity, and the builders' open questions

The builders' open questions:
- **Step messages without the locator** (stricter than design 5): accept. The step number and action identify the step, and the locator is in the sample copy. Record "as built" in design 5.
- **`expect.url` exact match** (`target.ts:479-485`): accept. It fails closed and matches "the address the page must be on". Document that the query and fragment must match exactly.
- **Press keys as written in the sample copy:** accept. Spec 8.7 says step values are stored as written.
- **Password check and fill are two calls:** not acceptable as is. It is reachable by an ordinary page (F1).
- **A relative session path resolves against the sample's folder:** accept. The spec example `./.auth/state.json` implies it. Say so in 7.1 and the schema description.
- **A session validated with no authenticated page:** change (F3).

Other points:
- **Built beyond the spec in steps 4 and 5:** none.
- **Schema changes:** none (`git diff 3543ad8 387aaae -- src/schema` is empty), so nothing goes beyond item 7. `statements.targetsNotExamined` now gives `expect_already_met` through the existing enum, which is correct.
- **Wording:** the claim in the status at line 85 is too broad (F2).
- **Out of scope here:** `src/sample-check/` and the CLI change belong to step 7.

### 5. Engine cases 10.2

| Case | Behaviour | Evidence |
|---|---|---|
| Delayed state | established once the late element shows; `metBeforeSteps: false`, `met: true` | `states.test.ts` `home/delayed` |
| Expired session | session loaded, the server redirects to login, the page's `expect` fails: `target_not_established`, the login page is not examined | `session.test.ts:333-378` |
| States in reverse order | no inheritance of viewport, DOM or values | `states.test.ts:203-216` |
| Failing step | `target_not_established`, the remaining steps marked not run, nothing examined | `states.test.ts:233-245` |
| `expect` already true | `expect_already_met` in findings, statements and console, and no step runs. See F4 for its `steps: []`. | `states.test.ts:222-231` |
| Public page with the session | `sessionLoaded: true`, established; the same address unauthenticated gets no cookie | test, and my saved run |
| State that navigates to an account page | `pub/to-account`: `sessionLoaded: true`, established, `effectiveUrl` `/account?ref=[redacted]`, the ref marker nowhere. The same state on an unauthenticated page lands on `/login` and is not established. | **Not in the builders' tests yet** (the status defers it to step 8). It behaves correctly in my saved run `run-session-*`. |

## What I did not check

- `src/sample-check/` and the `check-sample` CLI change (step 7).
- Step 6 capture, which is not built.
- The harness rows of design 4.9 (qx070-074, qx080-087), which are not built yet (step 10).
- Encoded or transformed echoes beyond upper case. A reversed echo of the value was not reported by any check, so it is untested.
- Cross-origin and closed-shadow `fill` targets.
- Frames inside the password-label case.
- Playwright debug logging.
- Real sites or sessions (none used, by instruction).
- Whether a non-`httpOnly` session cookie copied into page text is "ordinary text" under Q66.
- The isolated-world guard itself (Q83), beyond what the privacy suite runs.
