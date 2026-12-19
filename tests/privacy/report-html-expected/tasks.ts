/** Statement occurrences, their exact destinations, and the two return paths. */
import { unique, type Fixture, type Group, type RecordDetail, type Task } from "./fixtures.ts";
import type { Stream } from "./events.ts";

export function untestedScope(data: Fixture, out: Stream) {
  const { unreachedTasks: rows, unreachedTargets: n } = data;
  const { copy, text, count, plural } = out;
  if (rows.length === 0) {
    const { covered, notCovered } = data.run.statements;
    if (!notCovered.testsNotTested.length) return text(copy("Aucune entrée dans cette liste", "No entries on this list"));
    return text(notCovered.testsNotTested.every(t => covered.targetsExamined.includes(t.targetId))
      ? copy("Cibles examinées uniquement", "Examined targets only")
      : copy("Cibles atteintes, couverture à vérifier", "Targets reached, check the coverage list"));
  }
  text(copy("Dont ", "Including "));
  count("entries", rows.length);
  text(copy(" sur ", " on "));
  count("targets", n);
  text(" " + plural(n, copy("cible non atteinte", "unreached target"), copy("cibles non atteintes", "unreached targets")));
}

// The ordinal is across BOTH saved lists before display grouping or sorting.
function suffix(data: Fixture, out: Stream, task: Task) {
  const same = data.tasks.filter(t => t.target === task.target && t.question === task.question);
  if (same.length < 2) return;
  out.text(" · " + out.reason(task.reason) + out.copy(" · entrée ", " · entry "));
  out.count("order", same.indexOf(task) + 1);
}

export function recordReturns(data: Fixture, out: Stream, record: RecordDetail) {
  const { sequence, link, span, text, copy, ref } = out;
  sequence(data.tasks.filter(t => t.record === record), " ", task => {
    link(task.id, () => {
      span("up");
      text(copy("Reprendre ", "Resume "));
      ref("test", task.question.i);
      text(" · ");
      ref("target", task.target.i);
      suffix(data, out, task);
    }, "resume");
  });
}

export function cellReturns(data: Fixture, out: Stream, id: string) {
  const { section, text, copy, hidden, node, link, title, ref, reason } = out;
  const tasks = data.tasks.filter(t => !t.record && t.destination === id);
  if (!tasks.length) return;
  section("returnHome", () => {
    text(copy("Reprendre un test", "Resume a test") + " · ");
    text(copy(
      "Les tests ci-dessous renvoient à leur consigne. Le rapport ne contient pas de fiche individuelle pour ces tests.",
      "The links below return to the instructions. There is no separate record for these tests.",
    ));
    for (const target of unique(tasks.map(t => t.target))) {
      section("returnGroup", () => {
        ref("target", target.i);
        const here = tasks.filter(t => t.target === target);
        for (const list of unique(here.map(t => t.list))) {
          text(title(list));
          node("ul", { class: "cellLinks" }, () => {
            for (const task of here.filter(t => t.list === list)) {
              link(task.id, () => {
                ref("test", task.question.i);
                suffix(data, out, task);
                hidden(() => {
                  text(" · ");
                  ref("target", target.i);
                  text(" · " + reason(task.reason));
                });
              });
            }
          });
        }
      });
    }
  });
}

