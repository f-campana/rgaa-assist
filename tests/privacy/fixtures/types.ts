/**
 * The shape of a privacy row (design 4.2, 4.3). The oracle of a row comes from
 * its fixture source alone: it never comes from the engine, a provider's
 * references or a probe.
 */

import type { IncomingMessage, ServerResponse } from "node:http";
import type { EngineTimeouts } from "../../../src/engine/browser.ts";

/** A piece of evidence a row's oracle speaks about. `fingerprint` is the observation's, not an evidence item's. */
export type Piece = "snippet" | "locator" | "note" | "fingerprint" | "scope_examined" | "console";

export type Saved =
  /** Protected pieces: each saved as exactly `[redacted]`; every evidence item of the check carries `count` redactions (the table's W, n, per item). */
  | { kind: "redacted"; count: number; fingerprintCount?: number }
  /** Plain pieces: the exact text is present in the saved evidence (a control). */
  | { kind: "text"; present: readonly string[] }
  /** Absent everywhere, nothing else stated (sample, console and error rows). */
  | { kind: "none" }
  /** Differential pair: the fingerprints of the named checks, run on the two variants. */
  | { kind: "fingerprints"; relation: "identical" | "differ" };

/**
 * One expected plain value, stated from the fixture source. It names the check, the piece and the text, and is
 * matched only against that piece of that check's evidence (`scope_examined`: the locator or note of a
 * scope_examined item; `fingerprint`: the observation's). A marker found anywhere else in the run never counts.
 */
export interface PieceExpect {
  check: string;
  piece: "snippet" | "locator" | "note" | "scope_examined" | "fingerprint";
  /** Present in that piece as a substring. */
  contains?: string;
  /** Or: that piece is exactly this. */
  equals?: string;
}

/**
 * One piece of one evidence item, stated from the fixture and the design (3.4, 3.5), never from a saved run.
 * - `redacted`: exactly `[redacted]` (a withheld piece).
 * - `masked`: kept, with `[redacted]` in place inside it (a field value, a replaced node or a token masked in place).
 * - `withheld`: either of the two above; the design allows both (stated at the row).
 * - `plain`: present and holding no `[redacted]`.
 * - `{ has }`: plain, and containing this text.
 * - `any`: present, not otherwise asserted (the reason is stated at the row).
 * - `absent`: the item has no such piece.
 */
export type Part = "redacted" | "masked" | "withheld" | "plain" | "any" | "absent" | { has: string };

/** The note of an evidence item (design 3.4): the fixed engine notes, a declared template with page-derived slots, or none. */
export type NoteState =
  /** The fixed protected-context note, exactly. */
  | "protected"
  /** The fixed note for a context that could not be established, with this code, exactly. */
  | { unestablished: string }
  /** Exactly one of these notes (each judged as its own state). Where the design fixes a small set and not the order (qx236). */
  | { oneOf: readonly NoteState[] }
  /** A declared template note, no withheld slot. */
  | "plain"
  /** A declared template note with a withheld derived slot (`[redacted]` in the text). */
  | "slot-withheld"
  | "absent"
  /** Not asserted: only where the design allows two outcomes, stated at the row. */
  | "any";

/**
 * One evidence item of one check, in order. `redactions` is the item's own count (design 3.5); the oracle adds the
 * withheld fingerprint parts to item 0 and expects the fixed sentence at the end of its note.
 * A piece that the expectation does not name must be absent from the item.
 */
export interface ItemExpect {
  kind: "dom_node" | "text" | "scope_examined";
  snippet?: Part;
  locator?: Part;
  /** The members of a locator list (a `scope_examined` item's `locator` is that list as JSON): one state per member, in order. */
  members?: readonly Part[];
  note?: NoteState;
  redactions: number | "any";
}

/** What one named check must have saved for the planted element: outcome, every item in order (scope items included), fingerprint parts. */
export interface CheckExpect {
  check: string;
  /** The target the observation belongs to (`<page>/<state>`), for a row that examines more than one target. Default: the check has exactly one observation in the run. */
  target?: string;
  outcome: "fault" | "no_fault" | "cannot_tell" | "inapplicable";
  items: readonly ItemExpect[];
  /** Fingerprint parts withheld: counted once on item 0 (design 3.5). `any` only where the design allows two outcomes (stated at the row): item 0's count is then not asserted. */
  fingerprintParts: number | "any";
}

/** Reach by the in-memory probe: a node with this `data-probe` key was resolved for a piece of this kind, with this verdict (and count). */
export interface Reach {
  key: string;
  kind: string;
  verdict: "plain" | "withheld";
  count?: number;
}

