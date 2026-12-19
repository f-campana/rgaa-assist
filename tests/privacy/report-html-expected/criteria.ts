/** The full catalogue × sample grid, even for sparse accepted runs. */
import {
  catalogue, cellId, changesByOutcome, pageId, themes, type Cell, type Fixture, type Page,
} from "./fixtures.ts";
import { keyOrder, statusClass, tallyOrder, type Stream } from "./events.ts";
import { details, linkToCell } from "./evidence.ts";
import { cellReturns } from "./tasks.ts";

function tallies(out: Stream, cells: Cell[], possible: number, level: "theme" | "criterion") {
  const { span, text, count, copy, plural, word, sequence, ref, hidden } = out;
  const absent = possible - cells.length;
  const changes = changesByOutcome(cells);
  span("tallies", () => {
    for (const status of tallyOrder) {
      // The totals always refer to the local status, even on a shared page.
      const n = cells.filter(c => c.local.status === status).length;
      if (!n) continue;
      const units = {
        failed: copy("en échec", "failed"),
        needs_review: copy("à vérifier", "to review"),
        not_tested: copy(plural(n, "non testé"), "untested"),
        passed: copy(plural(n, "réussi"), "passed"),
        not_applicable: copy(plural(n, "non applicable"), "not applicable"),
      };
      span("sum-" + statusClass[status], () => {
        count("results", n);
        text(" " + units[status]);
      });
    }
    if (absent) span("sum-nt", () => {
      count("results", absent);
      text(" " + copy(plural(absent, "non examiné"), "not examined"));
    });
    if (level === "theme") {
      const changed = changes.filter(group => group.inProcess).flatMap(group => group.cells);
      const unassigned = changes.filter(group => !group.inProcess).flatMap(group => group.cells).length;
      const failures = changed.filter(c => c.joint.status === "failed").length;
      if (changed.length) span("changed", () => {
        count("results", changed.length);
        text(" " + plural(changed.length, copy("écart", "change")) + copy(" avec parcours", " with processes"));
        if (failures) {
          text(" · ");
          count("results", failures);
          text(" " + plural(failures, copy("échec lié au parcours", "process failure"),
            copy("échecs liés au parcours", "process failures")));
        }
      });
      if (unassigned) span("changed", () => {
        count("results", unassigned);
        text(plural(unassigned, copy(" écart sans parcours", " difference without a process"),
          copy(" écarts sans parcours", " differences without a process")));
      });
    }
    if (level === "criterion") {
      for (const change of changes) {
        span("changed paired", () => {
          sequence(change.cells, ", ", ({ page }) => {
            if (page.id.length <= 20) ref("page", page.i);
            else {
              text("P");
              count("page", page.i + 1);
              hidden(() => { text(" · "); ref("page", page.i); });
            }
          });
          const context = change.inProcess ? copy(" avec parcours", " with process")
            : copy(" sans parcours", " without a process");
          text(" · " + word(change.local) + copy(" sur la page · ", " on page · ") + word(change.joint) + context);
        });
      }
    }
  });
}

/** Only the first appearance of a step consumes its canonical pages slot.
 * Each later process still has its own occurrence, name and destination. */
function step(data: Fixture, out: Stream, cell: Cell, id: string, path?: string) {
  const { slot, ref, text, label, link, hidden, chip, copy } = out;
  const page = data.pageFor(id);
  function name() {
    if (path) slot(path, id);
    else if (page) ref("page", page.i);
    else ref("outside", data.outside.indexOf(id));
  }
  if (!page) {
    name();
    text(" (" + label("notInSample") + ")");
    return;
  }
  if (page === cell.page) name();
  else link(cellId(cell.criterion, page), () => {
    name();
    hidden(() => { text(" · "); ref("criterion", cell.criterion.i); });
  });
  const result = data.result(cell.criterion, page);
  text(" ");
  if (result) chip(result.local.status);
  else text("NT " + label("notExamined"));
  if (cell.joint.missingSteps.includes(id)) text(copy(" · état initial non atteint", " · initial state unreached"));
}

