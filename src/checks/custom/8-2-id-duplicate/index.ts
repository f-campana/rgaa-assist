/**
 * `custom/8-2-id-duplicate` (RGAA test 8.2.1, the condition that id values
 * are unique in the page). Implements the record in
 * `src/rulesets/rgaa-4.1.2/checks.json` as written:
 *
 * 1. No doctype node: cannot_tell.
 * 2. Collect the elements of the top-level document tree in the HTML, SVG or
 *    MathML namespace with a non-blank id (attribute in no namespace), hidden
 *    or not.
 * 3. Two equal values (code point for code point): fault on the first pair.
 * 4. Otherwise cannot_tell. Never no_fault, never inapplicable.
 *
 * Read only. The engine runs custom providers before axe, so the DOM is read
 * before any other check could change it; this provider is listed first.
 */
import type { ElementHandle } from "playwright";
import type { CheckId } from "../../../schema/index.ts";
import type { CheckContext, CheckDefinition, CheckProvider, CheckRunResult, Source, SourcedEvidence } from "../../types.ts";
import { pageExpression } from "../family-a/page.ts";
import { FAMILY_A_ERRORS, READ_FAILED, checkError, mainFrameOrFailure } from "../family-a/result.ts";
import { disposeUnused, evaluateWithNodes, idOf, nodeItem, nodeOf, scopeItem, sourced, templatesOf, textItem } from "../sourced.ts";

export const ID: CheckId = "custom/8-2-id-duplicate";

/** Note templates (declared). The id value reaches a note only through an `id` derivation on its own element. */
export const T = {
  step1:
    "Step 1: document.doctype is null. The test applies to each document type declaration, and the DOM cannot show whether the source holds a declaration the parser dropped.",
  first: 'Step 3: the id value "{0}" is held by this element and by a later one in the top-level document tree (first of the pair, in tree order).',
  second: 'Step 3: the second element with the id value "{0}".',
  others: "{0} other id value(s) of the document tree are also held by more than one element; only the first pair is reported.",
  step4:
    "Step 4: {0} element(s) with a non-blank id in the top-level document tree ({1} element(s) in all), no two with the same value. Template contents, shadow trees and framed documents are not examined, so this never shows that every id in the page is unique.",
} as const;

/** Fingerprint label (3.6, F1): one part, the id of the first element of the pair. */
export const FINGERPRINT_LABEL = "id";

export const definition: CheckDefinition = {
  id: ID,
  version: "1.2.0",
  defaultOptions: {},
  declared: { templates: templatesOf(T), fingerprintLabels: [FINGERPRINT_LABEL], errors: FAMILY_A_ERRORS },
};

interface IdsResult {
  doctype: boolean;
  elements: number;
  collected: number;
  pair: boolean;
  duplicatedValues: number;
}

/** The item's snippet shows the shared id too: it is withheld when the other element's id is not plain. */
function shared(item: SourcedEvidence, other: Source): SourcedEvidence {
  return item.snippet === undefined ? item : { ...item, snippet: { ...item.snippet, sharedIdWith: [other] } };
}

export async function examine(ctx: CheckContext): Promise<CheckRunResult> {
  const main = mainFrameOrFailure(ctx.frames);
  if ("outcome" in main) return main;
  let r: { data: IdsResult; nodes: (ElementHandle | null)[] };
  try {
    r = await evaluateWithNodes<IdsResult>(main.frame, pageExpression("ids"));
  } catch {
    return checkError(READ_FAILED);
  }
  const { data } = r;
  const [a, b] = r.nodes;
  if (!data.doctype) {
    await disposeUnused(r.nodes, new Set());
    return sourced("cannot_tell", [textItem(T.step1)]);
  }
  if (data.pair && a !== null && a !== undefined && b !== null && b !== undefined) {
    // RECORD: "report the first such pair in tree order" does not say how two
    // pairs are ordered. Read here as the earliest element (in tree order)
    // that shares its value with a later element, paired with the first later
    // element holding that value. Which pair is reported never changes the
    // outcome.
    const first = nodeOf(main.frame, a);
    const second = nodeOf(main.frame, b);
    const others = data.duplicatedValues - 1;
    return sourced(
      "fault",
      [
        shared(nodeItem(first, "startTag", T.first, { ...idOf(first), sharedIdWith: [second] }), second),
        shared(nodeItem(second, "startTag", T.second, { ...idOf(second), sharedIdWith: [first] }), first),
        ...(others > 0 ? [textItem(T.others, others)] : []),
      ],
      // DESIGN 3.6 (F1): the first element's id, withheld when either element of the pair is not plain.
      { label: FINGERPRINT_LABEL, parts: [{ ...idOf(first), sharedIdWith: [second] }] },
    );
  }
  await disposeUnused(r.nodes, new Set());
  if (data.pair) return checkError(READ_FAILED);
  return sourced("cannot_tell", [scopeItem(T.step4, data.collected, data.elements)]);
}

export const idDuplicateProvider: CheckProvider = {
  name: "custom/8-2-id-duplicate",
  checks: [definition],
  async run(ctx) {
    return new Map([[ID, await examine(ctx)]]);
  },
};
