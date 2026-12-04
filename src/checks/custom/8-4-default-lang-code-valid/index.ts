/**
 * `custom/8-4-default-lang-code-valid` (RGAA test 8.4.1, the validity
 * condition only). Implements the record in
 * `src/rulesets/rgaa-4.1.2/checks.json` as written:
 *
 * - Scope: the html element of the top-level document, with the document
 *   types, required attributes and reading of xml:lang of
 *   `custom/8-3-default-lang-present` (`../family-a/document-type.ts`).
 * - For each required attribute present: empty or with leading or trailing
 *   whitespace, cannot_tell for it; otherwise the part before the first
 *   hyphen is compared, ignoring ASCII case, with the pinned ISO 639 list
 *   (`iso-639-codes.json`, derived by `derive.ts`); fault when it is not in it.
 * - None of the required attributes: cannot_tell.
 * - Page result: fault if any required attribute has a fault; no_fault when
 *   every required attribute is present and in the list; otherwise
 *   cannot_tell. Never inapplicable.
 */
import { readFileSync } from "node:fs";
import type { CheckId } from "../../../schema/index.ts";
import type { CheckContext, CheckDefinition, CheckProvider, CheckRunResult, NoteSlot, Source, SourcedEvidence, SourcedNote } from "../../types.ts";
import { TYPE_ENUMERATIONS, TYPE_TEMPLATES, attributeValue, documentType, requiredAttributes } from "../family-a/document-type.ts";
import type { DocInfo, LangAttribute } from "../family-a/document-type.ts";
import { derivable, typeItem } from "../family-a/lang-items.ts";
import { inFrame } from "../family-a/page.ts";
import { FAMILY_A_ERRORS, READ_FAILED, checkError, mainFrameOrFailure, rootElement } from "../family-a/result.ts";
import { attr, enumValue, locator, nodeOf, note, sourced, startTag, templatesOf, textItem } from "../sourced.ts";
import { LIST_FILE } from "./derive.ts";
import type { CodeList } from "./derive.ts";

export const ID: CheckId = "custom/8-4-default-lang-code-valid";

const list = JSON.parse(readFileSync(LIST_FILE, "utf8")) as CodeList;
const CODES: ReadonlySet<string> = new Set(list.codes);

export const LANGUAGE_CODE_LIST = Object.freeze({
  version: list.version,
  ianaRegistryFileDate: list.sources.ianaRegistry.fileDate,
  ianaRegistrySha256: list.sources.ianaRegistry.sha256,
  locIso6392Sha256: list.sources.locIso6392.sha256,
  count: list.count,
});

const LIST = `the pinned ISO 639 list ${list.version}, ${list.count} codes`;

/** Note templates (declared). Attribute values reach a note only through an `attr` derivation on the html element. */
export const T = {
  fault: `Attribute {0}="{1}": the part before the first hyphen is not in ${LIST}.`,
  faultXmlNs: `Attribute {0} (XML namespace): the part before the first hyphen of its value is not in ${LIST}.`,
  none: "The html element has none of the required attributes. The default language may be given on each text element instead, which this check does not examine, or be missing, in which case the test does not apply.",
  valid: `The html element of the top-level document: every required attribute is present and its code is in ${LIST}.`,
  mixed: "The html element of the top-level document: at least one required attribute is absent or cannot be judged, and none has a code outside the list.",
  cannotTell: 'Attribute {0}="{1}": cannot tell, {2}.',
  cannotTellXmlNs: "Attribute {0} (XML namespace): cannot tell, {1}.",
  inList: 'Attribute {0}="{1}": its code is in the list.',
  inListXmlNs: "Attribute {0} (XML namespace): its code is in the list.",
} as const;

const WHY = ["its value is empty", "its value has leading or trailing whitespace"] as const;

export const definition: CheckDefinition = {
  id: ID,
  version: "1.1.0",
  defaultOptions: { languageCodeList: LANGUAGE_CODE_LIST },
  declared: {
    templates: templatesOf(T, TYPE_TEMPLATES),
    fingerprintLabels: ["lang", "xml:lang"],
    enumerations: { ...TYPE_ENUMERATIONS, why: WHY },
    errors: FAMILY_A_ERRORS,
  },
};

function asciiLower(s: string): string {
  return s.replace(/[A-Z]/g, (c) => c.toLowerCase());
}

/** The part of the value before the first hyphen, or the whole value. */
export function primaryPart(value: string): string {
  const i = value.indexOf("-");
  return i < 0 ? value : value.slice(0, i);
}

