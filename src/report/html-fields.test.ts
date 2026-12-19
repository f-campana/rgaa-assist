import { describe, expect, it } from "vitest";
import { fields, numberOccurrences } from "./html-fields.ts";

describe("Repeated labels in a static report", () => {
  it("numbers uses per role and source in final reading order, independent of assembly order", () => {
    const { slot } = fields("fr");
    const page = slot("ref-page[9]", "index");
    const earlier = slot("ref-page[0]", "home") + slot("count-page", 1) + slot("ref-target[9]", "index/initial");
    const late = slot("count-page", 10);
    expect(numberOccurrences(page + earlier + late + page)).toBe(
      '<span data-slot="ref-page[9]-use[0]">index</span>'
      + '<span data-slot="ref-page[0]-use[0]">home</span><span data-slot="count-page[0]">1</span>'
      + '<span data-slot="ref-target[9]-use[0]">index/initial</span><span data-slot="count-page[1]">10</span>'
      + '<span data-slot="ref-page[9]-use[1]">index</span>',
    );
    expect(numberOccurrences(page)).toBe('<span data-slot="ref-page[9]-use[0]">index</span>');
  });

  it("leaves marker-like content inside a value untouched", () => {
    const { slot } = fields("en");
    const snippet = slot("example", '<span data-slot="count-page">1</span><span data-slot="ref-page[0]">');
    const html = numberOccurrences(snippet + slot("ref-page[0]", "p") + slot("count-page", 1));
    expect(html).toBe(snippet + '<span data-slot="ref-page[0]-use[0]">p</span><span data-slot="count-page[0]">1</span>');
  });
});
