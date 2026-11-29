/**
 * `custom/11-1-field-label-mechanism` (RGAA test 11.1.1). Implements the
 * record's `examines` text in `src/rulesets/rgaa-4.1.2/checks.json`.
 *
 * Form fields as the glossary lists them, in every document and shadow
 * tree (`scan.js`, `fieldClass`). Elements the record names as never
 * faulted (inputs of other types, option, optgroup, datalist, roles option,
 * checkbox, radio and switch, a combobox containing an input, a listbox a
 * combobox controls or owns) are cannot_tell. Per remaining field, in order:
 * (1) not rendered, or aria-hidden="true" or inert on it or an ancestor: cannot_tell.
 * (2) no aria-labelledby, aria-label or title attribute, no label in its labels list or
 *     with for equal to its id in its tree, and no label ancestor: fault.
 * (3) otherwise: cannot_tell.
 * Page: fault if any field has one; otherwise cannot_tell if there is any field; otherwise inapplicable.
 *
 * RECORD: "explicit role of ..." is read as the first token of the role attribute, compared
 * ignoring ASCII case (the record of 11.8.2 states that rule; this one does not say).
 * RECORD: "a combobox" whose aria-controls or aria-owns names a listbox is read as an element with
 * an explicit role=combobox or an <input list> (whose implicit role is combobox). This can only
 * remove faults.
 */
import type { CheckDefinition, CheckResult } from "../../types.ts";
import type { CheckId } from "../../../schema/index.ts";
import type { PageRead } from "../family-c/read.ts";
import { assemble, declaredFor, familyTemplates, partsOf } from "../family-c/result.ts";
import type { Verdict } from "../family-c/result.ts";

export const CHECK_ID = "custom/11-1-field-label-mechanism" as CheckId;

/** Classes of elements the record never faults (`scan.js`, `fieldClass`), the enumeration `never`. */
export const NEVER: readonly string[] = [
  "input of another type",
  "option",
  "optgroup",
  "datalist",
  "role option",
  "role checkbox",
  "role radio",
  "role switch",
  "role combobox containing an input",
  "role listbox controlled or owned by a combobox",
];

const MECHANISMS = ["aria-labelledby", "aria-label", "title", "an associated label", "a label ancestor"] as const;
/** Every non-empty combination of mechanisms, in order, joined as step (3) names them: the enumeration `present`. */
export const PRESENT: readonly string[] = Array.from({ length: 31 }, (_, i) => MECHANISMS.filter((_m, j) => ((i + 1) >> j) & 1).join(", "));

/** Branch notes (declared templates). */
export const B = {
  never: "Not decided by the record ({0}): it may take a name from its content or another element, which no route of the test names.",
  step3: "Step (3): it has {0}; the check does not decide whether a present mechanism is sufficient.",
  b1: "Step (1): the field is not rendered.",
  b2: 'Step (1): aria-hidden="true" on the field or an ancestor.',
  b3: "Step (1): the field is inert.",
  b4: "The frame element hosting this document could not be read, so step (1) cannot be ruled out.",
  b5: "Its labelling attributes could not be read.",
  b6: "Step (2): no aria-labelledby, aria-label or title attribute, no associated label, and no label ancestor; every condition of the test needs one of these.",
} as const;

const TEMPLATES = familyTemplates("form field(s) and related element(s)");

export const definition: CheckDefinition = {
  id: CHECK_ID,
  version: "1.1.0",
  defaultOptions: { listCap: 50 },
  declared: declaredFor(B, TEMPLATES, { never: NEVER, present: PRESENT }),
};

export async function derive(read: PageRead, options: Readonly<Record<string, unknown>>): Promise<CheckResult> {
  const listCap = typeof options["listCap"] === "number" ? options["listCap"] : 50;
  const { parts, unread } = partsOf(read, (f) => f.scan?.fields);
  const verdicts: Verdict[] = [];
  // Elements the record never faults (options of a long list, for example) are listed after the
  // fields, so that they do not crowd the fields out of a capped list.
  const never: Verdict[] = [];
  for (const { frame, value } of parts) {
    for (const el of value) {
      const v = (kind: Verdict["kind"], branch: string): void => {
        verdicts.push({ kind, branch, frame, element: el });
      };
      if (el.cls.startsWith("never:")) {
        never.push({
          kind: "cannot_tell",
          frame,
          element: el,
          branch: B.never,
          slots: [{ enumeration: "never", value: el.cls.slice("never:".length) }],
        });
        continue;
      }
      if (el.notRendered === true) {
        v("cannot_tell", B.b1);
        continue;
      }
      if (el.ariaHidden === true) {
        v("cannot_tell", B.b2);
        continue;
      }
      if (el.inert === true) {
        v("cannot_tell", B.b3);
        continue;
      }
      if (!frame.host.known) {
        v("cannot_tell", B.b4);
        continue;
      }
      const m = el.mechanisms;
      if (m === undefined) {
        v("cannot_tell", B.b5);
        continue;
      }
      if (!m.ariaLabelledby && !m.ariaLabel && !m.title && !m.labelsList && !m.labelAncestor) {
        v("fault", B.b6);
        continue;
      }
      const present = [
        m.ariaLabelledby ? "aria-labelledby" : "",
        m.ariaLabel ? "aria-label" : "",
        m.title ? "title" : "",
        m.labelsList ? "an associated label" : "",
        m.labelAncestor ? "a label ancestor" : "",
      ].filter((x) => x !== "");
      verdicts.push({ kind: "cannot_tell", branch: B.step3, slots: [{ enumeration: "present", value: present.join(", ") }], frame, element: el });
    }
  }
  verdicts.push(...never);
  return assemble(
    { checkId: CHECK_ID, verdicts, unread, templates: TEMPLATES, listCap },
    read,
    (f) => f.scan?.fields.ok === true,
  );
}
