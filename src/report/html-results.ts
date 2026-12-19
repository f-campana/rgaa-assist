/** S6 and S7 use the same joins and link targets (report structure §§1, 3).
 * Keep the original positions even where the display order differs. */
import type { Status } from "../schema/common.ts";
import type { CriterionOnPageInProcess, Observation, RunFile } from "../schema/run.ts";
import type { Catalogue } from "./catalogue.ts";
import { escapeText, fields } from "./html-fields.ts";
import { STATUS_LABELS, STATUS_LETTERS, catalogueTitleText, type Lang } from "./text.ts";

const needsBlock = (s: Status) => s === "failed" || s === "needs_review";
// Both components of every composite key are constrained ids.
const key = (a: string, b: string) => `${a}/${b}`;
const cell = (i: number, j: number) => `s6-i[${i}]-j[${j}]`;
const block = (p: number) => `s7-r[0]-p[${p}]`;

function indexed<T>(items: readonly T[], identity: (item: T) => string) {
  return new Map(items.map((item, index) => [identity(item), { item, index }]));
}

/** A repeated reference within one record still points at one record. */
function resolve<T>(refs: string[], index: Map<string, { item: T; index: number }>) {
  return [...new Set(refs)].map(ref => index.get(ref)!).sort((a, b) => a.index - b.index);
}

