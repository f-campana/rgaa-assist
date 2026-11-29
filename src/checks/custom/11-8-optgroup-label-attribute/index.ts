/**
 * `custom/11-8-optgroup-label-attribute` (RGAA test 11.8.2). Implements the
 * record's `examines` text in `src/rulesets/rgaa-4.1.2/checks.json`.
 *
 * Every <optgroup> with a <select> ancestor, in every document and shadow
 * tree; S is its nearest <select> ancestor. Per optgroup O, in order:
 * (1) S is not inside a form (no flat-tree ancestor that is a form or has role form, null form owner): cannot_tell.
 * (2) S is not rendered, not exposed, or not visible (opacity 0, or no part at least 4 px square
 *     inside the page's scrollable area and every clipping ancestor): cannot_tell.
 * (3) O's parent is not S: cannot_tell.
 * (4) O has a hidden attribute, computed display none, aria-hidden="true" or inert: cannot_tell.
 * (5) O has a <legend> child: cannot_tell.
 * (6) O has a label attribute, whatever its value: holds.
 * (7) otherwise: fault.
 *
 * RECORD: "inside every clipping ancestor" is computed from overflow (and paint containment) of
 * the ancestors in S's containing-block chain, the CSS clip property, and clip-path inset().
 * Visibility needs positive evidence (Q59): any style that can hide S and that the check does not
 * measure makes visibility unknown, so step (2) gives cannot_tell, unless the measured part is
 * already under 4 pixels square. On S, any flat-tree ancestor or a hosting frame element: a
 * clip-path other than inset() (Q57); a clip-path (inset() included) or clip on an ancestor off
 * the containing-block chain; a mask; filter or backdrop-filter; opacity below 1; a transform
 * other than an axis-aligned translation or scale (rotation, skew, 3D, rotate, motion path). Also
 * S fixed to the viewport and outside it, S outside the visible part of a document whose viewport cannot scroll (overflow hidden or clip
 * on its root or body, scrolling="no" on its frame element), and S in such a document when a
 * hosting frame element is shown only in part.
 * RECORD: for S inside a frame, the frame elements that host its document count as ancestors for
 * opacity, and S is not visible when such a frame element is not visible by the same rule. The
 * record speaks of "the page's scrollable area" without saying how frames enter it.
 */
import type { CheckDefinition, CheckResult } from "../../types.ts";
import type { CheckId } from "../../../schema/index.ts";
import type { PageRead } from "../family-c/read.ts";
import { assemble, declaredFor, exposure, familyTemplates, partsOf } from "../family-c/result.ts";
import type { SlotSpec, Verdict } from "../family-c/result.ts";
import type { Unmeasured } from "../family-c/scan.js";

export const CHECK_ID = "custom/11-8-optgroup-label-attribute" as CheckId;

/** Branch notes (declared templates). */
export const B = {
  b1: "Its select element could not be read.",
  b2: "The frame element hosting this document could not be read, so step (2) cannot be ruled out.",
  b3: "Step (3): the optgroup's parent is not its select (it is nested in another element of the list).",
  b4: 'Step (4): the optgroup has a hidden attribute, computed display none, aria-hidden="true" or inert.',
  b5: "Step (5): the optgroup has a legend child, a labelling form the RGAA 4.1.2 text does not consider.",
  b6: "Step (6): the optgroup has a label attribute.",
  b7: "Step (7): the optgroup has no label attribute.",
} as const;

/** Branch notes about the select (declared templates); {0} is the select's locator, derived by the engine. */
export const S = {
  s1: 'Step (1): its select ({0}) is not inside a form (no form or role=form ancestor, no form owner); criterion 11.8 is asked of each form.',
  s2: 'Step (2): its select ({0}) is not rendered.',
  s3: 'Step (2): its select ({0}) is not exposed (aria-hidden="true" or inert on it, an ancestor or a hosting frame element).',
  s4: 'Step (2): its select ({0}) is not visible (computed opacity 0 on it or an ancestor).',
  s5: 'Step (2): whether its select ({0}) is visible is not known: {1}.',
  s6: "Step (2): its select ({0}) is not visible (no part at least 4 pixels square inside the page's scrollable area and every clipping ancestor).",
  s7: 'Step (2): its select ({0}) is absent or ignored in the accessibility tree.',
  s8: 'The accessibility node of its select ({0}) could not be read, so step (2) cannot be ruled out.',
} as const;

const TEMPLATES = familyTemplates("optgroup element(s) in a select");


