/**
 * `custom/2-1-frame-title-attribute` (RGAA test 2.1.1). Implements the
 * record's `examines` text in `src/rulesets/rgaa-4.1.2/checks.json`.
 *
 * Every iframe and frame element of every document and shadow tree. Per
 * element, in the record's order:
 * (1) title attribute with a non-whitespace character: holds.
 * (2) title attribute empty or only whitespace: cannot_tell.
 * (3) no title, aria-hidden="true" on it, an ancestor or a hosting frame element: cannot_tell.
 * (4) no title, not rendered, or not exposed in the accessibility tree (inert included): cannot_tell.
 * (5) otherwise: fault. aria-label, aria-labelledby and role are ignored.
 */
import type { CheckDefinition, CheckResult } from "../../types.ts";
import type { CheckId } from "../../../schema/index.ts";
import type { PageRead } from "../family-c/read.ts";
import { assemble, declaredFor, exposure, familyTemplates, partsOf } from "../family-c/result.ts";
import type { Verdict } from "../family-c/result.ts";

export const CHECK_ID = "custom/2-1-frame-title-attribute" as CheckId;

/** Branch notes (declared templates). */
export const B = {
  b1: "Step (1): the title attribute has a non-whitespace character.",
  b2: "Step (2): the title attribute is empty or only whitespace; the wording asks for the attribute, the glossary defines the title as its content.",
  b3: 'Step (3): no title attribute, and aria-hidden="true" on it, an ancestor or a hosting frame element; whether it is a technical frame needs judgment.',
  b4: "Step (4): no title attribute, and not rendered (display none, visibility hidden or collapse, or inside a frame that is not rendered).",
  b5: "Step (4): no title attribute, and inert (on it, an ancestor or a hosting frame element), so not exposed in the accessibility tree.",
  b6: "No title attribute; the frame element hosting this document could not be read, so steps (3) and (4) cannot be ruled out.",
  b7: "Step (4): no title attribute, and absent or ignored in the accessibility tree.",
  b8: "No title attribute; its node in the accessibility tree could not be read, so step (4) cannot be ruled out.",
  b9: "Step (5): no title attribute; rendered, exposed in the accessibility tree, not hidden with aria-hidden.",
} as const;

const TEMPLATES = familyTemplates("frame element(s) (iframe, frame)");

export const definition: CheckDefinition = {
  id: CHECK_ID,
  version: "1.1.0",
  defaultOptions: { listCap: 50 },
  declared: declaredFor(B, TEMPLATES),
};

export async function derive(read: PageRead, options: Readonly<Record<string, unknown>>): Promise<CheckResult> {
  const listCap = typeof options["listCap"] === "number" ? options["listCap"] : 50;
  const { parts, unread } = partsOf(read, (f) => f.scan?.frames);
  const verdicts: Verdict[] = [];
  for (const { frame, value } of parts) {
    for (const el of value) {
      const v = (kind: Verdict["kind"], branch: string): void => {
        verdicts.push({ kind, branch, frame, element: el });
      };
      if (el.title === "text") v("ok", B.b1);
      else if (el.title === "blank")
        v("cannot_tell", B.b2);
      else if (el.ariaHidden === true)
        v("cannot_tell", B.b3);
      else if (el.notRendered === true) v("cannot_tell", B.b4);
      else if (el.inert === true) v("cannot_tell", B.b5);
      else if (!frame.host.known) v("cannot_tell", B.b6);
      else {
        const exposed = exposure(frame, el.ax);
        if (exposed === false) v("cannot_tell", B.b7);
        else if (exposed === null) v("cannot_tell", B.b8);
        else v("fault", B.b9);
      }
    }
  }
  return assemble(
    { checkId: CHECK_ID, verdicts, unread, templates: TEMPLATES, listCap, frameUrlPart: true },
    read,
    (f) => f.scan?.frames.ok === true,
  );
}