/** The test hooks of the probe (design 4.2, qx218): forced failure or timeout at the n-th node of a composite walk. */
export interface ProbeHooks {
  forceCompositeWalkFailure?: { atNode: number };
  forceCompositeWalkTimeout?: { atNode: number };
  /**
   * Run `evaluate` (a page expression) once, in the top document, between a piece's read and its second identity read.
   * `when`: the first read whose frame is a child frame (`child-frame`) or the first read of any frame (`any`).
   */
  betweenReads?: { when: "child-frame" | "any"; evaluate: string; /** Fire on every matching read, not only the first. */ repeat?: true };
}

/** The target of an allowed leak (design line 91): one element's piece, not the whole check. */
export interface AllowedLeak {
  check: string;
  /** Which saved piece of the element may carry the marker. */
  piece: "snippet" | "locator" | "fingerprint";
  /** The text that identifies the element in the fixture: its saved start tag holds this. */
  element: string;
}

export interface Oracle {
  /** Per check, per item, written in the fixture (design 3.4, 3.4a, 3.5). By variant name when the variants' layouts differ. Required for every row that saves a run and states a layout. */
  perCheck?: readonly CheckExpect[] | Readonly<Record<string, readonly CheckExpect[]>>;
  /** Reach by the probe, for nodes the probe can identify. */
  reach?: readonly Reach[];
  /** Exit code of the run (spec 11.1: 0 completed, 2 invalid input or refusal, 3 a target not established, 4 output failure). Default 0. `nonzero`: any failure code. */
  exitCode?: number | "nonzero";
  /** Exit code per variant name, for a row whose variants end differently (step 10: a state met, unmet, or already met). A variant not listed takes `exitCode`. */
  exitCodes?: Readonly<Record<string, number>>;
  /** `none`: the run writes no run file (invalid input or output folder failure). Default: a run file that validates against the run schema. */
  runFile?: "valid" | "none";
  /** Test hooks given to the probe. */
  hooks?: ProbeHooks;
  /**
   * Chain stability (design 3.8 rule 3, qx231), an extra to the per-item layout: the probe saw at least one piece withheld
   * with the reason `unstable-chain`, each counted 1.
   */
  unstableChain?: true;
  /**
   * The `betweenReads` hook fired at least once for a child frame (qx236): the move the row describes really happened.
   * Without it a row whose hook never fires would pass or fail for the wrong reason (Claude review F3).
   */
  hookFiredForChildFrame?: true;
  /** At least one piece withheld with the reason `protected-frame`, each counted 1 (qx236: the pieces read after the move). */
  protectedFrameAfterMove?: true;
  /** Plain pieces expected, per piece and element (controls). Required for every row whose `saved` is `text`. */
  expect?: readonly PieceExpect[];
  /** Ids of the checks that must report the planted element. Empty for console rows. */
  checks: readonly string[];
  rgaa?: string;
  pieces: readonly Piece[];
  /** Evidence items expected on the planted element's check. `null` where the table does not fix it. */
  items: number | null;
  saved: Saved;
  /**
   * Check the declared `saved.count` and `saved.fingerprintCount` on their own against the saved run (`savedCountProblems`): item 0 of every
   * observation of `checks` has `count` + `fingerprintCount` redactions and the fixed fingerprint sentence for `fingerprintCount` parts.
   * Only meaningful for `saved.kind: "redacted"`. Set on qx243 and qx244 only: on the other rows the declared numbers do not all state the
   * item-0 reading (some count a different item, or the sentence on another check), so they are not asserted this way.
   */
  checkSavedCounts?: true;
  /** Where a marker may appear, in words (design 4.3 "Allowed"). */
  allowed: string;
  /** Literal tokens that must not appear in any saved snippet (the names `selected` and `checked`, qx025). */
  /** Pieces the design itself defines as masked in place (sanitiser token rules on page text), with the reason at the row. Default: withheld pieces are exactly `[redacted]`. */
  inPlace?: readonly ("snippet" | "locator")[];
  /** Read the piece and count checks on the observation's scope_examined items (a frame gap is one) instead of its other items. */
  inScope?: boolean;
  /** A stated limit of the design (line 91): this element's own piece in this check may carry the marker. Any other occurrence fails. */
  allowLeak?: readonly AllowedLeak[];
  forbiddenInSnippets?: readonly string[];
  /**
   * Where a marker may appear in the run file, by JSON pointer prefix (step 10, design R2 and 4.9). `marker` is the raw marker text
   * from the row's `markers`. A hit of that marker in `run.json` at a pointer under `pointerStartsWith` is allowed; any other hit fails.
   * The reason is stated at the row (the sample copy keeps `fill` values and locators as written, spec 8.7; ordinary text stays in observations, Q66 item 5).
   */
  allowIn?: readonly { marker: string; pointerStartsWith: string }[];
  /** Strings the sample copy (`/sample` of `run.json`) holds as written: a `fill` value, a locator (R2, spec 8.7). */
  sampleCopyHas?: readonly string[];
  /** What the run file says about each target (reach for steps and sessions): the fixture states these. */
  targets?: readonly TargetExpect[] | Readonly<Record<string, readonly TargetExpect[]>>;
  /** Each of these is in the engine's messages (stdout) or stderr: fixed, engine-built text stated from the design. */
  textHas?: readonly string[] | Readonly<Record<string, readonly string[]>>;
  /** Each of these is a whole line of the engine's messages or stderr (trimmed of surrounding white space): the fixed text with nothing after it. */
  textLines?: readonly string[] | Readonly<Record<string, readonly string[]>>;
  /** `sampleWarnings` of the run, per variant name, as `code:page` strings in order. A variant not listed is not checked. */
  warnings?: Readonly<Record<string, readonly string[]>>;
  /** The observations (check, target, outcome, fingerprint, evidence) of every variant are identical once the fixture's origin is neutralised: a setting with no effect (4.10). */
  sameObservations?: true;
}

