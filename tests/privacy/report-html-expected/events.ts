/**
 * H2 event vocabulary. Boundaries survive for attributes, headings and
 * disclosures. Unattributed layout nodes disappear and adjacent text joins.
 * References are counted as the expected positions are visited in reading
 * order. Each reference value comes directly from its named source column.
 */
import type { Reason, Status } from "../../../src/schema/common.ts";
import { HTML_TEXT } from "../../../src/report/html-text.ts";
import { FIXED_TEXT, REASON_LABELS, STATUS_LABELS, type Lang } from "../../../src/report/text.ts";
import { catalogue, shortReasons, themes, type Fixture } from "./fixtures.ts";

export type Event = ["text", string] | ["slot", string, string] | ["open", string, string] | ["end"];
type Value = string | number | boolean | null | undefined;
type Contents = string | (() => void);
type Attributes = Record<string, string>;
type Count = "page" | "decided" | "failures" | "entries" | "tests" | "targets" | "order" | "checks"
  | "results" | "sessions" | "document";
const labels = { ...FIXED_TEXT, ...HTML_TEXT };
type Label = keyof typeof labels;

const chapters = {
  overview: ["Vue d’ensemble", "Overview"],
  failures: ["Échecs relevés", "Failures"],
  manual: ["Vérifications humaines", "Manual review"],
  untested: ["Tests non évalués", "Untested cases"],
  pages: ["Par page", "By page"],
  s6: ["Par critère", "By criterion"],
  s1: ["Périmètre et limites", "Scope and limits"],
  s4: ["Données techniques", "Technical records"],
  s2: ["Légende", "Legend"],
} as const;
type Chapter = keyof typeof chapters;
const booleans = { en: { yes: "yes", no: "no" }, fr: { yes: "oui", no: "non" } };
const letters = { passed: "C", failed: "NC", not_applicable: "NA", needs_review: "NT", not_tested: "NT" };
export const statusClass = {
  passed: "pass", failed: "fail", not_applicable: "na", needs_review: "review", not_tested: "nt",
};
export const keyOrder = Object.keys(letters) as Status[];
export const tallyOrder: Status[] = ["failed", "needs_review", "not_tested", "passed", "not_applicable"];

