import type { CountRole } from "./slots.ts";
import { HTML_TEXT } from "./html-text.ts";
import { FIXED_TEXT, REASON_LABELS, type Lang, type ReasonCode } from "./text.ts";

const LABELS = { ...FIXED_TEXT, ...HTML_TEXT };
type Key = keyof typeof LABELS;
type Value = string | number | boolean | null | undefined;

export function escapeText(text: string): string {
  return text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll("\r", "&#13;");
}

/** Only fixed labels and generated paths enter markup. Run values enter via slot alone. */
export function fields(lang: Lang) {
  const label = (key: Key) => escapeText(LABELS[key][lang]);
  function slot(path: string, value: Value, fallback: Key = "notSet"): string {
    if (value === undefined || value === null) return `<em>${label(fallback)}</em>`;
    // HTML cannot parse U+0000 even via a character reference. Reserve ␀
    // as an escape and double literal occurrences so this is reversible.
    const text = typeof value === "boolean" ? label(value ? "yes" : "no")
      : escapeText(String(value).replaceAll("␀", "␀␀").replaceAll("\0", "␀0"));
    return `<span data-slot="${path}">${text}</span>`;
  }
  const number = (role: CountRole, n: number) => slot("count-" + role, n);
  const pair = (key: Key, html: string) => `<dt>${label(key)}</dt><dd>${html}</dd>`;
  const field = (key: Key, path: string, value: Value) => pair(key, slot(path, value));
  const reason = (path: string, code: ReasonCode) => `${slot(path, code)} · ${escapeText(REASON_LABELS[code][lang])}`;
  function list<T>(prefix: string, values: readonly T[], item: (path: string, value: T, i: number) => string): string {
    if (!values.length) return `<em>${label("none")}</em>`;
    return "<ul>" + values.map((value, i) => {
      const path = `${prefix}[${i}]`;
      return `<li id="${path}">${item(path, value, i)}</li>`;
    }).join("") + "</ul>";
  }
  const values = (key: Key, prefix: string, items: readonly string[]) =>
    pair(key, list(prefix, items, (path, value) => slot(path, value)));
  return { label, slot, number, pair, field, reason, list, values };
}

/** A section can be built before its heading, or reused in two places. Assign
 * each repeat its own ordinal only after assembly. Match entire generated
 * opening tags. A value always escapes "<" and cannot produce one. */
export function numberOccurrences(html: string): string {
  const next = new Map<string, number>();
  return html.replace(/<span data-slot="(ref-[a-z]+\[\d+\]|count-[a-z]+)">/g, (_, base: string) => {
    const i = next.get(base) ?? 0;
    next.set(base, i + 1);
    const prefix = base.startsWith("ref-") ? base + "-use" : base;
    return `<span data-slot="${prefix}[${i}]">`;
  });
}
