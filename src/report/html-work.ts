/** The two saved work lists and their return routes. Questions are French
 * catalogue text. Backticks delimit inline code and grant no HTML privileges. */
import { groupBy, key, themeOf } from "./html-index.ts";
import type { Task, TaskGroup, TaskTarget } from "./html-tasks.ts";
import { chapter, count, disclosure, invisible, jump, jumpTo, tests, up, type View } from "./html-view.ts";
import { catalogueTitleText } from "./text.ts";

function question(v: View, task: Task): string {
  const lines = v.index.catalogue.questions.get(task.test)!;
  const formatted = lines.map((line, i) => catalogueTitleText(line).split("`").map((part, j) => {
    if (!part) return "";
    const text = v.slot(`${task.id}-line[${i}]-part[${j}]`, part);
    return j % 2 ? `<code>${text}</code>` : text;
  }).join(""));
  const rest = formatted.slice(1).map(text => `<li>${text}</li>`).join("");
  return `<section class="question" lang="fr"><p>${formatted[0]}</p>${rest ? `<ul>${rest}</ul>` : ""}</section>`;
}

function assignment(v: View, task: Task): string {
  const { l, ref, slot, choiceSuffix, reasonName } = v;
  const { id, detail, criterion, test, targetId, destination } = task;
  const label = detail ? l("Détail du test", "Test detail") : l("Critère ", "Criterion ") + ref.criterion(criterion);
  const route = jumpTo(destination, `<strong>${slot(id + "-test", test)}${choiceSuffix(task)}</strong>`
    + `<span>${label}${jump}</span>${invisible(" · " + ref.target(targetId))}`, "taskRef");
  const context = `<p class="arrival">${ref.target(targetId)} · ${reasonName(task.reason)}</p>`;
  return `<li class="assignment" id="${id}">${context}<section>${route}${question(v, task)}</section></li>`;
}

function targetList(v: View, group: TaskGroup, target: TaskTarget): string {
  const { ref, l, entries, sections, why, label, slot, number, reasonName, backToTop } = v;
  const { tasks, targetId, id } = target;
  const reason = reasonName(group.reason);
  const heading = slot(tasks[0]!.id + "-target", targetId);
  // Catalogue order is numeric. Stable sorting leaves duplicates in list order.
  const rank = (t: Task) => v.index.testIndex.get(t.test)!.index;
  const ordered = tasks.toSorted((a, b) => rank(a) - rank(b));
  const themes = groupBy(ordered, t => themeOf(t.test));
  const context = invisible(" · " + ref.target(targetId) + " · " + reason);
  const first = jumpTo(ordered[0]!.id, l("Première question", "First question") + context);
  const others = group.targets.filter(t => t !== target).map(t =>
    jumpTo(t.id, ref.target(t.targetId) + invisible(" · " + reason)));
  const switches = others.length ? disclosure("switcher",
    l("Autres cibles", "Other targets") + " · " + number("targets", others.length) + invisible(" · " + reason + " · " + ref.target(targetId)),
    `<p class="byTarget">${others.join(" · ")}</p>`) : "";
  const title = `<section class="targetHeader"><p class="eyebrow">${reason}</p><h4>${ref.target(targetId)}</h4>`
    + `<p>${why(group.reason)}</p><p class="taskStart">${entries(tasks.length)} · ${first}</p>${switches}</section>`;
  const choices = themes.size > 1 ? '<ul class="shortcuts">' + Array.from(themes.keys(), n =>
    `<li>${jumpTo(`${id}-theme-${n}`, ref.theme(n) + context)}</li>`).join("") + "</ul>" : "";
  const parts = Array.from(themes, ([n, items]) =>
    `<section class="questions" id="${id}-theme-${n}"><p class="smallHead"><strong>${n}. ${ref.theme(n)}</strong> `
    + `<span>${ref.target(targetId)}</span></p><ol>${items.map(t => assignment(v, t)).join("")}</ol></section>`);
  const section = group.manual ? "manual" : "untested";
  const end = `<p class="footNav" id="${id}-end">${jumpTo(id, up + ref.target(targetId) + invisible(" · " + reason))} `
    + `${jumpTo(section, sections[section])} ${backToTop()}</p>`;
  const skip = jumpTo(id + "-end", label("skip") + context, "skip");
  const tip = l("« Détail du test » ouvre sa fiche. « Critère » donne le contexte de la page lorsqu’il n’y a pas de fiche individuelle.",
    "“Test detail” opens an individual record. “Criterion” shows page context when there is no separate record.");
  const body = `<section class="taskPanel" id="${id}">${skip}${title}<p class="hint">${tip}</p>${choices}${parts.join("")}${end}</section>`;
  return disclosure("taskTarget", `<strong>${heading}</strong><span class="measure">${entries(tasks.length)}</span>`
    + invisible(" · " + reason), body);
}

