import type { RunFile, SampleWarning } from "../schema/run.ts";
import { stepAction, type Expect, type Step } from "../schema/sample.ts";
import { fields } from "./html-fields.ts";
import { FIXED_TEXT, type Lang } from "./text.ts";

/** S4. Show declared settings separately from what happened during execution.
 * The two withheld values (G8, G9) never enter a slot. */
export function inventory(run: RunFile, lang: Lang): string {
  const { field, label, list, number, pair, slot, values } = fields(lang);
  const { sample, sampleWarnings } = run;
  const { project, model, viewport } = sample;

  function expect(path: string, assertion?: Expect) {
    return field("visible", `${path}-expect-visible`, assertion?.visible)
      + field("expectUrl", `${path}-expect-url`, assertion?.url);
  }

  function step(path: string, s: Step) {
    const action = field("action", `${path}-action`, stepAction(s));
    const locator = `${path}-locator`;
    let details;
    if ("navigate" in s) details = field("url", `${path}-url`, s.navigate);
    else if ("click" in s) details = field("locator", locator, s.click);
    else if ("fill" in s) details = field("locator", locator, s.fill.locator) + pair("value", label("valueNotShown"));
    else if ("press" in s) details = field("key", `${path}-key`, s.press.key)
      + pair("locator", slot(locator, s.press.locator, "focusedElement"));
    else details = field("width", `${path}-w`, s.setViewport.width) + field("height", `${path}-h`, s.setViewport.height);
    return `<dl>${action}${details}</dl>`;
  }

  function warning(path: string, w: SampleWarning) {
    let details;
    switch (w.code) {
      case "fixed_kind_missing": details = field("kind", `${path}-kind`, w.kind); break;
      case "service_without_page": details = field("service", `${path}-service`, w.service); break;
      case "process_step_not_in_pages":
        details = field("process", `${path}-process`, w.process) + field("step", `${path}-step`, w.step);
        break;
      case "process_step_without_process":
      case "capture_setting_ignored": details = field("page", `${path}-page`, w.page); break;
      case "too_few_random_pages":
        details = field("random", `${path}-random`, w.randomPages) + field("other", `${path}-other`, w.otherPages)
          + field("required", `${path}-required`, w.required);
        break;
    }
    return `<dl>${field("code", `${path}-code`, w.code)}${details}</dl>`;
  }

  function page(p: RunFile["sample"]["pages"][number], j: number) {
    const id = `s4-page[${j}]`;
    return `<section id="${id}"><h4>${label("page")} ${number("page", j + 1)} · ${slot(`${id}-id`, p.id)}</h4><dl>`
      + field("url", `${id}-url`, p.url)
      + values("kind", `${id}-kind`, p.kinds)
      + field("service", `${id}-service`, p.service)
      + field("auth", `${id}-auth`, p.authenticated)
      + expect(id, p.expect)
      + field("screenshots", `${id}-capture-screenshots`, p.capture?.screenshots)
      + (p.capture ? values("masks", `${id}-capture-mask`, p.capture.mask) : pair("masks", label("notSet")))
      + `</dl><p>${label("noEffectInV1")}</p><strong>${label("states")}</strong>`
      + list(`${id}-state`, p.states, (path, state) =>
        "<dl>" + field("id", `${path}-id`, state.id) + expect(path, state.expect) + "</dl>"
        + `<strong>${label("steps")}</strong>` + list(`${path}-step`, state.steps, step))
      + "</section>";
  }

  return `<h3>${label("project")}</h3><dl>`
    + field("name", "s4-project-name", project.name)
    + field("rulesetId", "s4-project-ruleset", project.ruleset)
    + field("regime", "s4-project-regime", project.regime)
    + field("language", "s4-project-language", project.reportLanguage)
    + field("enabled", "s4-model-enabled", model.enabled)
    + field("allowAuth", "s4-model-allow-auth", model.allowAuthenticated)
    + field("provider", "s4-model-provider", model.provider)
    + field("model", "s4-model-model", model.model)
    + pair("sessionFile", label(sample.session?.storageState === undefined ? "sessionFileNone" : "sessionFileNamed"))
    + field("width", "s4-viewport-w", viewport?.width)
    + field("height", "s4-viewport-h", viewport?.height)
    + values("absent", "s4-absent", sample.absentKinds)
    + `</dl><h3>${label("services")}</h3>`
    + list("s4-service", sample.services, (id, s) =>
      "<dl>" + field("id", `${id}-id`, s.id) + field("name", `${id}-name`, s.name) + "</dl>")
    + `<h3>${label("processes")}</h3>`
    + list("s4-process", sample.processes, (id, p) =>
      "<dl>" + field("id", `${id}-id`, p.id) + field("name", `${id}-name`, p.name)
      + values("steps", `${id}-step`, p.steps) + "</dl>")
    + `<h3>${label("documents")}</h3><p>${label("documentsForHuman")}</p>`
    + list("s4-document", sample.documents, (id, d) =>
      "<dl>" + field("url", `${id}-url`, d.url) + field("service", `${id}-service`, d.service) + "</dl>")
    + `<h3>${label("pages")}</h3>` + sample.pages.map(page).join("")
    + `<h3>${label("safeParams")}</h3>`
    + list("s4-safeparam", sample.safeQueryParams, (id, val) => slot(id, val))
    + `<h3>${label("warnings")}</h3>` + list("s4-warning", sampleWarnings, warning);
}

/** S5. Session presence is taken from each execution, never inferred from its URL. */
export function executions(targets: RunFile["targets"], lang: Lang): string {
  const { field, label, list, slot, values } = fields(lang);
  return targets.map((t, i) => {
    const id = `s5-target[${i}]`;
    const { requested, applied } = t.viewport;
    return `<section id="${id}"><h3>${label("target")} · ${slot(`${id}-id`, t.targetId)}</h3><dl>`
      + field("requested", `${id}-requested-url`, t.requestedUrl)
      + field("effective", `${id}-effective-url`, t.effectiveUrl)
      + field("requestedWidth", `${id}-vp-requested-w`, requested.width)
      + field("requestedHeight", `${id}-vp-requested-h`, requested.height)
      + field("appliedWidth", `${id}-vp-applied-w`, applied.width)
      + field("appliedHeight", `${id}-vp-applied-h`, applied.height)
      + field("session", `${id}-session`, t.sessionLoaded ? FIXED_TEXT.sessionNotice[lang] : false)
      + values("prerequisites", `${id}-prereq`, t.prerequisitesMet)
      + `</dl><h4>${label("steps")}</h4>`
      + list(`${id}-step`, t.steps, (path, s) =>
        "<dl>" + field("action", `${path}-action`, s.action) + field("ok", `${path}-ok`, s.ok)
        + field("error", `${path}-error`, s.error) + "</dl>")
      + "<dl>" + field("declared", `${id}-expect-declared`, t.expect.declared)
      + field("before", `${id}-expect-before`, t.expect.metBeforeSteps)
      + field("met", `${id}-expect-met`, t.expect.met)
      + field("established", `${id}-established`, t.established)
      + "</dl></section>";
  }).join("");
}
