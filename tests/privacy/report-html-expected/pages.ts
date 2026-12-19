/** Cover routes, the process map and per-page reading order. */
import {
  cellId, changesByOutcome, pageId, type Cell, type Fixture, type Page, type Process, type Target,
} from "./fixtures.ts";
import { tallyOrder, type Stream } from "./events.ts";
import { untestedScope } from "./tasks.ts";

function effects(data: Fixture, out: Stream, page: Page, process: Process, place: "pageEffect" | "mapEffect") {
  const { text, copy, p, ref, french, sequence, link, hidden } = out;
  const related = data.related(page, process);
  if (!related.length) return;
  p("related " + place, () => {
    if (place === "mapEffect") text(copy("Dans ce parcours", "In this process"));
    else ref("process", process.i);
    text(" ");
    sequence(related, " · ", fault => link(fault.id, () => {
      french("theme", fault.question.criterion.theme.i);
      text(" ");
      ref("test", fault.question.i);
      text(copy(" sur ", " on "));
      ref("page", fault.page.i);
      hidden(() => {
        text(copy(" · parcours de ", " · process for "));
        ref("page", page.i);
      });
    }));
  });
}

function map(data: Fixture, out: Stream) {
  const { copy, label, text, span, p, section, node, count, ref, link, hidden, failureCount, sequence } = out;
  const { pages, processes, executions, faults, outside, owningProcesses } = data;
  function step(id: string, process?: Process) {
    const page = data.pageFor(id);
    if (!page) return node("li", { class: "mapMissing" }, () => {
      span("pin");
      ref("outside", outside.indexOf(id));
      text(copy("Hors de l’échantillon", "Outside the sample"));
    });
    const local = faults.filter(f => f.page === page);
    const identify = () => hidden(() => { text(" · "); ref("page", page.i); });
    span("pin", () => { text("P"); count("page", page.i + 1); });
    // The linked name and its state list are two parts of one map entry.
    span("mapName", () => {
      link(pageId(page), () => ref("page", page.i));
      if (local.length) link(local.length === 1 ? local[0]!.id : pageId(page), () => {
        failureCount(local.length);
        identify();
      }, "faultLink");
    });
    span("stateNames", () => {
      sequence(executions.filter(t => t.page === page), " · ", target => {
        if (target.established) ref("state", target.i);
        else {
          const firstGap = target.gaps[0];
          const destination = firstGap === undefined ? `s5-target[${target.i}]` : `s1-notexamined[${firstGap}]`;
          link(destination, () => {
            ref("state", target.i);
            text(copy(" non atteint", " unreached"));
            identify();
          }, "warn");
        }
        if (target.sessionLoaded) text(copy(" · session enregistrée", " · saved session"));
      });
    });
    if (process) effects(data, out, page, process, "mapEffect");
  }
  for (const process of processes) {
    section("journey", () => {
      p("procTitle", () => ref("process", process.i));
      node("ol", { class: "stepMap" }, () => process.steps.forEach(id => step(id, process)));
    });
  }
  const other = pages.filter(page => !owningProcesses(page.id).length);
  if (other.length) section("journey", () => {
    p("procTitle", processes.length ? copy("Autres pages", "Other pages") : label("pages"));
    node("ul", { class: "stepMap separate" }, () => other.forEach(page => step(page.id)));
  });
}