export function taskChapters(data: Fixture, out: Stream) {
  const {
    chapter, copy, title, reason, why, text, fixed, p, count, entries, targets, slot, plural, ref,
    fold, section, span, link, node, heading, hidden, french, back, sequence,
  } = out;

  function entryCount(n: number) {
    count("entries", n);
    text(" " + entries(n));
  }

  function assignment(task: Task) {
    const { id, target, question } = task;
    node("li", { class: "assignment", id }, () => {
      p("arrival", () => {
        ref("target", target.i);
        text(" · " + reason(task.reason));
      });
      link(task.destination, () => {
        slot(id + "-test", question.id);
        suffix(data, out, task);
        if (task.record) text(copy("Détail du test", "Test detail"));
        else {
          text(copy("Critère ", "Criterion "));
          ref("criterion", question.criterion.i);
        }
        span("jump");
        hidden(() => { text(" · "); ref("target", target.i); });
      }, "taskRef");
      node("section", { class: "question", lang: "fr" }, () => {
        // Retain original segment indices even beside adjacent backticks.
        // The DOM reader also enforces a bare code wrapper on odd parts.
        question.lines.forEach((parts, l) => parts.forEach((part, k) => {
          if (part) slot(`${id}-line[${l}]-part[${k}]`, part);
        }));
      });
    });
  }

  function panel(group: Group, current: Group["targets"][number]) {
    const { id, target, items } = current;
    const name = reason(group.reason);
    const others = group.targets.filter(t => t !== current);
    const ordered = [...items].sort((a, b) => a.question.i - b.question.i);
    const themes = unique(ordered.map(t => t.question.criterion.theme));
    const identify = () => hidden(() => {
      text(" · ");
      ref("target", target.i);
      text(" · " + name);
    });
    function switcher() {
      if (!others.length) return;
      fold("switcher", () => {
        text(copy("Autres cibles · ", "Other targets · "));
        count("targets", others.length);
        hidden(() => {
          text(" · " + name + " · ");
          ref("target", target.i);
        });
      }, () => p("byTarget", () => {
        sequence(others, " · ", other => link(other.id, () => {
          ref("target", other.target.i);
          hidden(" · " + name);
        }));
      }));
    }
    fold("taskTarget", () => {
      slot(items[0]!.id + "-target", target.targetId);
      span("measure", () => entryCount(items.length));
      hidden(" · " + name);
    }, () => section("taskPanel", () => {
      link(id + "-end", () => { fixed("skip"); identify(); }, "skip");
      section("targetHeader", () => {
        p("eyebrow", name);
        heading(4, () => ref("target", target.i));
        text(why(group.reason));
        p("taskStart", () => {
          entryCount(items.length);
          text(" · ");
          link(ordered[0]!.id, () => {
            text(copy("Première question", "First question"));
            identify();
          });
        });
        switcher();
      });
      p("hint", copy(
        "« Détail du test » ouvre sa fiche. « Critère » donne le contexte de la page lorsqu’il n’y a pas de fiche individuelle.",
        "“Test detail” opens an individual record. “Criterion” shows page context when there is no separate record.",
      ));
      if (themes.length > 1) node("ul", { class: "shortcuts" }, () => {
        for (const theme of themes) {
          link(id + "-theme-" + theme.number, () => { french("theme", theme.i); identify(); });
        }
      });
      for (const theme of themes) {
        section("questions", () => {
          p("smallHead", () => {
            text(theme.number + ". ");
            french("theme", theme.i);
            text(" ");
            ref("target", target.i);
          });
          ordered.filter(t => t.question.criterion.theme === theme).forEach(assignment);
        }, id + "-theme-" + theme.number);
      }
      p("footNav", () => {
        link(id, () => {
          span("up");
          ref("target", target.i);
          hidden(" · " + name);
        });
        text(" ");
        link(group.list, title(group.list));
        text(" ");
        back();
      }, id + "-end");
    }, id));
  }

  function byReason(group: Group) {
    const name = reason(group.reason);
    const n = unique(group.members.map(t => t.question)).length;
    fold("taskGroup", () => {
      text(name);
      span("measure", () => {
        entryCount(group.members.length);
        count("tests", n);
        text(" " + copy(plural(n, "test") + " " + plural(n, "distinct"), "distinct " + plural(n, "test")));
        count("targets", group.targets.length);
        text(" " + targets(group.targets.length));
      });
    }, () => section("taskContent", () => {
      heading(3, name);
      text(why(group.reason) + " ");
      slot(group.members[0]!.id + "-reason", group.reason);
      group.targets.forEach(target => panel(group, target));
    }, group.id));
  }

  for (const list of ["manual", "untested"] as const) {
    const groups = data.groups.filter(g => g.list === list);
    chapter(list, () => {
      if (!groups.length) fixed("none");
      groups.forEach(byReason);
    }, () => {
      entryCount(data.tasks.filter(t => t.list === list).length);
      text(" · ");
      if (list === "manual") text(copy(
        "Choisissez un motif, puis la page et son état. Chaque fiche reprend la question officielle en français.",
        "Choose a reason, then the page and its state. Each entry includes the official question in French.",
      ));
      else {
        untestedScope(data, out);
        text(copy(". Consultez le motif avant de relancer une vérification.", ". Check the reason before rerunning a check."));
      }
    });
  }
}
