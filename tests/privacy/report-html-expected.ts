/**
 * Independent fixture projection for privacy design §5. No renderer, rendered
 * sample or expected-output snapshot is used. Static wording and layout follow
 * the approved bilingual template. The technical fields retain K3's inventory.
 */
import type { RunFile } from "../../src/schema/run.ts";
import {
  REASON_LABELS, SAMPLE_UNVERIFIABLE_TEXT, WHAT_THIS_IS_NOT_TEXT, type Lang,
} from "../../src/report/text.ts";
import { project } from "./report-html-expected/fixtures.ts";
import { eventStream, keyOrder, type Event } from "./report-html-expected/events.ts";
import { desk, pagesChapter } from "./report-html-expected/pages.ts";
import { taskChapters } from "./report-html-expected/tasks.ts";
import { failures } from "./report-html-expected/evidence.ts";
import { criteria } from "./report-html-expected/criteria.ts";

export type { Event };

export function expectedBody(run: RunFile, lang: Lang): Event[] {
  const data = project(run);
  const stream = eventStream(data, lang);
  const {
    events, copy, title, label, fixed, text, open, end, node, span, section, heading, p, link, hidden, ref,
    count, slot, field, values, sequence, fold, chip, back, chapter, why,
  } = stream;
  const { covered, notCovered } = run.statements;
  const samples = run.sample.pages;

  function introduction() {
    node("header", { id: "overview" }, () => {
      link("desk", copy("Aller aux résultats", "Skip to results"), "skip");
      section("frame", () => {
        section("signature", () => {
          span("brand", () => { span("mark"); text("rgaa-assist"); });
          span("category", copy("Vérifications automatiques", "Automatic checks"));
          span("stamp", () => {
            text("RGAA ");
            slot("s0-version", covered.ruleset.version);
            span("sep", "/");
            slot("s0-date", run.manifest.startedAt.substring(0, 10));
          });
        });
        heading(1, () => slot("s0-name", run.sample.project.name));
        p("warning", WHAT_THIS_IS_NOT_TEXT[lang]);
        p("printOnly", copy(
          "Cette impression reprend les rubriques ouvertes au moment de l’impression. Ouvrez les autres dans le fichier HTML.",
          "This printout includes the sections open at print time. Open the others in the HTML file.",
        ));
      });
    });
    node("nav", { class: "tabs", "aria-label": label("contents") }, () => {
      node("ul", { class: "frame" }, () => {
        for (const id of ["overview", "failures", "manual", "untested", "pages", "s6", "s1", "s2"] as const) {
          if (id !== "failures" || data.faults.length) link(id, title(id));
        }
      });
    });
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
  function list(key: Parameters<typeof label>[0], prefix: string, items: readonly string[]) {
    fixed(key);
    records(prefix, items, slot);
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
    heading(3, label("project"));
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
    heading(3, label("services"));
    records("s4-service", services, (id, service) => {
      field("id", id + "-id", service.id);
      field("name", id + "-name", service.name);
    });
    heading(3, label("processes"));
    records("s4-process", processes, (id, process) => {
      field("id", id + "-id", process.id);
      field("name", id + "-name", process.name);
      list("steps", id + "-step", process.steps);
    });
    heading(3, label("documents"));
    fixed("documentsForHuman");
    records("s4-document", documents, (id, document) => {
      field("url", id + "-url", document.url);
      field("service", id + "-service", document.service);
    });
    heading(3, label("pages"));
    samples.forEach((page, p) => {
      const id = `s4-page[${p}]`;
      open("section", { id });
      heading(4, () => {
        text(label("page") + " ");
        count("page", p + 1);
        text(" · ");
        slot(id + "-id", page.id);
      });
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
    heading(3, label("safeParams"));
    records("s4-safeparam", safeQueryParams, slot);
    heading(3, label("warnings"));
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
      heading(3, () => {
        text(label("target") + " · ");
        slot(id + "-id", t.targetId);
      });
      field("requested", id + "-requested-url", t.requestedUrl);
      field("effective", id + "-effective-url", t.effectiveUrl);
      field("requestedWidth", id + "-vp-requested-w", t.viewport.requested.width);
      field("requestedHeight", id + "-vp-requested-h", t.viewport.requested.height);
      field("appliedWidth", id + "-vp-applied-w", t.viewport.applied.width);
      field("appliedHeight", id + "-vp-applied-h", t.viewport.applied.height);
      field("session", id + "-session", t.sessionLoaded ? label("sessionNotice") : false);
      list("prerequisites", id + "-prereq", t.prerequisitesMet);
      heading(4, label("steps"));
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

  function sublink(id: "manual" | "untested" | "s4" | "s2") {
    link(id, () => { text(title(id)); span("jump"); }, "subLink");
  }

  function scope() {
    section("scopeGrid", () => {
      heading(3, label("coveredHeading"));
      field("rulesetId", "s1-ruleset-id", covered.ruleset.id);
      field("rulesetVersion", "s1-ruleset-version", covered.ruleset.version);
      fixed("pageExamined");
      values("s1-page", covered.pagesExamined);
      fixed("targetExamined");
      values("s1-target", covered.targetsExamined);
      field("testsDecided", "s1-tests-decided", covered.testsDecided);
      fixed("sessionCount");
      count("sessions", data.sessions);
      p("hint", label("testsDecidedNote"));
      section("gaps", () => {
        heading(3, label("notCoveredHeading"));
        text("\n      ");
        node("section", { id: "gaps" }, () => {
          heading(4, copy("Cibles non atteintes", "Unreached targets"));
          if (data.mismatch) p("warn", () => {
            text(copy("La liste et les états enregistrés diffèrent. Consultez ", "This list differs from the recorded states. See "));
            link("executions", copy("les données des cibles", "the target records"));
            text(".");
          });
          records("s1-notexamined", notCovered.targetsNotExamined, (id, gap) => {
            const target = data.executionFor(gap.targetId);
            slot(id + "-target", gap.targetId);
            text(" · " + why(gap.reason));
            slot(id + "-reason", gap.reason);
            text(" · ");
            link(`s5-target[${target.i}]`, () => {
              text(copy("Voir les étapes", "See steps"));
              hidden(() => { text(" · "); ref("target", target.i); });
            });
          });
        });
        text("\n      ");
        node("section", { id: "missing" }, () => {
          heading(4, copy("Étapes distinctes hors échantillon", "Distinct steps outside the sample"));
          if (!data.outside.length) fixed("none");
          data.outside.forEach((step, i) => {
            ref("outside", i);
            text(" · ");
            sequence(data.owningProcesses(step), ", ", process => ref("process", process.i));
          });
        });
        text("\n      ");
        node("section", { id: "paper" }, () => {
          heading(4, label("documents"));
          if (!run.sample.documents.length) fixed("none");
          run.sample.documents.forEach((_, i) => {
            ref("document", i);
            text(" · ");
            link(`s4-document[${i}]`, () => {
              text(copy("Données du document ", "Document details "));
              count("document", i + 1);
            });
          });
        });
        text("\n      ");
        p("footNav", () => { sublink("manual"); text(" "); sublink("untested"); });
      });
    });
    heading(3, label("sampleUnverifiableHeading"));
    node("ul", { class: "limits" }, () => {
      for (const sentence of SAMPLE_UNVERIFIABLE_TEXT) text(sentence[lang]);
    });
    p("footNav", () => { sublink("s4"); text(" "); sublink("s2"); });
  }

  function sheet(id: string, name: string, contents: () => void) {
    fold("appendix", name, () => section("technical", contents, id));
  }

  function legend() {
    fixed("legendLetters", "legendNt", "legendAggregates");
    heading(3, label("statuses"));
    node("dl", { class: "legendList" }, () => {
      for (const code of keyOrder) { chip(code); text(code); }
    });
    sheet("reasons", label("reasons"), () => {
      for (const [code, pair] of Object.entries(REASON_LABELS)) text(code + pair[lang]);
    });
    p("hint", label("encoding"));
  }

  introduction();
  node("main", { class: "frame" }, () => {
    desk(data, stream);
    failures(data, stream);
    taskChapters(data, stream);
    pagesChapter(data, stream);
    criteria(data, stream);
    chapter("s1", scope);
    chapter("s4", () => {
      sheet("inventory", copy("Échantillon et réglages", "Sample and settings"), inventory);
      sheet("executions", copy("Cibles et étapes", "Targets and steps"), executions);
      sheet("s3", copy("Versions et exécution", "Versions and run"), manifest);
    });
    chapter("s2", legend);
  });
  node("footer", { class: "frame" }, () => {
    text("rgaa-assist · RGAA 4.1.2 · DINUM · ");
    node("span", { lang: "fr" }, "Licence Ouverte 2.0");
    back();
  });
  return events;
}
