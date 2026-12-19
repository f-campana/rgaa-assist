/**
 * Independent reading of the slot table (privacy design §5.1) and the
 * structure's chain and inclusion rules (§§1, 3). The only shared sources
 * for the projection are fixed labels. It builds no HTML and uses neither
 * the reporter's rendering helpers nor its catalogue, joins or slot map.
 */
import type { RunFile, CriterionOnPageInProcess } from "../../src/schema/run.ts";
import type { Status } from "../../src/schema/common.ts";
import {
  FIXED_TEXT, REASON_LABELS, SAMPLE_UNVERIFIABLE_TEXT, STATUS_LABELS, WHAT_THIS_IS_NOT_TEXT,
  type Lang, type ReasonCode,
} from "../../src/report/text.ts";
import { HTML_TEXT } from "../../src/report/html-text.ts";
import { readHarnessCatalogue, titleAfterG5 } from "./report-consistency.ts";

const catalogue = readHarnessCatalogue();
const labels = { ...FIXED_TEXT, ...HTML_TEXT };
// A transposition in the reporter must not reverse the oracle's verdict too.
const booleans = { en: { yes: "yes", no: "no" }, fr: { yes: "oui", no: "non" } };
const letters = { passed: "C", failed: "NC", not_applicable: "NA", needs_review: "NT", not_tested: "NT" };
type Label = keyof typeof labels;
type Value = string | number | boolean | null | undefined;
export type Event = ["text", string] | ["slot", string, string] | ["open", string, string] | ["end"];