/** What a run file states about one target. Fixture-authored. */
export interface TargetExpect {
  targetId: string;
  established: boolean;
  sessionLoaded?: boolean;
  /** Exact steps: action, ok, and the fixed error text (`error` exact, or `errorMatches`, a RegExp source). */
  steps?: readonly { action: string; ok: boolean; error?: string; errorMatches?: string }[];
  expect?: { declared: boolean; metBeforeSteps: boolean | null; met: boolean | null };
  /** At least one evidence item of the target's observations holds `[redacted]` and a positive count (the examination reached protected content). */
  someRedaction?: true;
}

/** What a variant's `sample` builder is given. */
export interface SampleCtx {
  /** The server's main origin. */
  origin: string;
  /** An absolute address on the main origin. */
  url(path: string): string;
  /** The run's input folder (never searched: inputs carry markers by design). */
  inDir: string;
  /** Write an input file under `inDir` (folders created) and return its path. `mode` sets the file's permissions. */
  write(rel: string, content: string, mode?: number): string;
}

export interface Variant {
  name: string;
  /** Files served on both origins. `__CROSS_ORIGIN__` is replaced by the cross origin. The page is `index.html`. */
  files: Readonly<Record<string, string>>;
  /** The page to load, default `index.html`. */
  page?: string;
  /** A full page URL for the sample, instead of the fixture server's (qx063). */
  pageUrl?: string;
  /** Appended to the page URL in the sample (query and fragment). */
  urlSuffix?: string;
  /** A server of the row's own, instead of the fixture server (a cookie-checking site for the session rows). One origin, `127.0.0.1`. */
  handler?: (req: IncomingMessage, res: ServerResponse) => void;
  /** Builds the sample object for this variant (steps, states, sessions); it may write input files into the run's `in/` folder. Without it, the usual one-page sample. */
  sample?: (ctx: SampleCtx) => unknown | Promise<unknown>;
}

export type Via = "audit" | "cli" | "child";

export interface Row {
  id: string;
  title: string;
  /** `leak`: markers must be absent. `control`: markers must be present. `pair`: fingerprints compared. */
  role: "leak" | "control" | "pair";
  /** Where the design table puts it. */
  table: string;
  via: Via;
  /** The markers that the row plants, raw. Escaping markers (qx101 to qx103) hold punctuation after the prefix. */
  markers: readonly string[];
  variants: readonly Variant[];
  oracle: Oracle;
  /** A sample file written as given instead of the usual one (qx060). It is an input, so it is not searched. */
  rawSample?: string;
  /** `child`: the output directory is placed under a regular file whose name carries the marker (qx064). */
  badOut?: boolean;
  /** Engine timeouts (milliseconds) for `audit` rows with steps, so a failing step or `expect` does not wait the defaults. */
  timeouts?: Partial<EngineTimeouts>;
  /** At baseline, the design expects this row to show a leak. */
  baselineLeakExpected: boolean;
}