function populated(data: Fixture, out: Stream, cell: Cell) {
  const {
    p, section, label, text, fixed, chip, why, copy, ref, sequence, link, french,
    fold, hidden, field, values, span,
  } = out;
  const { criterion, page, local, joint } = cell;
  const localPath = `s6-r[0]-p[${cell.p}]`;
  const jointPath = `s6-r[0]-c[${cell.c}]`;
  const memberships = data.owningProcesses(page.id);
  const jointLabel = memberships.length ? label("processResult")
    : copy("Résultat enregistré sans parcours", "Recorded result without a process");
  function resultLine(name: string, record: typeof local | typeof joint) {
    p("resultLine", () => {
      text(name + " ");
      chip(record.status);
    });
    for (const code of record.reasons) text(why(code));
  }
  function process() {
    resultLine(jointLabel, joint);
    if (!memberships.length) return p("combined", copy(
      "Les deux résultats enregistrés diffèrent. Cette page ne fait partie d’aucun parcours.",
      "The two saved results differ. This page belongs to no process.",
    ));
    if (memberships.length > 1) p("combined", copy(
      "Un seul résultat regroupe ces parcours. Le détail indique le résultat de chaque page seule.",
      "One result combines these processes. Each step below shows the result for that page alone.",
    ));
    const sources = data.sources(cell);
    if (sources.length) p("where", () => {
      text(copy("Défaut observé · ", "Observed fault · "));
      sequence(sources, ", ", fault => link(fault.id, () => {
        ref("page", fault.page.i);
        text(" · ");
        ref("test", fault.question.i);
      }, "faultLink"));
    });
    for (const process of memberships) {
      p("cross", () => {
        ref("process", process.i);
        text(" ");
        sequence(process.steps, " · ", (id, index) => {
          const first = memberships.find(p => p.steps.includes(id)) === process && process.steps.indexOf(id) === index;
          const path = first ? `${jointPath}-pages[${joint.pages.indexOf(id)}]` : undefined;
          step(data, out, cell, id, path);
        });
      });
    }
  }
  function row(path: string, record: typeof local | typeof joint) {
    field("status", path + "-status", record.status);
    field("complete", path + "-complete", record.complete);
    fixed("reasons");
    values(path + "-reason", record.reasons);
  }
  function records() {
    fixed("pageResult");
    row(localPath, local);
    text(jointLabel);
    row(jointPath, joint);
    if (!memberships.length) {
      fixed("pages");
      sequence(joint.pages, ", ", (id, index) => step(data, out, cell, id, `${jointPath}-pages[${index}]`));
    }
    fixed("notRun");
    values(jointPath + "-notrun", joint.notRun);
    fixed("missing");
    if (!joint.missingSteps.length) fixed("none");
    sequence(joint.missingSteps, ", ", (id, index) => step(data, out, cell, id, `${jointPath}-missing[${index}]`));
  }
  p("arrival quoted", () => french("title", criterion.i));
  section("twoResults", () => {
    section("local", () => resultLine(label("pageResult"), local), localPath);
    if (memberships.length || local.status !== joint.status) section("collective", process, jointPath);
  });
  cellReturns(data, out, cellId(criterion, page));
  details(data, out, cell);
  section("recordFoot", () => {
    fold("records", () => {
      text(copy("Données du résultat", "Result data"));
      hidden(() => {
        text(" · ");
        ref("criterion", criterion.i);
        text(" · ");
        ref("page", page.i);
      });
    }, records);
    link(pageId(page), () => {
      span("up");
      text(label("page") + " ");
      ref("page", page.i);
    }, "resume");
  });
}

export function criteria(data: Fixture, out: Stream) {
  const {
    chapter, copy, p, sequence, chip, text, label, span, section, count, slot, ref, fold, node, french,
    title, heading, link,
  } = out;
  function oneCell(criterion: Cell["criterion"], page: Page) {
    const cell = data.result(criterion, page);
    const id = cellId(criterion, page);
    section("cell", () => {
      p("cellHead", () => {
        text(label("page") + " ");
        count("page", page.i + 1);
        text(" · ");
        if (cell) slot(`s6-r[0]-c[${cell.c}]-page`, cell.joint.pageId);
        else ref("page", page.i);
        text(copy(" Critère ", " Criterion "));
        ref("criterion", criterion.i);
      });
      if (cell) populated(data, out, cell);
      else {
        text("NT " + label("notExamined"));
        cellReturns(data, out, id);
      }
    }, id);
  }
  function oneCriterion(criterion: Cell["criterion"]) {
    const id = `s6-crit[${criterion.i}]`;
    const rows = data.cells.filter(c => c.criterion === criterion);
    fold("criterion", () => {
      node("span", { class: "critName", lang: "fr" }, () => {
        slot(id + "-id", criterion.id);
        slot(id + "-title", criterion.title);
      });
      tallies(out, rows, data.pages.length, "criterion");
    }, () => section("cells", () => {
      if (data.pages.length > 4) node("ul", { class: "shortcuts" }, () => {
        for (const page of data.pages) linkToCell(out, page, criterion);
      });
      for (const page of data.pages) oneCell(criterion, page);
      p("footNav", () => {
        link("theme-" + criterion.theme.number, () => { span("up"); french("theme", criterion.theme.i); });
        link("s6", () => { span("up"); text(title("s6")); });
      });
    }), id);
  }
  const hasUnassignedChanges = data.cells.some(c => !c.joint.processes.length && c.local.status !== c.joint.status);
  chapter("s6", () => {
    p("key", () => sequence(keyOrder, " ", chip));
    for (const theme of themes) {
      const members = catalogue.filter(c => c.theme === theme);
      const rows = data.cells.filter(c => c.criterion.theme === theme);
      fold("theme", () => {
        span("themeName", () => {
          text(String(theme.number).padStart(2, "0"));
          french("theme", theme.i);
        });
        tallies(out, rows, members.length * data.pages.length, "theme");
      }, () => section("criteria", () => {
        heading(3, () => {
          text(theme.number + ". ");
          french("theme", theme.i);
        }, { class: "vh" });
        members.forEach(oneCriterion);
      }), "theme-" + theme.number);
    }
  }, hasUnassignedChanges ? copy(
    "Les nombres comptent les critères sur chaque page seule. Ouvrez un critère pour comparer les résultats enregistrés. Les écarts sans parcours sont indiqués séparément.",
    "Counts refer to criterion results on individual pages. Open a criterion to compare the saved results. Differences without a process are shown separately.",
  ) : copy(
    "Les nombres comptent les critères sur chaque page seule. Les écarts indiquent le résultat sur la page seule, puis avec le parcours. Ouvrez un critère pour voir les deux résultats.",
    "Counts refer to criterion results on individual pages. Changes show the result on the page alone, then with the process. Open a criterion to compare both results.",
  ));
}