export function expectedBody(run: RunFile, lang: Lang): Event[] {
  const events: Event[] = [];
  const label = (name: Label) => labels[name][lang];
  function text(value: string) {
    const prev = events.at(-1);
    if (prev?.[0] === "text") prev[1] += value;
    else if (value) events.push(["text", value]);
  }
  function fixed(...keys: Label[]) {
    for (const k of keys) text(label(k));
  }
  function open(tag: string, attrs: Record<string, string>) {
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
  function records<T>(prefix: string, items: readonly T[], inspect: (id: string, item: T) => void) {
    if (!items.length) fixed("none");
    items.forEach((item, i) => {
      const id = `${prefix}[${i}]`;
      open("li", { id });
      inspect(id, item);
      end();
    });
  }
  function list(key: Label, prefix: string, items: readonly string[]) {
    fixed(key);
    records(prefix, items, slot);
  }
  function reason(path: string, code: ReasonCode) {
    slot(path, code);
    text(" · " + REASON_LABELS[code][lang]);
  }
  function status(key: Label, path: string, code: Status) {
    fixed(key);
    text(`${letters[code]} · ${STATUS_LABELS[code][lang]} (`);
    slot(path, code);
    text(")");
  }

  // C2 and C7 guarantee one reduced result and paired entries, but no
  // index alignment. Scan each source array in its own order. Never derive
  // an inclusion decision from a finding, an observation or another page.
  const { criterionOnPage: pages, criterionOnPageInProcess: processes, criterionOnTarget: targets } = run.reduced[0]!;
  const samples = run.sample.pages;
  const processAt = (criterion: string, pageId: string) =>
    processes.findIndex(c => c.criterion === criterion && c.pageId === pageId);
  const blocks = pages.flatMap(({ criterion, pageId, status }, p) => {
    const proc = processes[processAt(criterion, pageId)]!;
    const show = [status, proc.status].some(s => s === "failed" || s === "needs_review");
    return show ? [{ criterion, pageId, p, proc }] : [];
  });

  function links(prefix: string, heading: string, entry: CriterionOnPageInProcess) {
    function item(id: string, pageId: string) {
      const j = samples.findIndex(page => page.id === pageId);
      if (j === -1) {
        slot(id, pageId);
        text(` (${label("notInSample")})`);
        return;
      }
      const i = catalogue.findIndex(c => c.id === entry.criterion);
      const block = blocks.find(b => b.criterion === entry.criterion && b.pageId === pageId);
      const href = block ? `#s7-r[0]-p[${block.p}]` : `#s6-i[${i}]-j[${j}]`;
      open("a", { href, "aria-describedby": heading });
      slot(id, pageId);
      end();
    }
    fixed("pages");
    records(prefix + "-pages", entry.pages, item);
    fixed("missing");
    records(prefix + "-missing", entry.missingSteps, item);
  }

  function grid() {
    open("section", { id: "s6-r[0]" });
    catalogue.forEach((criterion, i) => {
      const row = `s6-crit[${i}]`;
      open("section", { id: row });
      open("h3", { id: row + "-heading", lang: "fr" });
      slot(row + "-id", criterion.id);
      text(" · ");
      slot(row + "-title", titleAfterG5(criterion.title));
      end();
      open("ol", { class: "cells" });
      samples.forEach(({ id }, j) => {
        open("li", { id: `s6-i[${i}]-j[${j}]` });
        open("a", { href: `#s4-page[${j}]` });
        text(`${label("page")} ${j + 1}`);
        end();
        const c = processAt(criterion.id, id);
        if (c === -1) {
          text(" · NT · " + label("notExamined"));
        } else {
          const proc = processes[c]!;
          const p = pages.findIndex(page => page.criterion === criterion.id && page.pageId === id);
          const own = pages[p]!;
          const l3 = `s6-r[0]-c[${c}]`;
          const l2 = `s6-r[0]-p[${p}]`;
          open("dl", { id: l3 });
          field("page", l3 + "-page", proc.pageId);
          status("processResult", l3 + "-status", proc.status);
          fixed("reasons");
          records(l3 + "-reason", proc.reasons, reason);
          field("complete", l3 + "-complete", proc.complete);
          list("notRun", l3 + "-notrun", proc.notRun);
          links(l3, row + "-heading", proc);
          end();
          open("dl", { id: l2 });
          status("pageResult", l2 + "-status", own.status);
          fixed("reasons");
          records(l2 + "-reason", own.reasons, reason);
          field("complete", l2 + "-complete", own.complete);
          end();
        }
        end();
      });
      end();
      end();
    });
    end();
  }

  function findings(prefix: string, target: typeof targets[number]) {
    fixed("findings");
    run.findings.forEach((finding, f) => {
      if (finding.ruleset !== run.reduced[0]!.ruleset || finding.targetId !== target.targetId || !target.tests.includes(finding.test)) return;
      const path = `${prefix}-f[${f}]`;
      open("li", { id: path });
      field("test", path + "-test", finding.test);
      status("status", path + "-status", finding.status);
      fixed("reasons");
      if (finding.reason) reason(path + "-reason", finding.reason);
      else fixed("none");
      field("complete", path + "-complete", finding.complete);
      list("notRun", path + "-notrun", finding.notRun);
      fixed("observations");
      if (!finding.observations.length) text(" " + label("none"));
      run.observations.forEach((observation, o) => {
        if (!finding.observations.includes(observation.id)) return;
        const obs = `${path}-o[${o}]`;
        open("li", { id: obs });
        field("check", obs + "-check", observation.checkId);
        field("outcome", obs + "-outcome", observation.outcome);
        field("fingerprint", obs + "-fingerprint", observation.fingerprint);
        fixed("evidence");
        records(obs + "-e", observation.evidence, (id, evidence) => {
          field("kind", id + "-kind", evidence.kind);
          field("locator", id + "-locator", evidence.locator);
          field("snippet", id + "-snippet", evidence.snippet);
          field("note", id + "-note", evidence.note);
          field("redactions", id + "-redactions", evidence.redactions);
        });
        end();
      });
      end();
    });
  }

  function details() {
    open("section", { id: "s7-r[0]" });
    if (!blocks.length) fixed("none");
    for (const { p, proc, criterion, pageId } of blocks) {
      const path = `s7-r[0]-p[${p}]`;
      const own = pages[p]!;
      open("section", { id: path });
      open("h3", { id: path + "-heading" });
      open("span", { lang: "fr" });
      slot(path + "-criterion", criterion);
      text(" · ");
      slot(path + "-title", titleAfterG5(catalogue.find(c => c.id === criterion)!.title));
      end();
      text(` · ${label("page")} `);
      slot(path + "-page", pageId);
      end();
      status("processResult", path + "-l3-status", proc.status);
      status("pageResult", path + "-l2-status", own.status);
      links(path, path + "-heading", proc);
      targets.forEach((target, t) => {
        if (target.criterion !== criterion || !own.targets.includes(target.targetId)) return;
        const id = `${path}-t[${t}]`;
        open("li", { id });
        text(label("target") + " · ");
        slot(id + "-target", target.targetId);
        if (run.targets.find(r => r.targetId === target.targetId)!.sessionLoaded) {
          open("p", { class: "notice" });
          fixed("sessionNotice");
          end();
        }
        status("status", id + "-status", target.status);
        fixed("reasons");
        records(id + "-reason", target.reasons, reason);
        field("complete", id + "-complete", target.complete);
        list("notRun", id + "-notrun", target.notRun);
        findings(id, target);
        end();
      });
      end();
    }
    end();
  }

  function statements() {
    const { covered, notCovered } = run.statements;
    fixed("coveredHeading");
    field("rulesetId", "s1-ruleset-id", covered.ruleset.id);
    field("rulesetVersion", "s1-ruleset-version", covered.ruleset.version);
    list("pageExamined", "s1-page", covered.pagesExamined);
    list("targetExamined", "s1-target", covered.targetsExamined);
    field("testsDecided", "s1-tests-decided", covered.testsDecided);
    fixed("sessionCount");
    text(String(run.targets.reduce((n, t) => n + Number(t.sessionLoaded), 0)));
    fixed("testsDecidedNote", "notCoveredHeading");
    open("a", { href: "#limits" });
    fixed("skip");
    end();
    function entry(id: string, value: { test?: string; targetId: string; reason: ReasonCode }) {
      if (value.test !== undefined) {
        text(label("test") + " ");
        slot(id + "-test", value.test);
        text(" · ");
      }
      text(label("target") + " ");
      slot(id + "-target", value.targetId);
      text(" · ");
      reason(id + "-reason", value.reason);
    }
    fixed("testForReview");
    records("s1-review", notCovered.testsForReview, entry);
    fixed("testNotTested");
    records("s1-nottested", notCovered.testsNotTested, entry);
    fixed("targetNotExamined");
    records("s1-notexamined", notCovered.targetsNotExamined, entry);
    open("h4", { id: "limits" });
    fixed("sampleUnverifiableHeading");
    end();
    for (const pair of SAMPLE_UNVERIFIABLE_TEXT) text(pair[lang]);
    fixed("whatThisIsNotHeading");
    open("p", { class: "notice" });
    text(WHAT_THIS_IS_NOT_TEXT[lang]);
    end();
  }

  function legend() {
    fixed("legendLetters", "legendNt", "legendAggregates", "statuses");
    for (const status of Object.keys(letters) as Status[]) {
      text(`${letters[status]} · ${status}${STATUS_LABELS[status][lang]}`);
    }
    fixed("reasons");
    for (const [code, pair] of Object.entries(REASON_LABELS)) text(code + pair[lang]);
    fixed("encoding");
  }

  function manifest() {
    const m = run.manifest;
    field("tool", "s3-tool", m.toolVersion);
    m.rulesets.forEach((rule, i) => {
      const id = `s3-ruleset[${i}]`;
      open("dl", { id });
      field("rulesetId", id + "-id", rule.id);
      field("rulesetVersion", id + "-version", rule.version);
      field("commit", id + "-commit", rule.sourceCommit);
      end();
    });
    field("axe", "s3-axe", m.versions.axeCore);
    field("playwright", "s3-playwright", m.versions.playwright);
    field("browser", "s3-browser", m.versions.browser);
    field("os", "s3-os", m.os);
    field("locale", "s3-locale", m.locale);
    field("start", "s3-start", m.startedAt);
    field("end", "s3-end", m.endedAt);
  }

  function inventory() {
    const { project, model, session, viewport, absentKinds, services, processes, documents, safeQueryParams } = run.sample;
    fixed("project");
    field("name", "s4-project-name", project.name);
    field("rulesetId", "s4-project-ruleset", project.ruleset);
    field("regime", "s4-project-regime", project.regime);
    field("language", "s4-project-language", project.reportLanguage);
    field("enabled", "s4-model-enabled", model.enabled);
    field("allowAuth", "s4-model-allow-auth", model.allowAuthenticated);
    field("provider", "s4-model-provider", model.provider);
    field("model", "s4-model-model", model.model);
    fixed("sessionFile", session?.storageState === undefined ? "sessionFileNone" : "sessionFileNamed");
    field("width", "s4-viewport-w", viewport?.width);
    field("height", "s4-viewport-h", viewport?.height);
    list("absent", "s4-absent", absentKinds);
    fixed("services");
    records("s4-service", services, (id, service) => {
      field("id", id + "-id", service.id);
      field("name", id + "-name", service.name);
    });
    fixed("processes");
    records("s4-process", processes, (id, process) => {
      field("id", id + "-id", process.id);
      field("name", id + "-name", process.name);
      list("steps", id + "-step", process.steps);
    });
    fixed("documents", "documentsForHuman");
    records("s4-document", documents, (id, document) => {
      field("url", id + "-url", document.url);
      field("service", id + "-service", document.service);
    });
    fixed("pages");
    samples.forEach((page, p) => {
      const id = `s4-page[${p}]`;
      open("section", { id });
      text(`${label("page")} ${p + 1} · `);
      slot(id + "-id", page.id);
      field("url", id + "-url", page.url);
      list("kind", id + "-kind", page.kinds);
      field("service", id + "-service", page.service);
      field("auth", id + "-auth", page.authenticated);
      field("visible", id + "-expect-visible", page.expect?.visible);
      field("expectUrl", id + "-expect-url", page.expect?.url);
      field("screenshots", id + "-capture-screenshots", page.capture?.screenshots);
      if (page.capture) list("masks", id + "-capture-mask", page.capture.mask);
      else fixed("masks", "notSet");
      fixed("noEffectInV1", "states");
      records(id + "-state", page.states, (path, state) => {
        field("id", path + "-id", state.id);
        field("visible", path + "-expect-visible", state.expect.visible);
        field("expectUrl", path + "-expect-url", state.expect.url);
        fixed("steps");
        records(path + "-step", state.steps, (step, action) => {
          field("action", step + "-action", Object.keys(action)[0]);
          if ("navigate" in action) field("url", step + "-url", action.navigate);
          if ("click" in action) field("locator", step + "-locator", action.click);
          if ("fill" in action) {
            field("locator", step + "-locator", action.fill.locator);
            fixed("value", "valueNotShown");
          }
          if ("press" in action) {
            field("key", step + "-key", action.press.key);
            fixed("locator");
            slot(step + "-locator", action.press.locator, "focusedElement");
          }
          if ("setViewport" in action) {
            field("width", step + "-w", action.setViewport.width);
            field("height", step + "-h", action.setViewport.height);
          }
        });
      });
      end();
    });
    list("safeParams", "s4-safeparam", safeQueryParams);
    fixed("warnings");
    records("s4-warning", run.sampleWarnings, (id, w) => {
      field("code", id + "-code", w.code);
      if ("kind" in w) field("kind", id + "-kind", w.kind);
      if ("service" in w) field("service", id + "-service", w.service);
      if ("process" in w) field("process", id + "-process", w.process);
      if ("step" in w) field("step", id + "-step", w.step);
      if ("page" in w) field("page", id + "-page", w.page);
      if ("randomPages" in w) field("random", id + "-random", w.randomPages);
      if ("otherPages" in w) field("other", id + "-other", w.otherPages);
      if ("required" in w) field("required", id + "-required", w.required);
    });
  }

  function executions() {
    run.targets.forEach((t, i) => {
      const id = `s5-target[${i}]`;
      open("section", { id });
      text(label("target") + " · ");
      slot(id + "-id", t.targetId);
      field("requested", id + "-requested-url", t.requestedUrl);
      field("effective", id + "-effective-url", t.effectiveUrl);
      field("requestedWidth", id + "-vp-requested-w", t.viewport.requested.width);
      field("requestedHeight", id + "-vp-requested-h", t.viewport.requested.height);
      field("appliedWidth", id + "-vp-applied-w", t.viewport.applied.width);
      field("appliedHeight", id + "-vp-applied-h", t.viewport.applied.height);
      field("session", id + "-session", t.sessionLoaded ? label("sessionNotice") : false);
      list("prerequisites", id + "-prereq", t.prerequisitesMet);
      fixed("steps");
      records(id + "-step", t.steps, (step, s) => {
        field("action", step + "-action", s.action);
        field("ok", step + "-ok", s.ok);
        field("error", step + "-error", s.error);
      });
      field("declared", id + "-expect-declared", t.expect.declared);
      field("before", id + "-expect-before", t.expect.metBeforeSteps);
      field("met", id + "-expect-met", t.expect.met);
      field("established", id + "-established", t.established);
      end();
    });
  }

  const sections = [statements, legend, manifest, inventory, executions, grid, details];
  const title = (i: number) => label(`s${i + 1}Title` as Label);
  text("rgaa-assist");
  fixed("title");
  open("nav", { id: "contents", "aria-label": label("contents") });
  sections.forEach((_, i) => {
    open("a", { href: `#s${i + 1}` });
    text(title(i));
    end();
  });
  end();
  sections.forEach((section, i) => {
    open("section", { id: `s${i + 1}` });
    text(`${i + 1} · ${title(i)}`);
    open("a", { href: "#contents" });
    fixed("back");
    end();
    if (section === grid) fixed("gridGuide");
    section();
    end();
  });
  text("RGAA 4.1.2, DINUM · Licence Ouverte 2.0");
  return events;
}