function taskGroup(v: View, group: TaskGroup): string {
  const { l, slot, number, entries, reasonName, why, targetsWord } = v;
  const { reason, tasks, targets, id } = group;
  const n = new Set(tasks.map(t => t.test)).size;
  const distinct = l(tests(n) + " " + count(n, "distinct"), "distinct " + tests(n));
  const heading = `<strong>${reasonName(reason)}</strong><span class="measure"><span>${entries(tasks.length)}</span>`
    + `<span>${number("tests", n)} ${distinct}</span><span>${number("targets", targets.length)} ${targetsWord(targets.length)}</span></span>`;
  const lead = `<h3>${reasonName(reason)}</h3><p>${why(reason)} <code>${slot(tasks[0]!.id + "-reason", reason)}</code></p>`;
  return disclosure("taskGroup", heading, `<section class="taskContent" id="${id}">${lead}`
    + targets.map(t => targetList(v, group, t)).join("") + "</section>");
}

export function workLists(v: View): string {
  const { l, entries, index, sections, chapterHead, none, tasks, listScope } = v;
  const section = (id: "manual" | "untested", groups: TaskGroup[], desc: string) =>
    chapter(id, chapterHead(sections[id], desc) + (groups.length ? groups.map(g => taskGroup(v, g)).join("") : `<p>${none}</p>`));
  return section("manual", tasks.manualGroups, entries(index.reviewRows.length) + " · "
    + l("Choisissez un motif, puis la page et son état. Chaque fiche reprend la question officielle en français.",
      "Choose a reason, then the page and its state. Each entry includes the official question in French."))
    + section("untested", tasks.untestedGroups, entries(index.untestedRows.length) + " · " + listScope() + ". "
      + l("Consultez le motif avant de relancer une vérification.", "Check the reason before rerunning a check."));
}

export function resumeFor(v: View, test: string, target: string): string {
  const { ref, l, choiceSuffix } = v;
  const tasks = v.tasks.byTest.get(key(test, target)) ?? [];
  return tasks.map(t => jumpTo(t.id, up + "<span>" + l("Reprendre ", "Resume ")
    + ref.test(test) + " · " + ref.target(target) + choiceSuffix(t) + "</span>", "resume")).join(" ");
}

export function cellReturns(v: View, cell: string): string {
  const { l, ref, sections, choiceSuffix, reasonName } = v;
  const tasks = v.tasks.byCell.get(cell);
  if (!tasks?.length) return "";
  const lists = Array.from(groupBy(tasks, t => t.targetId), ([target, same]) => {
    const work = Array.from(groupBy(same, t => t.manual), ([manual, subset]) => {
      const links = subset.map(t => `<li>${jumpTo(t.id, ref.test(t.test) + choiceSuffix(t)
        + invisible(" · " + ref.target(target) + " · " + reasonName(t.reason)))}</li>`);
      return `<section><p>${manual ? sections.manual : sections.untested}</p><ul class="cellLinks">${links.join("")}</ul></section>`;
    });
    return `<section class="returnGroup"><p><strong>${ref.target(target)}</strong></p>${work.join("")}</section>`;
  });
  const note = l("Les tests ci-dessous renvoient à leur consigne. Le rapport ne contient pas de fiche individuelle pour ces tests.",
    "The links below return to the instructions. There is no separate record for these tests.");
  return `<section class="returnHome"><p><strong>${l("Reprendre un test", "Resume a test")}</strong> · ${note}</p>${lists.join("")}</section>`;
}