/** What step (2) says for each style or situation the check does not measure. */
const UNMEASURED: Record<Unmeasured, string> = {
  "clip-path": "a clip-path the check does not measure (a shape other than inset(), a box keyword, url(), or an unparsed value) on it, an ancestor or a hosting frame element",
  "off-chain": "a clip-path or clip on an ancestor outside its containing-block chain (or that of a hosting frame element), not measured there",
  mask: "a mask on it, an ancestor or a hosting frame element",
  filter: "a filter or backdrop-filter on it, an ancestor or a hosting frame element",
  opacity: "an opacity below 1 on it, an ancestor or a hosting frame element",
  transform: "a transform the check does not resolve (rotation, skew, 3D, rotate, motion path) on it, an ancestor or a hosting frame element",
  fixed: "it or a hosting frame element is fixed to the viewport and lies outside it, where scrolling never brings it",
  "no-scroll": "it or a hosting frame element lies outside the visible part of a document that cannot scroll",
  "partial-frame": "its document cannot scroll and a hosting frame element is shown only in part",
};

/** Every combination of unmeasured reasons, joined in `Unmeasured` order: the enumeration `unmeasured`. */
const UNMEASURED_KEYS = Object.keys(UNMEASURED) as Unmeasured[];
const UNMEASURED_ENUM: readonly string[] = [
  "a style the check does not measure",
  ...Array.from({ length: (1 << UNMEASURED_KEYS.length) - 1 }, (_, i) =>
    UNMEASURED_KEYS.filter((_k, j) => ((i + 1) >> j) & 1)
      .map((k) => UNMEASURED[k])
      .join("; "),
  ),
];
function unmeasuredValue(list: readonly Unmeasured[]): string {
  const set = new Set(list);
  return (
    UNMEASURED_KEYS.filter((k) => set.has(k))
      .map((k) => UNMEASURED[k])
      .join("; ") || "a style the check does not measure"
  );
}

export const definition: CheckDefinition = {
  id: CHECK_ID,
  version: "1.1.0",
  defaultOptions: { listCap: 50 },
  declared: declaredFor({ ...B, ...S }, TEMPLATES, { unmeasured: UNMEASURED_ENUM }),
};

export async function derive(read: PageRead, options: Readonly<Record<string, unknown>>): Promise<CheckResult> {
  const listCap = typeof options["listCap"] === "number" ? options["listCap"] : 50;
  const { parts, unread } = partsOf(read, (f) => f.scan?.optgroups);
  const verdicts: Verdict[] = [];
  for (const { frame, value } of parts) {
    for (const o of value.groups) {
      const s = value.selects[o.select];
      // An optgroup is protected like an option (privacy design 2.1): its snippet, locator and
      // attributes are withheld. The evidence is therefore given on its select (start tag and
      // locator), so that the branch note survives; the optgroup's descriptor still orders the
      // fingerprint.
      const at = { ref: s === undefined ? o.ref : s.ref, descriptor: o.descriptor };
      const v = (kind: Verdict["kind"], branch: string): void => {
        verdicts.push({ kind, branch, frame, element: at });
      };
      if (s === undefined) {
        v("cannot_tell", B.b1);
        continue;
      }
      const sv = (template: string, ...extra: SlotSpec[]): void => {
        verdicts.push({ kind: "cannot_tell", branch: template, slots: [{ locatorOfRef: s.ref }, ...extra], frame, element: at });
      };
      if (!s.inForm) {
        sv(S.s1);
        continue;
      }
      if (s.notRendered) {
        sv(S.s2);
        continue;
      }
      if (s.ariaHidden || s.inert) {
        sv(S.s3);
        continue;
      }
      if (s.opacityZero) {
        sv(S.s4);
        continue;
      }
      if (s.visible === null) {
        const why = unmeasuredValue(s.unmeasured);
        sv(S.s5, { enumeration: "unmeasured", value: why });
        continue;
      }
      if (s.visible === false) {
        sv(S.s6);
        continue;
      }
      if (!frame.host.known) {
        v("cannot_tell", B.b2);
        continue;
      }
      const exposed = exposure(frame, s.ax);
      if (exposed === false) {
        sv(S.s7);
        continue;
      }
      if (exposed === null) {
        sv(S.s8);
        continue;
      }
      if (!o.parentIsSelect) {
        v("cannot_tell", B.b3);
        continue;
      }
      if (o.hiddenAttr || o.displayNone || o.ariaHidden || o.inertAttr) {
        v("cannot_tell", B.b4);
        continue;
      }
      if (o.legendChild) {
        v("cannot_tell", B.b5);
        continue;
      }
      if (o.hasLabel) {
        v("ok", B.b6);
        continue;
      }
      v("fault", B.b7);
    }
  }
  return assemble(
    { checkId: CHECK_ID, verdicts, unread, templates: TEMPLATES, listCap, shape: "startTag" },
    read,
    (f) => f.scan?.optgroups.ok === true,
  );
}
