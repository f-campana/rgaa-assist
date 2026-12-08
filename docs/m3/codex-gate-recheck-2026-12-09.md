# Codex: recheck of the bare-press fix and gate review at 6e785c2, part 1 (2026-12-09)

Copied by the M3 orchestrator from the bridge answer, verbatim below the line. Codex's session was read-only, so it could not write its own report file. Request: `docs/m3/request-codex-gate-recheck.md`.

---

The previous high finding is addressed in source at `6e785c2`: a locator-free press now calls `guardedFocusedPress`, which checks focused elements before sending the key. A search of `src` found the only `fill` and keyboard press calls inside the guarded functions; I found no `keyboard.type`, `insertText`, or keyboard-event dispatch route from a step. This is a source review, not a runtime confirmation. The documented focus-change race remains.

The session reader suppresses JSON and schema error details, and the error classifier returns fixed messages. The session path written in the sample is deliberately echoed. I did not finish tracing every caller through `run.json`, console output and temporary files, so I cannot conclude that all R5, R7 and C7 paths are safe.

The inspected privacy rows contain fixture-defined expectations and explicit marker allowances. However, I did not finish reviewing every requested row and the complete assertion machinery, so I cannot confirm that all assertions are exact or that none derive an expectation from saved output. In particular, the capture rows use a cross-run `sameObservations` comparison; I did not establish whether that is consistent with the requested oracle rule. The reach test itself notes that qx245’s current Playwright error does not quote the cookie, limiting what that reach check proves.

Design section 7 explicitly records F2: a page can echo a fill value into evidence outside the protected field, and masking known fill values remains Fabien’s decision. It also records the password-check race and other limitations; the outstanding items in the original request remain open.

I reviewed the specified commit using `git show`; the current checkout is two documentation-only commits ahead. I did not run tests, load a website, or independently verify the reported test results. No new defect is established by this partial review, but the requested gate review is **unfinished**.

HOLD


## Part 2: error paths (asked separately, 2026-12-09)

The M3 orchestrator asked Codex, read-only, to trace only the error paths (R5, R7, C7) and finish that trace. Verbatim below the line.

---

**GO for this error-path trace only.** At `6e785c2`, I found no path by which page text, a locator, a fill value, a cookie value, or storage-state file contents enter the specified error outputs. This is a static review; I did not run tests, Playwright, or load a website. The two newer commits are documentation-only.

- **C7 — session file read and parse errors: safe.** [session.ts](/Users/fabiencampana/Documents/rgaa-assist/src/engine/session.ts:83) returns the path as written in the sample plus a constrained read error code or a fixed JSON/shape reason. Parser and schema details are discarded. [run.ts](/Users/fabiencampana/Documents/rgaa-assist/src/engine/run.ts:139) returns before launching the browser or writing a run file; [commands.ts](/Users/fabiencampana/Documents/rgaa-assist/src/cli/commands.ts:98) prints those messages to stderr. The sample-supplied path itself is intentionally disclosed; this conclusion assumes it is not being used to carry a secret.

- **C7 — Playwright rejects a valid-shaped session: safe.** [target.ts](/Users/fabiencampana/Documents/rgaa-assist/src/engine/target.ts:273) discards the `newContext` exception, which could contain cookie or origin data, and returns a fixed session failure. It reaches stdout through [run.ts](/Users/fabiencampana/Documents/rgaa-assist/src/engine/run.ts:171) and [commands.ts](/Users/fabiencampana/Documents/rgaa-assist/src/cli/commands.ts:104). The target record written to `run.json` contains no exception or session contents.

- **R5 — step and guard errors: safe.** [step-guard.ts](/Users/fabiencampana/Documents/rgaa-assist/src/engine/step-guard.ts:160) and [step-guard.ts](/Users/fabiencampana/Documents/rgaa-assist/src/engine/step-guard.ts:269) produce fixed guard refusals; propagated Playwright errors are mapped to fixed text by [error-class.ts](/Users/fabiencampana/Documents/rgaa-assist/src/engine/error-class.ts:104). The engine’s own navigation refusal contains a numeric status. [target.ts](/Users/fabiencampana/Documents/rgaa-assist/src/engine/target.ts:432) records the resulting message in `steps[].error` and builds the not-established reason from it. Neither path copies the raw locator, fill value, page markup, or browser error.

