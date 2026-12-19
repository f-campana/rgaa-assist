/** Negative controls for H2. The renderer supplies only the specimen to
 * damage. Every expectation is derived independently by checkReportHtml. */
import { chromium, type Browser, type Page } from "playwright";
import { afterAll, beforeAll, expect, it } from "vitest";
import { readCatalogue } from "../../src/report/catalogue.ts";
import { renderReportHtml } from "../../src/report/html.ts";
import { SLOT_PATTERNS } from "../../src/report/slots.ts";
import { reduce } from "../../src/rulesets/shared/reduce.ts";
import { NeedsReviewReasonSchema, NotTestedReasonSchema, ReasonSchema, StatusSchema } from "../../src/schema/common.ts";
import { EvidenceKindSchema, OutcomeSchema, RunFileSchema } from "../../src/schema/run.ts";
import { reportRun } from "../fixtures/report-run.ts";
import { installCaptureGuard, takeCaptureCalls, uninstallCaptureGuard } from "./capture-guard.ts";
import { chains, pairFixture, processJourneys, reportRows, taskJourneys } from "./fixtures/report-html.ts";
import { firstFailingRule, readHarnessCatalogue } from "./report-consistency.ts";
import { expectedBody } from "./report-html-expected.ts";
import { checkCssPolicy, checkReportHtml, makeReportPage } from "./report-html-oracle.ts";

const markers = { allowed: ["qx997-one", "qx997-two", "qx997-two-longer"], withheld: ["qx998-secret"] };
function specimen() {
  const fixture = reportRun();
  fixture.sample = {
    project: { name: "qx997-one\r\n␀\0", ruleset: "rgaa-4.1.2" },
    session: { storageState: "qx998-secret" },
    pages: [{ id: "home", kinds: ["home"], url: "https://example.invalid/" }],
  };
  fixture.targets[0].sessionLoaded = true;
  fixture.observations[0].evidence[0].snippet = "qx997-two & qx997-two-longer";
  const catalogue = readHarnessCatalogue();
  const criteria = catalogue.slice(0, 1);
  // One observation shared by multiple findings, with a repeated reference.
  fixture.findings = criteria[0]!.tests.map(test => ({ ...fixture.findings[0], test, observations: ["obs-1", "obs-1"] }));
  const run = RunFileSchema.parse(fixture);
  const reduced = reduce({ ruleset: "rgaa-4.1.2", criteria, sample: run.sample, targets: run.targets, findings: run.findings });
  if (!reduced.ok) throw new Error("H2 specimen failed reduction");
  const input = RunFileSchema.parse({ ...run, reduced: [reduced.reduced] });
  if (firstFailingRule(input, catalogue)) throw new Error("H2 specimen failed consistency");
  return input;
}

const run = specimen();
const source = readCatalogue();
if (!source.ok) throw new Error("H2 specimen catalogue unavailable");
const en = renderReportHtml(run, source.catalogue, "en");
const fr = renderReportHtml(run, source.catalogue, "fr");
let browser: Browser;
let page: Page;
beforeAll(async () => {
  installCaptureGuard();
  browser = await chromium.launch();
  page = await makeReportPage(browser);
});
afterAll(async () => {
  try {
    await browser?.close();
    expect(takeCaptureCalls()).toEqual([]);
  } finally {
    uninstallCaptureGuard();
  }
});

it("accepts both languages and counts repeated markers across entities at each linked finding", async () => {
  await checkReportHtml(page, en.replaceAll("qx997-two", "qx99&#55;-two"), run, "en", markers);
  await checkReportHtml(page, fr, run, "fr", markers);
});

it("projects every slot pattern, status, finding and task reason, outcome and evidence kind into the CLI fixtures", () => {
  const fixtures = [...reportRows.map(([, make]) => make()), pairFixture()];
  const slots = fixtures.flatMap(f => expectedBody(f.run, "en").filter(e => e[0] === "slot"));
  const patterns = new Set(slots.map(([, path]) => path.replace(/\[\d+\]/g, "[]")));
  expect(patterns).toEqual(new Set(SLOT_PATTERNS.map(p => p.replace(/\[[a-z]\]/g, "[]"))));
  const details = (suffix: string) => new Set(slots
    .filter(([, path]) => path.startsWith("s7-") && path.endsWith(suffix))
    .map(([, , value]) => value));
  expect(details("-kind")).toEqual(new Set(EvidenceKindSchema.options));
  expect(details("-status")).toEqual(new Set(StatusSchema.options));
  expect(details("-reason")).toEqual(new Set(ReasonSchema.options));
  expect(details("-outcome")).toEqual(new Set(OutcomeSchema.options));
  const taskReasons = (list: string) => new Set(slots
    .filter(([, path]) => path.startsWith(`s1-${list}[`) && path.endsWith("-reason"))
    .map(([, , code]) => code));
  expect(taskReasons("review")).toEqual(new Set(NeedsReviewReasonSchema.options));
  expect(taskReasons("nottested")).toEqual(new Set(NotTestedReasonSchema.options));
});