export function desk(data: Fixture, out: Stream) {
  const {
    section, heading, title, copy, p, text, plural, targets, fixed, link, span, slot, count, reason, fold,
  } = out;
  const { covered, notCovered } = data.run.statements;
  const { testsDecided: n } = covered;
  const pageCount = new Set(covered.pagesExamined).size;
  const targetCount = new Set(covered.targetsExamined).size;
  const { testsForReview, testsNotTested, targetsNotExamined } = notCovered;
  function route(id: string, cls: string, name: string | (() => void), number: () => void) {
    link(id, () => { span("routeName", name); number(); span("jump"); }, "route " + cls);
  }
  function small(id: string, metric: string, amount: number, unit: string) {
    link(id, () => {
      slot("ux-" + metric, amount);
      text(" " + unit);
      span("jump");
    }, "smallLink");
  }
  section("desk", () => {
    section("work", () => {
      heading(2, copy("Travail à poursuivre", "Next steps"));
      p("decision", () => {
        if (n === 0) text(copy("Aucun test n’a été tranché automatiquement.", "No test received an automatic decision."));
        else {
          text(copy("L’outil a tranché ", ""));
          count("decided", n);
          text(copy(
            " " + plural(n, "test") + " " + plural(n, "distinct") + " sur au moins une cible.",
            " distinct " + plural(n, "test") + " had a decision on at least one target.",
          ));
        }
        text(" ");
        link("s1", copy("Limites", "Limits"));
      });
      if (data.faults.length) route("failures", "faultRoute", () => {
        text(title("failures"));
        span("rowHint", copy("Regroupés par test et par page", "Grouped by test and page"));
      }, () => slot("ux-fail-groups", data.faults.length));
      text("\n      ");
      section("routeGroup", () => {
        route("manual", "primaryRoute", title("manual"), () => slot("ux-reviewed", testsForReview.length));
        for (const group of data.groups.filter(g => g.list === "manual")) {
          route(group.targets[0]!.id, "reasonRoute", reason(group.reason), () => count("entries", group.members.length));
        }
      });
      text("\n      ");
      route("untested", "ntRoute", () => {
        text(title("untested"));
        span("rowHint", () => untestedScope(data, out));
      }, () => slot("ux-not-run", testsNotTested.length));
      text("\n      ");
      p("units", copy(
        "Chaque entrée correspond à un test sur une cible, c’est-à-dire une page dans un état donné.",
        "Each review or untested entry is one test on one target, a page in a particular state.",
      ));
    });
    section("scope", () => {
      heading(2, copy("Échantillon", "Sample"));
      p("scopeLine", () => {
        slot("ux-pages", pageCount);
        text(" " + plural(pageCount, "page") + " · ");
        slot("ux-targets", targetCount);
        text(" " + targets(targetCount) + " " + copy(plural(targetCount, "examinée"), "examined"));
      });
      if (data.sessions) p("sessionLine", () => {
        fixed("sessionCount");
        text(" · ");
        count("sessions", data.sessions);
      });
      if (data.pages.length > 6 || data.processes.length > 2) {
        fold("mapFold", copy("Voir les parcours et les pages", "View processes and pages"), () => map(data, out));
      } else map(data, out);
      section("gapList", () => {
        const gaps = targetsNotExamined.length;
        const missing = data.outside.length;
        const docs = data.run.sample.documents.length;
        small("gaps", "unreached", gaps, data.mismatch
          ? plural(gaps, copy("entrée dans la liste des cibles non atteintes", "entry in the unreached list"),
            copy("entrées dans la liste des cibles non atteintes", "entries in the unreached list"))
          : plural(gaps, copy("cible non atteinte", "unreached target"), copy("cibles non atteintes", "unreached targets")));
        small("missing", "missing", missing, plural(missing,
          copy("étape hors échantillon", "step outside the sample"),
          copy("étapes distinctes hors échantillon", "distinct steps outside the sample")));
        small("paper", "paper", docs, plural(docs,
          copy("document à examiner", "document to review"), copy("documents à examiner", "documents to review")));
      });
    });
  }, "desk");
}