/** Whether `code` is in the pinned list, ignoring ASCII case. */
export function inList(code: string): boolean {
  return CODES.has(asciiLower(code));
}

type AttributeVerdict = { name: LangAttribute; value: string } & (
  | { verdict: "absent" }
  | { verdict: "cannot_tell"; why: string }
  | { verdict: "fault"; code: string }
  | { verdict: "valid"; code: string }
);

function judge(name: LangAttribute, value: string | null): AttributeVerdict {
  if (value === null) return { name, value: "", verdict: "absent" };
  if (value.length === 0) return { name, value, verdict: "cannot_tell", why: "its value is empty" };
  // RECORD: "leading or trailing whitespace" does not say which whitespace;
  // any Unicode white space is counted (JavaScript \s), the wider reading,
  // which can only make the check abstain.
  if (/^\s|\s$/u.test(value)) return { name, value, verdict: "cannot_tell", why: "its value has leading or trailing whitespace" };
  const code = primaryPart(value);
  return inList(code) ? { name, value, verdict: "valid", code } : { name, value, verdict: "fault", code };
}

/** A note on one attribute: the template with the value, or its XML-namespace form without it. */
function attributeNote(doc: DocInfo, name: LangAttribute, html: Source | null, withValue: string, withoutValue: string, ...rest: NoteSlot[]): SourcedNote {
  if (html !== null && derivable(doc, name)) return note(withValue, enumValue("attribute", name), attr(html, name), ...rest);
  return note(withoutValue, enumValue("attribute", name), ...rest);
}

export async function examine(ctx: CheckContext): Promise<CheckRunResult> {
  const main = mainFrameOrFailure(ctx.frames);
  if ("outcome" in main) return main;
  let doc: DocInfo;
  let root;
  try {
    doc = await inFrame<DocInfo>(main.frame, "doc-info");
    root = await rootElement(main.frame);
  } catch {
    return checkError(READ_FAILED);
  }
  const html: Source | null = root === null ? null : nodeOf(main.frame, root);
  const htmlItem = (kind: "dom_node" | "scope_examined", n: SourcedEvidence["note"]): SourcedEvidence =>
    html === null ? { kind: "text", ...(n === undefined ? {} : { note: n }) } : { kind, snippet: startTag(html), locator: locator(html), ...(n === undefined ? {} : { note: n }) };
  const type = documentType(doc);
  const required = requiredAttributes(type);
  const verdicts = required.map((name) => judge(name, attributeValue(doc, name)));

  const faults = verdicts.filter((v): v is Extract<AttributeVerdict, { verdict: "fault" }> => v.verdict === "fault");
  if (faults.length > 0) {
    const first = faults[0] as Extract<AttributeVerdict, { verdict: "fault" }>;
    const evidence = faults.map((f) => htmlItem("dom_node", attributeNote(doc, f.name, html, T.fault, T.faultXmlNs)));
    // The fingerprint's part is the attribute's whole value, derived (3.6); not derivable in the XML namespace.
    const parts = html !== null && derivable(doc, first.name) ? [attr(html, first.name)] : [];
    if (html === null) await root?.dispose();
    return sourced("fault", [...evidence, typeItem(doc)], { label: first.name, parts });
  }
  if (verdicts.every((v) => v.verdict === "absent")) {
    await root?.dispose();
    return sourced("cannot_tell", [textItem(T.none), typeItem(doc)]);
  }
  if (verdicts.every((v) => v.verdict === "valid")) {
    return sourced("no_fault", [
      htmlItem("scope_examined", note(T.valid)),
      ...verdicts.map((v) => ({ kind: "text" as const, note: attributeNote(doc, v.name, html, T.inList, T.inListXmlNs) })),
      typeItem(doc),
    ]);
  }
  const items: SourcedEvidence[] = verdicts.map((v) => {
    switch (v.verdict) {
      case "absent":
        return textItem(TYPE_TEMPLATES.absent, enumValue("attribute", v.name));
      case "cannot_tell":
        return { kind: "text", note: attributeNote(doc, v.name, html, T.cannotTell, T.cannotTellXmlNs, enumValue("why", v.why)) };
      default:
        return { kind: "text", note: attributeNote(doc, v.name, html, T.inList, T.inListXmlNs) };
    }
  });
  return sourced("cannot_tell", [htmlItem("dom_node", note(T.mixed)), ...items, typeItem(doc)]);
}

export const langCodeValidProvider: CheckProvider = {
  name: "custom/8-4-default-lang-code-valid",
  checks: [definition],
  async run(ctx) {
    return new Map([[ID, await examine(ctx)]]);
  },
};