// Unlike the layout oracle, these claim-boundary checks must never read
// the production translation tables. Check what a reader actually sees.
it.each([
  {
    lang: "en", html: en,
    statuses: ["C passed", "NC failed", "NA not applicable", "NT needs review", "NT not tested"],
    session: "The saved session was loaded into this target's context.",
    limits: "A result for a page or a process describes what was examined. It does not establish that the sample is adequate.",
  },
  {
    lang: "fr", html: fr,
    statuses: ["C réussi", "NC échoué", "NA non applicable", "NT à vérifier", "NT non testé"],
    session: "La session enregistrée a été chargée dans le contexte de cette cible.",
    limits: "Un résultat pour une page ou un processus décrit ce qui a été examiné. Il n’établit pas que l’échantillon est adéquat.",
  },
])("keeps the reviewed status meanings, aggregate limit and session notices ($lang)", async specimen => {
  await page.setContent(specimen.html);
  const statuses = page.locator("#s2 .legendList");
  expect(await statuses.locator("dt").allTextContents()).toEqual(specimen.statuses);
  expect(await statuses.locator("dd").allTextContents()).toEqual(["passed", "failed", "not_applicable", "needs_review", "not_tested"]);
  expect(await page.locator("#s6 .key .tag").allTextContents()).toEqual(specimen.statuses);
  expect(await page.locator("#s2 > p").allTextContents()).toContain(specimen.limits);
  expect(await page.locator('#executions [data-slot="s5-target[0]-session"]').allTextContents()).toEqual([specimen.session]);
  expect(await page.locator("#s6 .targetOut > p.notice").allTextContents()).toEqual([specimen.session]);
  expect(await page.locator("#pages .pageTarget > p:not(.extra)").allTextContents()).toEqual([specimen.session]);
  expect(await page.locator("#desk .sessionLine span").allTextContents()).toEqual(["1"]);
});

it.each([
  { lang: "en", yes: "yes", no: "no", unset: "not set" },
  { lang: "fr", yes: "oui", no: "non", unset: "non renseigné" },
] as const)("keeps established and complete true and false distinct across S5–S7 ($lang)", async ({ lang, yes, no, unset }) => {
  const fixture = chains();
  const html = renderReportHtml(fixture.run, source.catalogue, lang);
  await checkReportHtml(page, html, fixture.run, lang, fixture);
  const read = (slot: string) => page.locator(`[data-slot="${slot}"]`).allTextContents();
  // A has no declared expectation. Both outcomes are absent, unlike the false declaration.
  expect(fixture.run.targets[0]!.expect).toEqual({ declared: false, metBeforeSteps: null, met: null });
  const outcomes = page.locator('dl:has([data-slot="s5-target[0]-expect-declared"]) > dd');
  expect(await outcomes.allTextContents()).toEqual([no, unset, unset, yes]);
  expect(await read("s5-target[0]-expect-before")).toEqual([]);
  expect(await read("s5-target[0]-expect-met")).toEqual([]);
  // Criterion 1.1. A is established and complete, D was never established.
  for (const [i, word] of [[0, yes], [3, no]] as const) {
    expect(await read(`s5-target[${i}]-established`)).toEqual([word]);
    expect(await read(`s6-r[0]-c[${i}]-complete`)).toEqual([word]);
    expect(await read(`s6-r[0]-p[${i}]-complete`)).toEqual([word]);
    const target = `s7-r[0]-p[${i}]-t[${i}]`;
    expect(await read(target + "-complete")).toEqual([word]);
    expect(await read(`${target}-f[${i}]-complete`)).toEqual([word]);
  }
  // B itself is complete, but its process includes D.
  expect(await read("s6-r[0]-p[1]-complete")).toEqual([yes]);
  expect(await read("s6-r[0]-c[1]-complete")).toEqual([no]);
});