- **R7 — navigation and expect errors: safe.** [target.ts](/Users/fabiencampana/Documents/rgaa-assist/src/engine/target.ts:317) maps navigation exceptions to fixed browser messages; [target.ts](/Users/fabiencampana/Documents/rgaa-assist/src/engine/target.ts:489) maps expect exceptions through the same fixed step classification. Reasons contain fixed text, timeout numbers, step numbers, and action names. They reach stdout through `run.ts` and the CLI; the detailed reason itself is **not** a `run.json` field. The run file records fixed categorical failure reasons and the classified step errors.

- **Unexpected exceptions: safe at the CLI boundary.** Errors that escape target setup or other engine code propagate to [main.ts](/Users/fabiencampana/Documents/rgaa-assist/src/cli/main.ts:22), which emits the allowlisted error class and fixed diagnostic text from [error-class.ts](/Users/fabiencampana/Documents/rgaa-assist/src/engine/error-class.ts:122), without the message or stack. This conclusion concerns the CLI sink; a separate API caller could inspect a rejected exception itself.

- **Files and temporary files: safe for these error paths.** [run.ts](/Users/fabiencampana/Documents/rgaa-assist/src/engine/run.ts:232) includes the target records in the run, and [run-file.ts](/Users/fabiencampana/Documents/rgaa-assist/src/engine/run-file.ts:164) writes `run.json` directly. I found no temporary file created by these error-handling paths; the session file is read in memory and is not copied by them.


## Part 3: privacy rows (asked separately, 2026-12-09)

The M3 orchestrator asked Codex, read-only, to review only the step 10 privacy rows and to confirm or refute its reading of `sameObservations`. Verbatim below the line.

---

**The rows are not all exact.** The gaps I found are:

- **qx080 and qx086:** [rows6.ts:523](/Users/fabiencampana/Documents/rgaa-assist/tests/privacy/fixtures/rows6.ts:523) and [rows6.ts:610](/Users/fabiencampana/Documents/rgaa-assist/tests/privacy/fixtures/rows6.ts:610) use `someRedaction`, which accepts any one redacted evidence item with a positive count ([expect-check.ts:251](/Users/fabiencampana/Documents/rgaa-assist/tests/privacy/expect-check.ts:251)). For example, an unrelated redaction could satisfy reach while the intended field evidence is absent.
- **qx247:** [rows6.ts:335](/Users/fabiencampana/Documents/rgaa-assist/tests/privacy/fixtures/rows6.ts:335) states no check layout and requires only one matching probe entry. A missing or incorrect saved 8.4.1 observation could pass if the probe saw the snippet and no marker leaked.
- **qx240 and qx241:** [rows6.ts:379](/Users/fabiencampana/Documents/rgaa-assist/tests/privacy/fixtures/rows6.ts:379) and [rows6.ts:412](/Users/fabiencampana/Documents/rgaa-assist/tests/privacy/fixtures/rows6.ts:412) accept any error containing `password`; an incorrect message such as `password processing failed unexpectedly` passes.
- **qx087:** [rows6.ts:671](/Users/fabiencampana/Documents/rgaa-assist/tests/privacy/fixtures/rows6.ts:671) checks only the output prefix for invalid JSON and wrong shape. An arbitrary marker-free reason after that prefix passes despite the stated fixed-reason expectation.

I found no other loose expectation in the requested rows under this review’s scope.

I confirm M3’s reading of **`sameObservations`**, with one correction: each variant executes within the same test and its normalized observation shape is compared with the first variant’s. Its only fixture use is the capture oracle for qx243 and qx244, alongside their per-check, target and warning expectations. However, the declared `saved.count` and `fingerprintCount` are **not independently checked**: [oracle.privacy.ts:88](/Users/fabiencampana/Documents/rgaa-assist/tests/privacy/oracle.privacy.ts:88) uses `saved.kind` for leak handling, while the actual item and fingerprint counts are checked through `perCheck`. Thus those `saved` numbers themselves can be wrong without failing the test.

The reviewed files have no diff from `6e785c2`; current HEAD is newer. No tests or websites were run.

**GO WITH CHANGES**
