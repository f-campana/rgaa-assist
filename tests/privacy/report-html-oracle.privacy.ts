/** Negative controls for H2. The renderer supplies only the specimen to
 * damage. Every expectation is derived independently by checkReportHtml. */
import { chromium, type Browser, type Page } from "playwright";
import { afterAll, beforeAll, expect, it } from "vitest";
import { readCatalogue } from "../../src/report/catalogue.ts";
import { renderReportHtml } from "../../src/report/html.ts";
import { SLOT_PATTERNS } from "../../src/report/slots.ts";
import { reduce } from "../../src/rulesets/shared/reduce.ts";
import { ReasonSchema, StatusSchema } from "../../src/schema/common.ts";
import { EvidenceKindSchema, OutcomeSchema, RunFileSchema } from "../../src/schema/run.ts";
import { reportRun } from "../fixtures/report-run.ts";
import { installCaptureGuard, takeCaptureCalls, uninstallCaptureGuard } from "./capture-guard.ts";
import { chains, pairFixture, reportRows } from "./fixtures/report-html.ts";
import { firstFailingRule, readHarnessCatalogue } from "./report-consistency.ts";
import { expectedBody } from "./report-html-expected.ts";
import { checkReportHtml, makeReportPage } from "./report-html-oracle.ts";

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

it("projects every slot pattern, status, finding reason, outcome and evidence kind into the CLI fixtures", () => {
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
});

// Unlike the layout oracle, these claim-boundary checks must never read
// the production translation tables. Check what a reader actually sees.
it.each([
  {
    lang: "en", html: en,
    statuses: ["passed", "failed", "not applicable", "needs review", "not tested"],
    session: "The saved session was loaded into this target's context.",
    limits: "A result for a page or a process describes what was examined. It does not establish that the sample is adequate.",
  },
  {
    lang: "fr", html: fr,
    statuses: ["réussi", "échoué", "non applicable", "à vérifier", "non testé"],
    session: "La session enregistrée a été chargée dans le contexte de cette cible.",
    limits: "Un résultat pour une page ou un processus décrit ce qui a été examiné. Il n’établit pas que l’échantillon est adéquat.",
  },
])("keeps the reviewed status meanings, aggregate limit and session notices ($lang)", async specimen => {
  await page.setContent(specimen.html);
  const statuses = page.locator("#s2 dl").first();
  expect(await statuses.locator("dt").allTextContents()).toEqual([
    "C · passed", "NC · failed", "NA · not_applicable", "NT · needs_review", "NT · not_tested",
  ]);
  expect(await statuses.locator("dd").allTextContents()).toEqual(specimen.statuses);
  expect(await page.locator("#s2 > p").allTextContents()).toContain(specimen.limits);
  expect(await page.locator('#s5 [data-slot="s5-target[0]-session"]').allTextContents()).toEqual([specimen.session]);
  expect(await page.locator("#s7 p.notice").allTextContents()).toEqual([specimen.session]);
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
  ["wrong S6 cell", en.replace('id="s6-i[0]-j[0]"', 'id="s6-i[106]-j[0]"'), /differs/],
  ["wrong but resolving process link", en.replace('href="#s7-r[0]-p[0]"', 'href="#s6-i[0]-j[0]"'), /differs/],
  ["unresolved fragment", en.replace('href="#s1"', 'href="#s0"'), /fragment/],
  ["session notice missing beside the evidence", en.replace(/<p class="notice">The saved session[^<]+<\/p>/, ""), /differs/],
  ["extra fixed text", en.replace("</footer>", "extra</footer>"), /differs/],
  ["unexpected attribute", en.replace("<footer>", '<footer title="extra">'), /attribute/],
  ["forbidden element", en.replace("<footer>", "<script></script><footer>"), /element/],
  ["weakened CSP", en.replace("default-src 'none'", "default-src *"), /head/],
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
