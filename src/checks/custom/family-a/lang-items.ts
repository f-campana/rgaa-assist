/**
 * Sourced evidence items about the document type and the language attributes
 * of the html element, shared by 8.3.1 and 8.4.1. Attribute values reach a
 * note only through an `attr` derivation on the html element.
 */
import type { Source, SourcedEvidence } from "../../types.ts";
import { attr, enumValue, textItem } from "../sourced.ts";
import { TYPE_TEMPLATES, attributeValue, contentTypeValue, describeType, documentType, requiredAttributes } from "./document-type.ts";
import type { DocInfo, LangAttribute } from "./document-type.ts";

/** "Document type …, requiring …" */
export function typeItem(doc: DocInfo): SourcedEvidence {
  const type = documentType(doc);
  return textItem(
    TYPE_TEMPLATES.type,
    enumValue("documentType", describeType(type)),
    enumValue("contentType", contentTypeValue(doc.contentType)),
    enumValue("required", requiredAttributes(type).join(" and ")),
  );
}

/** True when the attribute's value can be derived (an attribute in no namespace). */
export function derivable(doc: DocInfo, name: LangAttribute): boolean {
  return name === "lang" || doc.contentType === "text/html";
}

/** One item for a required attribute: absent, its value (derived), or present in the XML namespace. */
export function attributeItem(doc: DocInfo, name: LangAttribute, html: Source): SourcedEvidence {
  const v = attributeValue(doc, name);
  if (v === null) return textItem(TYPE_TEMPLATES.absent, enumValue("attribute", name));
  // In an XML document xml:lang is in the XML namespace; the engine's `attr` derivation reads attributes in no namespace.
  if (!derivable(doc, name)) return textItem(TYPE_TEMPLATES.xmlNs, enumValue("attribute", name));
  return textItem(TYPE_TEMPLATES.value, enumValue("attribute", name), attr(html, name));
}

/** The type item, then one item per required attribute. */
export function langItems(doc: DocInfo, html: Source): SourcedEvidence[] {
  return [typeItem(doc), ...requiredAttributes(documentType(doc)).map((n) => attributeItem(doc, n, html))];
}