export function pagesChapter(data: Fixture, out: Stream) {
  const {
    chapter, copy, text, fixed, title, heading, p, node, ref, count, link, section, chip, fold, why, word, reason,
    sequence, targets, failureCount, hidden, span,
  } = out;
  function targetRecord(target: Target) {
    const identify = () => hidden(() => { text(" · "); ref("target", target.i); });
    section("pageTarget", () => {
      heading(4, () => ref("target", target.i));
      const { gaps, established } = target;
      if (!established && gaps.length === 0) {
        p("warn", copy("Cible non atteinte. Aucun motif dans la liste.", "Target not reached. No reason on the list."));
      } else if (!established && gaps.length === 1) {
        p("warn", why(data.run.statements.notCovered.targetsNotExamined[gaps[0]!]!.reason));
      } else if (gaps.length) {
        p("warn", () => {
          text(established
            ? copy("Cible atteinte, mais signalée comme non atteinte dans la liste. ", "Target reached, but listed as unreached. ")
            : copy("Cible non atteinte. Plusieurs entrées dans la liste. ", "Target not reached. Several entries on the list. "));
          sequence(gaps, " · ", i => link(`s1-notexamined[${i}]`, () => {
            text(copy("Entrée ", "Entry "));
            count("order", i + 1);
            identify();
          }));
        });
      }
      if (target.sessionLoaded) fixed("sessionNotice");
      for (const group of data.groups) {
        const panel = group.targets.find(panel => panel.target === target);
        if (panel) link(panel.id, () => {
          text(reason(group.reason) + " · ");
          count("entries", panel.items.length);
          identify();
          span("jump");
        });
      }
      p("extra", () => link(`s5-target[${target.i}]`, () => {
        text(copy("Données de la cible", "Target record"));
        identify();
      }));
    });
  }
  function sheet(page: Page) {
    const local = data.faults.filter(f => f.page === page);
    const processes = data.owningProcesses(page.id);
    const records = data.executions.filter(t => t.page === page);
    const cells = data.cells.filter(c => c.page === page);
    const changes = changesByOutcome(cells);
    const identify = () => hidden(() => { text(" · "); ref("page", page.i); });
    function cellLinks(rows: Cell[]) {
      node("ul", { class: "cellLinks" }, () => {
        for (const { criterion } of rows) {
          link(cellId(criterion, page), () => { ref("criterion", criterion.i); identify(); });
        }
      });
    }
    function pageResults() {
      heading(4, copy("Critères sur la page seule", "Criteria on the page alone"));
      for (const status of tallyOrder) {
        const rows = cells.filter(cell => cell.local.status === status);
        if (rows.length) fold("minor", () => {
          chip(status);
          text(" ");
          count("results", rows.length);
        }, () => cellLinks(rows));
      }
      if (changes.length) fold("minor", () => {
        text(processes.length
          ? copy("Écarts entre page et processus · ", "Differences between page and process · ")
          : copy("Écarts sans parcours · ", "Differences without a process · "));
        count("results", changes.flatMap(g => g.cells).length);
      }, () => {
        for (const change of changes) {
          const context = change.inProcess ? copy(" avec le parcours", " with the process")
            : copy(" enregistré sans parcours", " recorded without a process");
          p("fromTo", word(change.local) + copy(" sur la page → ", " on this page → ") + word(change.joint) + context);
          cellLinks(change.cells);
        }
      });
    }
    fold("pageSheet", () => {
      count("page", page.i + 1);
      text(". ");
      ref("page", page.i);
      span("measure", () => {
        if (local.length) span("failText", () => failureCount(local.length));
        text(" ");
        count("targets", records.length);
        text(" " + targets(records.length));
      });
    }, () => section("pagePanel", () => {
      heading(3, () => {
        fixed("page");
        text(" ");
        count("page", page.i + 1);
        text(" · ");
        ref("page", page.i);
      });
      if (processes.length) p("belongs", () => {
        fixed("processes");
        text(" · ");
        sequence(processes, " · ", process => ref("process", process.i));
      });
      if (local.length) p("localFaults", () => {
        text(copy("Sur cette page ", "On this page "));
        sequence(local, " · ", fault => link(fault.id, () => {
          fixed("test");
          text(" ");
          ref("test", fault.question.i);
          span("jump");
        }, "faultLink"));
      });
      for (const process of processes) effects(data, out, page, process, "pageEffect");
      section("pageContents", () => {
        records.forEach(targetRecord);
        pageResults();
      });
      p("footNav", () => {
        link(`s4-page[${page.i}]`, () => {
          text(copy("Réglages de la page", "Page settings"));
          identify();
        });
        link("pages", () => { span("up"); text(title("pages")); });
      });
    }, pageId(page)));
  }
  chapter("pages", () => data.pages.forEach(sheet), copy(
    "Choisissez une page pour retrouver ses états, les vérifications à faire et ses résultats par critère.",
    "Choose a page to find its states, review tasks and criterion results.",
  ));
}
