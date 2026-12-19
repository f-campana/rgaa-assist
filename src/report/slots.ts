/** Report privacy design §5.1. Brackets remain literal when array positions
 * replace variables. Optional fields have slots only when present. */
function paths(prefix: string, ...suffixes: string[]): string[] {
  return suffixes.map(suffix => `${prefix}-${suffix}`);
}

const page = "s4-page[p]";
const state = `${page}-state[q]`;
const block = "s7-r[r]-p[p]";
const target = `${block}-t[t]`;
const finding = `${target}-f[f]`;
const observation = `${finding}-o[o]`;

export const REFERENCE_ROLES = [
  "page", "target", "state", "process", "processid", "outside", "document", "check", "criterion", "title", "theme", "test",
] as const;
export type ReferenceRole = typeof REFERENCE_ROLES[number];
export const COUNT_ROLES = [
  "page", "decided", "failures", "entries", "tests", "targets", "order", "checks", "results", "sessions", "document",
] as const;
export type CountRole = typeof COUNT_ROLES[number];

export const SLOT_PATTERNS: readonly string[] = [
  ...paths("s0", "name", "date", "version", "f[f]-target"),
  ...paths("ux", "pages", "targets", "fail-groups", "reviewed", "not-run", "unreached", "missing", "paper"),
  ...REFERENCE_ROLES.map(role => `ref-${role}[i]-use[u]`),
  ...COUNT_ROLES.map(role => `count-${role}[i]`),

  ...paths("s1", "ruleset-id", "ruleset-version", "page[i]", "target[i]", "tests-decided"),
  ...paths("s1-review[i]", "test", "target", "reason", "line[l]-part[k]"),
  ...paths("s1-nottested[i]", "test", "target", "reason", "line[l]-part[k]"),
  ...paths("s1-notexamined[i]", "target", "reason"),

  "s3-tool",
  ...paths("s3-ruleset[m]", "id", "version", "commit"),
  ...paths("s3", "axe", "playwright", "browser", "os", "locale", "start", "end"),

  ...paths("s4-project", "name", "ruleset", "regime", "language"),
  ...paths("s4-model", "enabled", "allow-auth", "provider", "model"),
  ...paths("s4-viewport", "w", "h"),
  "s4-absent[i]",
  ...paths("s4-service[i]", "id", "name"),
  ...paths("s4-process[i]", "id", "name", "step[k]"),
  ...paths("s4-document[i]", "url", "service"),
  ...paths(page, "id", "url", "kind[k]", "service", "auth", "expect-visible", "expect-url", "capture-screenshots", "capture-mask[k]"),
  ...paths(state, "id", "expect-visible", "expect-url"),
  ...paths(`${state}-step[s]`, "action", "url", "locator", "key", "w", "h"),
  "s4-safeparam[i]",
  ...paths("s4-warning[w]", "code", "kind", "service", "process", "step", "page", "random", "other", "required"),

  ...paths("s5-target[t]", "id", "requested-url", "effective-url", "vp-requested-w", "vp-requested-h",
    "vp-applied-w", "vp-applied-h", "session", "prereq[k]", "step[s]-action", "step[s]-ok", "step[s]-error",
    "expect-declared", "expect-before", "expect-met", "established"),

  ...paths("s6-crit[i]", "id", "title"),
  ...paths("s6-r[r]-c[c]", "page", "status", "reason[k]", "complete", "notrun[k]", "missing[k]", "pages[k]"),
  ...paths("s6-r[r]-p[p]", "status", "reason[k]", "complete"),

  ...paths(target, "target", "status", "reason[k]", "complete", "notrun[k]"),
  ...paths(finding, "test", "status", "reason", "complete", "notrun[k]"),
  ...paths(observation, "check", "outcome", "fingerprint"),
  ...paths(`${observation}-e[e]`, "kind", "locator", "snippet", "note", "redactions"),
];