export function results(run: RunFile, catalogue: Catalogue, lang: Lang) {
  const { field, label, list, pair, reason, slot, values } = fields(lang);
  const reduced = run.reduced[0]!; // C2
  const criteria = indexed(catalogue.criteria, c => c.id);
  const pages = indexed(run.sample.pages, page => page.id);
  const targets = indexed(run.targets, t => t.targetId);
  const observations = indexed(run.observations, o => o.id);
  const findings = indexed(run.findings, f => key(f.test, f.targetId));
  const level1 = indexed(reduced.criterionOnTarget, t => key(t.criterion, t.targetId));
  const level2 = indexed(reduced.criterionOnPage, p => key(p.criterion, p.pageId));
  const level3 = indexed(reduced.criterionOnPageInProcess, c => key(c.criterion, c.pageId));

  // C7 gives a one-to-one pairing regardless of array order.
  const blocks = new Set<number>();
  for (const [id, { item, index }] of level2) {
    if (needsBlock(item.status) || needsBlock(level3.get(id)!.item.status)) blocks.add(index);
  }

  function status(path: string, code: Status) {
    return `<strong>${STATUS_LETTERS[code]} · ${escapeText(STATUS_LABELS[code][lang])}</strong> (${slot(path, code)})`;
  }

  function processLinks(prefix: string, heading: string, entry: CriterionOnPageInProcess) {
    function link(path: string, id: string) {
      const value = slot(path, id);
      const page = pages.get(id);
      if (!page) return `${value} (${label("notInSample")})`;
      const p = level2.get(key(entry.criterion, id))?.index;
      const dest = p !== undefined && blocks.has(p) ? block(p) : cell(criteria.get(entry.criterion)!.index, page.index);
      return `<a href="#${dest}" aria-describedby="${heading}">${value}</a>`;
    }
    return pair("pages", list(`${prefix}-pages`, entry.pages, link))
      + pair("missing", list(`${prefix}-missing`, entry.missingSteps, link));
  }

  function row(criterion: Catalogue["criteria"][number], i: number) {
    const id = `s6-crit[${i}]`;
    const heading = `${id}-heading`;
    const cells = run.sample.pages.map((page, j) => {
      const address = key(criterion.id, page.id);
      const proc = level3.get(address);
      const pageLink = `<a href="#s4-page[${j}]">${label("page")} ${j + 1}</a>`;
      const start = `<li id="${cell(i, j)}">${pageLink}`;
      if (!proc) return `${start} · NT · ${label("notExamined")}</li>`;
      const own = level2.get(address)!;
      const c = `s6-r[0]-c[${proc.index}]`;
      const p = `s6-r[0]-p[${own.index}]`;
      return start
        + `<dl id="${c}">`
        + pair("page", slot(`${c}-page`, proc.item.pageId))
        + pair("processResult", status(`${c}-status`, proc.item.status))
        + pair("reasons", list(`${c}-reason`, proc.item.reasons, reason))
        + field("complete", `${c}-complete`, proc.item.complete)
        + values("notRun", `${c}-notrun`, proc.item.notRun)
        + processLinks(c, heading, proc.item)
        + `</dl><dl id="${p}">`
        + pair("pageResult", status(`${p}-status`, own.item.status))
        + pair("reasons", list(`${p}-reason`, own.item.reasons, reason))
        + field("complete", `${p}-complete`, own.item.complete)
        + "</dl></li>";
    });
    return `<section id="${id}"><h3 id="${heading}" lang="fr">${slot(`${id}-id`, criterion.id)} · ${slot(`${id}-title`, catalogueTitleText(criterion.title))}</h3>`
      + `<ol class="cells">${cells.join("")}</ol></section>`;
  }

  function observation(id: string, o: Observation) {
    return `<li id="${id}"><dl>`
      + field("check", `${id}-check`, o.checkId)
      + field("outcome", `${id}-outcome`, o.outcome)
      + field("fingerprint", `${id}-fingerprint`, o.fingerprint)
      + pair("evidence", list(`${id}-e`, o.evidence, (path, e) =>
        "<dl>" + field("kind", `${path}-kind`, e.kind)
        + field("locator", `${path}-locator`, e.locator)
        + pair("snippet", `<code>${slot(`${path}-snippet`, e.snippet)}</code>`)
        + field("note", `${path}-note`, e.note)
        + field("redactions", `${path}-redactions`, e.redactions) + "</dl>"))
      + "</dl></li>";
  }

  function finding(id: string, f: RunFile["findings"][number]) {
    const linked = resolve(f.observations, observations).map(({ item, index }) => observation(`${id}-o[${index}]`, item));
    return `<li id="${id}"><dl>`
      + field("test", `${id}-test`, f.test)
      + pair("status", status(`${id}-status`, f.status))
      + pair("reasons", f.reason === undefined ? `<em>${label("none")}</em>` : reason(`${id}-reason`, f.reason))
      + field("complete", `${id}-complete`, f.complete)
      + values("notRun", `${id}-notrun`, f.notRun)
      + "</dl>"
      + `<strong>${label("observations")}</strong>`
      + (linked.length ? `<ol>${linked.join("")}</ol>` : ` <em>${label("none")}</em>`)
      + "</li>";
  }

  function target(id: string, t: typeof reduced.criterionOnTarget[number]) {
    const tests = resolve(t.tests.map(test => key(test, t.targetId)), findings);
    return `<li id="${id}"><h4>${label("target")} · ${slot(`${id}-target`, t.targetId)}</h4>`
      + (targets.get(t.targetId)!.item.sessionLoaded ? `<p class="notice">${label("sessionNotice")}</p>` : "")
      + "<dl>" + pair("status", status(`${id}-status`, t.status))
      + pair("reasons", list(`${id}-reason`, t.reasons, reason))
      + field("complete", `${id}-complete`, t.complete)
      + values("notRun", `${id}-notrun`, t.notRun)
      + `</dl><strong>${label("findings")}</strong><ol>`
      + tests.map(({ item, index }) => finding(`${id}-f[${index}]`, item)).join("")
      + "</ol></li>";
  }

  function detail(p: number) {
    const id = block(p);
    const heading = `${id}-heading`;
    const own = reduced.criterionOnPage[p]!;
    const proc = level3.get(key(own.criterion, own.pageId))!.item;
    const criterion = criteria.get(own.criterion)!;
    const entries = resolve(own.targets.map(t => key(own.criterion, t)), level1);
    return `<section id="${id}"><h3 id="${heading}"><span lang="fr">${slot(`${id}-criterion`, criterion.item.id)} · ${slot(`${id}-title`, catalogueTitleText(criterion.item.title))}</span> · ${label("page")} ${slot(`${id}-page`, own.pageId)}</h3>`
      + "<dl>" + pair("processResult", status(`${id}-l3-status`, proc.status))
      + pair("pageResult", status(`${id}-l2-status`, own.status))
      + processLinks(id, heading, proc)
      + "</dl><ol>"
      + entries.map(({ item, index }) => target(`${id}-t[${index}]`, item)).join("")
      + "</ol></section>";
  }

  return {
    grid: `<section id="s6-r[0]">${catalogue.criteria.map(row).join("")}</section>`,
    details: `<section id="s7-r[0]">${blocks.size ? [...blocks].map(detail).join("") : `<p>${label("none")}</p>`}</section>`,
  };
}