const path = "s7-r[0]-p[0]-t[0]";
const slot = (f: number) => `data-slot="${path}-f[${f}]-status"`;
const controls: [string, string, RegExp][] = [
  ["wrong record with both names and values retained",
    en.replace(slot(0), "placeholder").replace(slot(1), slot(0)).replace("placeholder", slot(1)), /differs/],
  ["duplicate slot", en.replace(slot(0), slot(1)), /duplicate slot/],
  ["wrong S6 cell", en.replace('id="s6-i[0]-j[0]"', 'id="placeholder"')
    .replace('id="s6-i[1]-j[0]"', 'id="s6-i[0]-j[0]"').replace('id="placeholder"', 'id="s6-i[1]-j[0]"'), /differs/],
  ["unresolved fragment", en.replace('href="#s1"', 'href="#s0"'), /fragment/],
  ["session notice missing beside the evidence", en.replace(/<p class="notice">The saved session[^<]+<\/p>/, ""), /differs/],
  ["extra fixed text", en.replace("</footer>", "extra</footer>"), /differs/],
  ["unexpected attribute", en.replace("<footer ", '<footer title="extra" '), /attribute/],
  ["unexpected link contents", en.replace("Skip to results</a>", "<span><em>Skip to results</em></span></a>"), /anchor contents/],
  ["forbidden element", en.replace("<footer ", "<script></script><footer "), /element/],
  ["bare heading changed to text", en.replace("<h1>", "<p>").replace("</h1>", "</p>"), /differs/],
  ["broken disclosure", en.replace("<summary>", "<p>").replace("</summary>", "</p>"), /disclosure/],
  ["unexpected disclosure state", en.replace("<details ", "<details open "), /attribute/],
  ["duplicate destination", en.replace('id="pages"', 'id="manual"'), /duplicate id/],
  ["off-document URL", en.replace('href="#s1"', 'href="https://example.invalid/"'), /fragment/],
  ["weakened CSP", en.replace("default-src 'none'", "default-src *"), /head/],
  ["restricted viewport", en.replace("width=device-width", "width=device-width,maximum-scale=1"), /head/],
  ["extra metadata", en.replace("</head>", '<meta name="viewport" content="width=device-width"></head>'), /head/],
  ["extra CSS", en.replace("</style>", "a {content:attr(href)}</style>"), /stylesheet/],
  ["prefix alone in a permitted slot", en.replace("qx997-one", "qx997-one qx997-"), /unexpected occurrence/],
  ["missing occurrence", en.replace("qx997-two", ""), /missing occurrence/],
  ["allowed marker split across slots",
    en.replace("qx997-one", 'qx997-</span><span data-slot="extra">one'), /crosses locations/],
  ["withheld marker across entities and nodes",
    en.replace("</footer>", "qx99&#56;-<strong>secret</strong></footer>"), /remainder/],
  ["encoded prefix in an attribute", en.replace('aria-label="Contents"', 'aria-label="qx99&#56;-"'), /outside body/],
  ["comment stream", en.replace("</body>", "<!--qx998-secret--></body>"), /outside body/],
  ["title stream", en.replace("</title>", "qx998-secret</title>"), /outside body/],
  ["stylesheet stream", en.replace("</style>", "/*qx998-secret*/</style>"), /outside body/],
];
it.each(controls)("rejects %s", async (_, damaged, diagnostic) => {
  expect(damaged === en).toBe(false);
  await expect(checkReportHtml(page, damaged, run, "en", markers)).rejects.toThrow(diagnostic);
});

it("allows only width and print queries, never generated content or external CSS resources", () => {
  expect(() => checkCssPolicy("@media (max-width: 77rem) { a { justify-content: start } } @media print { p { color:black } }"))
    .not.toThrow();
  for (const css of [
    "", '@import "style.css";', "@font-face {}", "@media screen {}", "@media (orientation: portrait) {}",
    "a { b: url(x) }", "a { b: image-set(x) }", "a { b: var(--x) }", "a { b: env(x) }", "a { b: attr(href) }",
    'a::before{content:"extra"}', 'a:after {color:black; CoNtEnT : "extra"}', "a{con\\74 ent:x}", "a{con/**/tent:x}",
  ]) expect(() => checkCssPolicy(css)).toThrow(/stylesheet/);
});

// Each fault keeps a legal destination elsewhere in this same document.
// The precise origin matters: many of the hrefs recur, some even in a
// single cell. Reject a missed mutation and a mere broken-fragment error.
function damage(html: string, origin: string, before: string, after: string) {
  const start = html.indexOf(origin);
  const at = html.indexOf(before, start);
  if (start < 0 || at < 0 || before === after) throw new Error("H2 mutation did not reach its specimen");
  return html.slice(0, at) + after + html.slice(at + before.length);
}

const task = taskJourneys();
const processes = processJourneys();
const specimens = {
  tasks: { fixture: task, html: renderReportHtml(task.run, source.catalogue, "en") },
  processes: { fixture: processes, html: renderReportHtml(processes.run, source.catalogue, "en") },
};
it("accepts the undamaged route, question and observation controls", async () => {
  for (const { fixture, html } of Object.values(specimens)) {
    expect(firstFailingRule(RunFileSchema.parse(fixture.run), readHarnessCatalogue())).toBeUndefined();
    await checkReportHtml(page, html, fixture.run, "en", fixture);
  }
});

