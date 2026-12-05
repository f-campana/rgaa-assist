/**
 * The shape of a privacy row (design 4.2, 4.3). The oracle of a row comes from
 * its fixture source alone: it never comes from the engine, a provider's
 * references or a probe.
 */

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
  /** Exit code of the run (spec 11.1: 0 completed, 2 invalid input, 3 a target not established). Default 0. `nonzero`: any failure code. */
  exitCode?: number | "nonzero";
  /** `none`: the run writes no run file (invalid input). Default: a run file that validates against the run schema. */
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
  /** At baseline, the design expects this row to show a leak. */
  baselineLeakExpected: boolean;
}