export function eventStream(data: Fixture, lang: Lang) {
  const events: Event[] = [];
  const copy = (fr: string, en: string) => lang === "fr" ? fr : en;
  const label = (name: Label) => labels[name][lang];
  const title = (id: Chapter) => chapters[id][lang === "fr" ? 0 : 1];
  const reason = (code: Reason) => shortReasons[code][lang === "fr" ? 0 : 1];
  const why = (code: Reason) => REASON_LABELS[code][lang];
  const word = (status: Status) => STATUS_LABELS[status][lang];
  const plural = (n: number, one: string, many = one + "s") => n === 1 ? one : many;
  const targets = (n: number) => plural(n, copy("cible", "target"));
  const entries = (n: number) => plural(n, copy("entrée", "entry"), copy("entrées", "entries"));

  function text(value: string) {
    const prev = events.at(-1);
    if (prev?.[0] === "text") prev[1] += value;
    else if (value) events.push(["text", value]);
  }
  function fixed(...keys: Label[]) {
    for (const k of keys) text(label(k));
  }
  function open(tag: string, attrs: Attributes) {
    events.push(["open", tag, JSON.stringify(Object.entries(attrs).sort())]);
  }
  function end() {
    events.push(["end"]);
  }
  function slot(path: string, value: Value, absent: Label = "notSet") {
    if (value == null) return fixed(absent);
    const decoded = typeof value === "boolean" ? booleans[lang][value ? "yes" : "no"]
      : String(value).replace(/[␀\0]/g, c => c === "␀" ? "␀␀" : "␀0");
    events.push(["slot", path, decoded]);
  }
  function field(key: Label, path: string, value: Value) {
    fixed(key);
    slot(path, value);
  }

  const references = {
    page: data.pages.map(p => p.id),
    target: data.executions.map(t => t.targetId),
    state: data.executions.map(t => t.targetId.split("/")[1]!),
    process: data.processes.map(p => p.name),
    processid: data.processes.map(p => p.id),
    outside: data.outside,
    document: data.run.sample.documents.map(d => d.url),
    check: data.run.observations.map(o => o.checkId),
    criterion: catalogue.map(c => c.id),
    title: catalogue.map(c => c.title),
    theme: themes.map(t => t.name),
    test: catalogue.flatMap(c => c.tests),
  };
  const uses = new Map<string, number>();
  function next(key: string) {
    const position = uses.get(key) ?? 0;
    uses.set(key, position + 1);
    return position;
  }
  function ref(role: keyof typeof references, i: number) {
    const source = `ref-${role}[${i}]`;
    const value = references[role][i];
    if (value === undefined) throw new Error("H2 missing reference source " + source);
    slot(`${source}-use[${next(source)}]`, value);
    // Distinguish exact names at every reading position. S4 already names
    // each process by both ID and name in its original inventory slots.
    if (role === "process" && references.process.some((name, j) => j !== i && name === value)) {
      text(" · ");
      ref("processid", i);
    }
  }
  function count(role: Count, n: number) {
    slot(`count-${role}[${next(role)}]`, n);
  }
  function sequence<T>(items: readonly T[], separator: string, visit: (item: T, i: number) => void) {
    items.forEach((item, i) => {
      if (i) text(separator);
      visit(item, i);
    });
  }
  function values(prefix: string, items: readonly string[]) {
    if (!items.length) fixed("none");
    sequence(items, ", ", (item, i) => slot(`${prefix}[${i}]`, item));
  }
  function node(tag: string, attrs: Attributes, inside: Contents) {
    open(tag, attrs);
    if (typeof inside === "string") text(inside);
    else inside();
    end();
  }
  const span = (cls: string, children: Contents = "") => node("span", { class: cls }, children);
  const hidden = (children: Contents) => span("vh", children);
  const p = (cls: string, children: Contents, id?: string) =>
    node("p", id ? { class: cls, id } : { class: cls }, children);
  const section = (cls: string, children: Contents, id?: string) =>
    node("section", id ? { class: cls, id } : { class: cls }, children);
  const heading = (level: 1 | 2 | 3 | 4, children: Contents, attrs: Attributes = {}) =>
    node("h" + level, attrs, children);
  const chip = (status: Status) => span("tag " + statusClass[status], letters[status] + " " + word(status));
  const french = (role: "theme" | "title", i: number) => node("span", { lang: "fr" }, () => ref(role, i));
  function link(id: string, children: Contents, cls?: string) {
    const href = "#" + id;
    node("a", cls ? { href, class: cls } : { href }, children);
  }
  function back() {
    link("overview", () => { span("up"); text(title("overview")); }, "backTop");
  }
  function fold(cls: string, summary: Contents, body: Contents, id?: string) {
    node("details", id ? { class: cls, id } : { class: cls }, () => {
      node("summary", {}, () => {
        span("chev");
        if (typeof summary === "string") text(summary);
        else summary();
      });
      if (typeof body === "string") text(body);
      else body();
    });
  }
  function chapter(id: Chapter, body: () => void, lead?: Contents) {
    section("chapter ", () => {
      section("chapterHead", () => { heading(2, title(id)); back(); });
      if (lead) p("lead", lead);
      body();
    }, id);
  }
  function failureCount(n: number) {
    count("failures", n);
    text(" " + plural(n, copy("échec local", "local failure"), copy("échecs locaux", "local failures")));
  }
  return {
    events, lang, copy, label, title, reason, why, word, plural, targets, entries, text, fixed, open, end, slot,
    field, ref, count, sequence, values, node, span, hidden, p, section, heading, chip, french, link, back,
    fold, chapter, failureCount,
  };
}

export type Stream = ReturnType<typeof eventStream>;