const wrongDestinations: [string, keyof typeof specimens, string, string, string][] = [
  ["the same test on the initial state", "tasks", 'id="s1-review[0]"',
    "s7-r[0]-p[4]-t[7]-f[63]", "s7-r[0]-p[4]-t[6]-f[62]"],
  ["a missing test sent to a different page", "tasks", 'id="s1-review[2]"', "s6-i[2]-j[0]", "s6-i[2]-j[1]"],
  ["the second identical question as first", "tasks", 'id="review-0-target-0"', "s1-review[2]", "s1-review[3]"],
  ["a return to an identical occurrence", "tasks", 'id="s6-i[2]-j[0]"', "s1-review[2]", "s1-review[3]"],
  ["a return to another work list", "tasks", 'id="s7-r[0]-p[4]-t[7]-f[63]"', "s1-nottested[0]", "s1-review[4]"],
  ["a return from an unexamined cell to a neighbour", "tasks", 'id="s6-i[46]-j[0]"', "s1-review[5]", "s1-review[6]"],
  ["a process step on the wrong criterion", "tasks", 'id="s6-i[2]-j[0]"', "s6-i[2]-j[1]", "s6-i[3]-j[1]"],
  ["an unreached target sent to an established one", "tasks", 'class="stateNames"', "s5-target[2]", "s5-target[0]"],
  ["a booking link to the alert defect", "processes", 'class="related mapEffect"', "fault-2", "fault-3"],
  ["a page effect in the wrong process", "processes", 'id="page-0"', "fault-3", "fault-2"],
  ["a form in place of the inherited image", "processes", 'href="#page-4"', "fault-0", "fault-4"],
  ["the remote image in place of the local form", "processes", 'id="page-4"', "fault-4", "fault-0"],
  ["a failed task sent to the other state", "processes", 'id="s1-review[0]"',
    "s7-r[0]-p[3]-t[4]-f[4]", "s7-r[0]-p[3]-t[3]-f[3]"],
  ["a task on an excluded page sent to a visible failure", "processes", 'id="s1-review[2]"',
    "s6-i[44]-j[6]", "s7-r[0]-p[12]-t[14]-f[70]"],
  ["an observed fault on the wrong criterion", "processes", 'id="s6-i[46]-j[0]"', "fault-2", "fault-3"],
];
it.each(wrongDestinations)("rejects a resolving link with %s", async (_, scenario, origin, from, to) => {
  const { fixture, html } = specimens[scenario];
  const damaged = damage(html, origin, `href="#${from}"`, `href="#${to}"`);
  await expect(checkReportHtml(page, damaged, fixture.run, "en", fixture)).rejects.toThrow(/^H2 differs at event/);
});

it("preserves the official French question, its line breaks and its code spans", async () => {
  const { html } = specimens.tasks;
  const part = '<span data-slot="s1-review[2]-line[0]-part[1]">&lt;canvas&gt;</span>';
  const altered = [
    damage(html, 'id="s1-review[2]"', 'lang="fr"', 'lang="en"'),
    damage(html, 'id="s1-review[2]"', "<code>" + part + "</code>", part),
    damage(html, 'id="s1-review[6]"', "<ul><li>", "<ul><li></li><li>"),
  ];
  for (const changed of altered) {
    await expect(checkReportHtml(page, changed, task.run, "en", task)).rejects.toThrow(/invalid question/);
  }
  const rewritten = damage(html, 'id="s1-review[2]"', "&lt;canvas&gt;", "&lt;img&gt;");
  await expect(checkReportHtml(page, rewritten, task.run, "en", task)).rejects.toThrow(/differs at event/);
});

it("rejects a swapped secondary outcome, a missing session notice and an excluded fingerprint", async () => {
  const { html } = specimens.processes;
  const home = 'id="fault-1"';
  const changed = damage(html, home, '-outcome">fault<', '-outcome">error<');
  const swapped = damage(changed, 'id="s7-r[0]-p[12]-t[14]-f[70]-o[8]"', '-outcome">error<', '-outcome">fault<');
  const missing = damage(html, home, '<p class="notice">', "<p>");
  for (const altered of [swapped, missing]) {
    await expect(checkReportHtml(page, altered, processes.run, "en", processes)).rejects.toThrow(/differs at event/);
  }
  const leak = damage(html, home, "fingerprint language", "qx275-excluded");
  await expect(checkReportHtml(page, leak, processes.run, "en", processes)).rejects.toThrow(/unexpected occurrence/);
});
