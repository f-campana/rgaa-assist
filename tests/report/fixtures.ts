/** Synthetic report inputs only. No page named in a sample is ever loaded. */
import { allProviders } from "../../src/checks/index.ts";
import { buildStatements } from "../../src/engine/run-file.ts";
import type { Lang } from "../../src/report/text.ts";
import { loadRgaa412 } from "../../src/rulesets/rgaa-4.1.2/index.ts";
import { reduce } from "../../src/rulesets/shared/reduce.ts";
import { RunFileSchema, type RunFile } from "../../src/schema/run.ts";
import { build, C11, C12, CATALOGUE, NONE } from "../fixtures/grid-run.ts";

export const plugin = loadRgaa412();
export const coverage = [...plugin.coverage.entries.values()];

function finish(run: RunFile, criteria: typeof CATALOGUE.criteria) {
  const { sample, targets, findings } = run;
  const ruleset = run.statements.covered.ruleset;
  const result = reduce({ ruleset: ruleset.id, criteria, sample, targets, findings });
  if (!result.ok) throw new Error(JSON.stringify(result.errors));
  run.reduced = [result.reduced];
  run.statements = buildStatements({ ruleset, sample, targets, findings });
  run.sampleWarnings = plugin.checkSample(sample);
  return run;
}

// K3's small mixed-status audit. The contact menu is visible before the steps.
export function auditRun(lang: Lang) {
  const run = RunFileSchema.parse(build(NONE, lang));
  const { sample, targets, findings } = run;
  sample.pages[1]!.states.push({ ...sample.pages[0]!.states[0]!, id: "menu" });
  const target = {
    ...targets[2]!, targetId: "Za.b_c-/menu", established: false,
    expect: { declared: true, metBeforeSteps: true, met: null },
  };
  targets.push(target);
  for (const execution of targets) {
    const page = sample.pages.find(p => execution.targetId.startsWith(p.id + "/"))!;
    execution.requestedUrl = execution.effectiveUrl = page.url;
  }
  const criteria = [C11, C12];
  const entries = coverage.filter(e => criteria.some(c => c.tests.includes(e.test)));
  const skipped = plugin.deriveFindings({
    target, observations: [], entries: entries.map(entry => ({ entry, level: entry.enabled })),
  });
  if (!skipped.ok) throw new Error(JSON.stringify(skipped.rejections));
  findings.push(...skipped.findings);

  // Restore the CSV fixture's deliberately missing 1.2 chain before reducing.
  const onP = findings.find(f => f.targetId === "p/initial")!;
  for (const test of C12.tests) findings.push({ ...onP, test });
  // A run of spaces near a line break must wrap inside its evidence block.
  run.observations[2]!.evidence[0]!.snippet = "<span>" + " ".repeat(24) + "text</span>";
  return finish(run, criteria);
}

/** Same reading cases and units as the library example, with invented observations. */
export function libraryRun(lang: Lang) {
  const run = auditRun(lang);
  const { sample, targets } = run;
  sample.pages.pop();
  sample.pages[0]!.id = "horaires";
  sample.pages[0]!.states[0]!.id = "detail";
  sample.pages[1]!.id = "reservation";
  sample.processes = [{ id: "booking", name: "Réserver", steps: ["horaires", "reservation", "confirmation"] }];
  targets.splice(3, 1);
  [targets[0]!.targetId, targets[1]!.targetId, targets[2]!.targetId, targets[3]!.targetId] =
    ["horaires/initial", "horaires/detail", "reservation/initial", "reservation/menu"];
  run.observations = [];
  run.findings = [];
  const checks = allProviders().flatMap(p => p.checks);
  const entries = coverage.map(entry => ({ entry, level: entry.enabled }));
  for (const target of targets) {
    const observations = target.established ? checks.map(check => ({
      id: target.targetId + "/" + check.id, targetId: target.targetId, checkId: check.id, checkVersion: check.version,
      options: {}, outcome: "cannot_tell" as const, fingerprint: check.id, evidence: [],
    })) : [];
    const result = plugin.deriveFindings({ target, observations, entries });
    if (!result.ok) throw new Error(JSON.stringify(result.rejections));
    run.observations.push(...observations);
    run.findings.push(...result.findings);
  }
  return finish(run, CATALOGUE.criteria);
}

/** Three processes. The last two overlap only on notice. */
export function processRun(lang: Lang, variant: "distinct" | "same-name" = "distinct") {
  const run = RunFileSchema.parse(build(NONE, lang));
  const { sample } = run;
  sample.processes = [
    { id: "join", name: "Inscription", steps: ["inscription", "recherche"] },
    { id: "book", name: "Réserver", steps: ["notice", "reservation"] },
    variant === "same-name"
      ? { id: "BOOK", name: "Réserver", steps: ["notice", "rappel"] }
      : { id: "alert", name: "Alerte", steps: ["notice", "rappel"] },
  ];
  const menu = { ...sample.pages[0]!.states[0]!, id: "menu-ouvert" };
  sample.pages = ["inscription", "recherche", "notice", "reservation", "rappel", "compte"].map(id => ({
    ...sample.pages[0]!, id, url: "https://example.com/" + id, states: id === "recherche" ? [menu] : [],
  }));
  const [initial, state] = run.targets;
  run.targets = sample.pages.flatMap(({ id, url, states }) => ["initial", ...states.map(s => s.id)].map(s => ({
    ...(s === "initial" ? initial! : state!), targetId: id + "/" + s, requestedUrl: url, effectiveUrl: url,
  })));

  const faults = [
    ["inscription", "11.1.1", "custom/11-1-field-label-mechanism", "form > input"],
    ["recherche", "1.1.1", "axe/image-alt", "main > ul > li:nth-of-type(2) > img"],
    ["reservation", "8.5.1", "custom/8-5-page-title-present", "head > title"],
    ["rappel", "9.1.2", "custom/9-1-heading-empty", "main > h2"],
    ["compte", "8.3.1", "custom/8-3-default-lang-present", "html"],
  ] as const;
  const criteria = CATALOGUE.criteria.filter(c => faults.some(([, test]) => c.tests.includes(test)));
  const base = run.findings[0]!;
  run.findings = [];
  run.observations = [];
  for (const { targetId } of run.targets) {
    for (const test of criteria.flatMap(c => c.tests)) {
      const match = faults.find(([page, id]) => test === id && targetId.startsWith(page + "/"));
      const observations: string[] = [];
      if (match) {
        const [, , checkId, locator] = match;
        const id = "fault-" + targetId;
        observations.push(id);
        run.observations.push({
          id, targetId, checkId, checkVersion: "1", options: {}, outcome: "fault", fingerprint: "fault-" + test,
          evidence: [{ id: "ev", kind: "dom_node", locator, ...(test === "8.5.1" ? { snippet: "<title></title>" } : {}) }],
        });
        if (test === "8.3.1") {
          observations.push("secondary");
          run.observations.push({
            id: "secondary", targetId, checkId: "axe/html-has-lang", checkVersion: "4.14.0", options: {},
            outcome: "error", error: { kind: "check_error", message: "Synthetic check error" },
            fingerprint: "secondary-check", evidence: [{ id: "ev", kind: "tool_output", note: "Secondary check stopped." }],
          });
        }
      }
      run.findings.push({ ...base, targetId, test, observations, status: match ? "failed" : "passed" });
    }
  }
  return finish(run, criteria);
}
