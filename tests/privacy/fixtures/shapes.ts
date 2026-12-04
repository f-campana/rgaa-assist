/**
 * Builders for the fixture-authored expectations (`CheckExpect`, `ItemExpect`). They only name states from the
 * design (3.4, 3.4a, 3.5) and from each check's documented layout (the header of its `index.ts`, `family-c/result.ts`
 * and `family-b/evidence.ts`: which items a fault, an abstention or a pass writes, in which order); they never read a
 * saved run. A row composes them from its own fixture.
 *
 * Layouts used:
 * - axe adapter (`axe/map.ts`): one `dom_node` per violation node, then per incomplete node, then one `scope_examined`
 *   item per frame axe could not analyse; a pass is one `scope_examined` item with a locator list. Notes are declared
 *   templates whose slots are enumerations (no withheld slot). The fault fingerprint has one part per violation node
 *   (its `outer` composite).
 * - Family C (11.1.1, 6.2.1, 2.1.1, 11.8.2): a fault is the fault `dom_node` items, then one `scope_examined` item,
 *   then one `text` item per examined document; an abstention the abstained `dom_node` items, then the scope item,
 *   then the document items; a pass a `scope_examined` item with the locator list, then the document items. A document
 *   item's `frameUrl` slot is withheld (counted 1) when its frame is in protected context. The fault fingerprint has
 *   three parts (type, role, class) per distinct element descriptor, plus a frame-address part for frame elements.
 * - Family B (10.1.1): a fault is its `dom_node` items (no scope item); an abstention is the scope item, one `text`
 *   item per nested document, then per abstention a `text` head and one `dom_node` per listed sample.
 * - 8.2.1: a fault pair is two `dom_node` items (start tags, the id as a note slot); with no pair, a scope item.
 */
import type { CheckExpect, ItemExpect, NoteState, Part } from "./types.ts";

/** A withheld element item: snippet and locator exactly `[redacted]`, the fixed protected note, 2 counted. */
export const protectedNode: ItemExpect = { kind: "dom_node", snippet: "redacted", locator: "redacted", note: "protected", redactions: 2 };

/** A withheld element item whose note has a derived slot (the id of 8.2.1): snippet, locator and slot counted, 3. */
export const protectedNodeWithSlot: ItemExpect = { ...protectedNode, redactions: 3 };

/** A plain element item (snippet as stated, plain locator and note, nothing counted). */
export const plainNode = (snippet: Part = "plain", redactions = 0, note: NoteState = "plain"): ItemExpect => ({ kind: "dom_node", snippet, locator: "plain", note, redactions });

/** A kept element item with `[redacted]` in place in its snippet, `n` counted. */
export const maskedNode = (n: number, note: NoteState = "plain"): ItemExpect => ({ kind: "dom_node", snippet: "masked", locator: "plain", note, redactions: n });

/** A field whose whole snippet is withheld by the live-value match on an allow-listed attribute (design 2.1): exactly `[redacted]`, locator and note kept, 1 counted. */
export const valueMatchNode: ItemExpect = { kind: "dom_node", snippet: "redacted", locator: "plain", note: "plain", redactions: 1 };

/** The `scope_examined` summary of a family C check, numbers only. */
export const scopeItem: ItemExpect = { kind: "scope_examined", note: "plain", redactions: 0 };

/** One examined document whose address is plain (the top-level page). */
export const docItem: ItemExpect = { kind: "text", note: "plain", redactions: 0 };

/** One examined document whose address is withheld (a frame in protected context): `[redacted]` in the note, counted 1. */
export const docItemWithheld: ItemExpect = { kind: "text", note: "slot-withheld", redactions: 1 };

/** A plain text item (a fixed or numbers-only note). */
export const textItem: ItemExpect = { kind: "text", note: "plain", redactions: 0 };

/** A pass list: one `scope_examined` item whose locator list has these members. */
export const passList = (members: readonly Part[], redactions: number): ItemExpect => ({ kind: "scope_examined", members, note: "plain", redactions });

/** The fault of a family C check: the fault items, the scope item, the document items. */
export const famFault = (check: string, nodes: readonly ItemExpect[], docs: readonly ItemExpect[], fingerprintParts: number): CheckExpect => ({
  check,
  outcome: "fault",
  items: [...nodes, scopeItem, ...docs],
  fingerprintParts,
});

/** An abstention of a family C check: the abstained items, the scope item, the document items. */
export const famAbstain = (check: string, nodes: readonly ItemExpect[], docs: readonly ItemExpect[]): CheckExpect => ({
  check,
  outcome: "cannot_tell",
  items: [...nodes, scopeItem, ...docs],
  fingerprintParts: 0,
});

/** An axe fault: its violation items, `fingerprintParts` withheld composite parts. */
export const axeFault = (check: string, items: readonly ItemExpect[], fingerprintParts: number | "any"): CheckExpect => ({ check, outcome: "fault", items, fingerprintParts });

/** An axe abstention (incomplete nodes only). */
export const axeAbstain = (check: string, items: readonly ItemExpect[]): CheckExpect => ({ check, outcome: "cannot_tell", items, fingerprintParts: 0 });

/** An axe pass: one scope item with the locator list. */
export const axePass = (check: string, members: readonly Part[], redactions: number): CheckExpect => ({ check, outcome: "no_fault", items: [passList(members, redactions)], fingerprintParts: 0 });

/** 8.2.1: a duplicated-id pair, two element items; the fingerprint is the first element's id. */
export const idPair = (items: readonly [ItemExpect, ItemExpect], fingerprintParts: number): CheckExpect => ({
  check: "custom/8-2-id-duplicate",
  outcome: "fault",
  items,
  fingerprintParts,
});

/** 8.2.1 with no doctype (an XHTML page without one): one text item. */
export const idNoDoctype: CheckExpect = { check: "custom/8-2-id-duplicate", outcome: "cannot_tell", items: [textItem], fingerprintParts: 0 };

/** 8.2.1 with a doctype and no pair: one scope item. */
export const idNoPair: CheckExpect = { check: "custom/8-2-id-duplicate", outcome: "cannot_tell", items: [{ kind: "scope_examined", note: "plain", redactions: 0 }], fingerprintParts: 0 };

/** The two plain items of a duplicated-id pair on plain elements. */
export const plainPair: readonly [ItemExpect, ItemExpect] = [plainNode("plain"), plainNode("plain")];
