/** One saved finding has one home. S7 holds a reference to each relocated failure. */
import { cellId, pageId, type Cell, type Fault, type Fixture, type Page, type RecordDetail } from "./fixtures.ts";
import type { Stream } from "./events.ts";
import { recordReturns } from "./tasks.ts";

function observation(out: Stream, record: RecordDetail, entry: RecordDetail["observations"][number]) {
  const { section, p, node, text, copy, slot, label, fold, hidden, ref, field } = out;
  const { observation: check, o } = entry;
  const path = `${record.path}-o[${o}]`;
  const outcomes = {
    fault: copy("Défaut relevé", "Fault found"),
    no_fault: copy("Aucun défaut relevé par cette vérification", "No fault found by this check"),
    cannot_tell: copy("Sans conclusion", "Inconclusive"),
    inapplicable: copy("Vérification non applicable", "Check inapplicable"),
    error: copy("Erreur de vérification", "Check error"),
  };
  section("observation", () => {
    p("checkHeading", () => {
      text(outcomes[check.outcome] + " ");
      slot(path + "-check", check.checkId);
    });
    if (!check.evidence.length) p("evidenceMeta", copy(
      "Aucune pièce jointe à cette observation.", "No evidence was recorded for this observation.",
    ));
    check.evidence.forEach((item, e) => {
      const id = `${path}-e[${e}]`;
      section("evidence", () => {
        if (item.note !== undefined) node("p", { class: "obNote", lang: "en" }, () => slot(id + "-note", item.note));
        if (item.snippet !== undefined) slot(id + "-snippet", item.snippet);
        if (item.locator !== undefined) p("locator", () => {
          text(label("locator") + " ");
          slot(id + "-locator", item.locator);
        });
        p("evidenceMeta", () => {
          slot(id + "-kind", item.kind);
          text(" · " + label("redactions") + " ");
          slot(id + "-redactions", item.redactions);
        });
      }, id);
    });
    fold("records", () => {
      text(copy("Données de la vérification", "Check data"));
      hidden(() => {
        text(" · ");
        ref("check", o);
        text(" · ");
        ref("target", record.target.i);
      });
    }, () => {
      field("outcome", path + "-outcome", check.outcome);
      field("fingerprint", path + "-fingerprint", check.fingerprint);
    });
  }, path);
}

function noObservation(out: Stream) {
  return out.copy("Aucune observation enregistrée pour ce test.", "No observation was recorded for this test.");
}

function technical(data: Fixture, out: Stream, record: RecordDetail) {
  const { fold, text, copy, hidden, ref, field, fixed, slot, values } = out;
  const { path, target, question, finding } = record;
  fold("records", () => {
    text(copy("Relevé technique", "Technical record"));
    hidden(() => {
      text(" · ");
      if (finding.status === "failed") ref("target", target.i);
      else ref("test", question.i);
      text(" · ");
      if (finding.status === "failed") ref("test", question.i);
      else ref("target", target.i);
    });
  }, () => {
    field("status", path + "-status", finding.status);
    fixed("reasons");
    slot(path + "-reason", finding.reason, "none");
    field("complete", path + "-complete", finding.complete);
    fixed("notRun");
    values(path + "-notrun", finding.notRun);
  });
  recordReturns(data, out, record);
}

function failedRecord(data: Fixture, out: Stream, record: RecordDetail) {
  const { section, p, text, copy, label, slot, fold, count, hidden, ref } = out;
  const { path, f, target, question, observations } = record;
  section("faultState", () => {
    p("stateKey", () => {
      text(label("target") + " ");
      slot(`s0-f[${f}]-target`, target.targetId);
      text(" · " + label("test") + " ");
      slot(path + "-test", question.id);
    });
    if (target.sessionLoaded) p("notice", label("sessionNotice"));
    if (!observations.length) p("evidenceMeta", noObservation(out));
    for (const entry of observations) {
      if (entry.observation.outcome === "fault") observation(out, record, entry);
    }
    const others = observations.filter(o => o.observation.outcome !== "fault");
    if (others.length) fold("records", () => {
      text(copy("Autres vérifications · ", "Other checks · "));
      count("checks", others.length);
      hidden(() => {
        text(" · ");
        ref("test", question.i);
        text(" · ");
        ref("target", target.i);
      });
    }, () => others.forEach(entry => observation(out, record, entry)));
    technical(data, out, record);
  }, path);
}

export function linkToCell(out: Stream, page: Page, criterion: Cell["criterion"]) {
  const { link, ref, hidden, text, copy } = out;
  link(cellId(criterion, page), () => {
    ref("page", page.i);
    hidden(() => {
      text(copy(" · critère ", " · criterion "));
      ref("criterion", criterion.i);
    });
  });
}

export function failures(data: Fixture, out: Stream) {
  const {
    chapter, node, heading, section, p, link, ref, text, copy, label, span, count, targets,
    french, sequence, hidden, title,
  } = out;
  function failure(fault: Fault) {
    const { page, question, records } = fault;
    const { criterion } = question;
    const impacted = data.impacted(fault);
    section("faultBlock", () => {
      section("faultTitle", () => {
        heading(3, () => {
          link(pageId(page), () => ref("page", page.i));
          text(" ");
          span("dot", "/");
          text(" " + label("test") + " ");
          ref("test", question.i);
        });
        count("targets", records.length);
        text(" " + targets(records.length));
      });
      section("faultCopy", () => {
        p("quoted", () => {
          ref("criterion", criterion.i);
          text(" · ");
          french("title", criterion.i);
        });
        records.forEach(record => failedRecord(data, out, record));
        if (impacted.length) section("impact", () => {
          text(copy("Effet sur le parcours", "Effect on the process"));
          text(copy("Cet échec affecte aussi le résultat du critère sur ", "The fault also affects the criterion result on "));
          sequence(impacted, ", ", other => linkToCell(out, other, criterion));
          text(copy(". Le défaut observé se situe sur ", ". The observed fault is on "));
          ref("page", page.i);
          text(".");
        });
        p("footNav", () => {
          link(cellId(criterion, page), () => {
            text(copy("Voir le critère ", "View criterion "));
            ref("criterion", criterion.i);
            hidden(() => { text(" · "); ref("page", page.i); });
            span("jump");
          });
          link("failures", () => { span("up"); text(title("failures")); });
        });
      });
    }, fault.id);
  }
  if (!data.faults.length) return node("section", { id: "failures" }, "");
  chapter("failures", () => {
    node("ul", { class: "shortcuts" }, () => {
      for (const fault of data.faults) {
        link(fault.id, () => {
          ref("page", fault.page.i);
          text(" · ");
          ref("test", fault.question.i);
        });
      }
    });
    data.faults.forEach(failure);
  }, copy(
    "Un même test en échec sur plusieurs états d’une page est présenté une seule fois. Le détail conserve chaque état.",
    "The same failed test across states of one page is grouped here. The detail preserves every state.",
  ));
}

function testRow(data: Fixture, out: Stream, record: RecordDetail) {
  const { node, link, text, copy, ref, span, p, label, slot, chip, why, section } = out;
  const { finding, target, question, path, observations } = record;
  if (finding.status === "failed") {
    const home = data.faults.find(f => f.records.includes(record))!;
    return node("li", { class: "testRow" }, () => link(home.id, () => {
      text(copy("Voir le défaut du test ", "See the fault for test "));
      ref("test", question.i);
      text(" · ");
      ref("target", target.i);
      span("jump");
    }, "faultLink"));
  }
  node("li", { class: "testRow", id: path }, () => {
    p(observations.length ? "arrival" : "arrival empty", () => {
      ref("target", target.i);
      text(copy(" · Critère ", " · Criterion "));
      ref("criterion", question.criterion.i);
      if (!observations.length) text(" · " + noObservation(out));
    });
    p("testHeading", () => {
      text(label("test") + " ");
      slot(path + "-test", finding.test);
      text(" ");
      chip(finding.status);
      text(" ");
      if (finding.reason) text(why(finding.reason));
    });
    observations.forEach(entry => observation(out, record, entry));
    section("recordFoot", () => technical(data, out, record));
  });
}

export function details(data: Fixture, out: Stream, cell: Cell) {
  const {
    fold, text, copy, count, plural, hidden, ref, section, p, slot, chip, label, field, fixed, values, node,
  } = out;
  if (!cell.eligible) return;
  const n = cell.targets.flatMap(t => t.findings).length;
  fold("testGroup", () => {
    text(copy("Tests et observations ", "Tests and observations "));
    count("tests", n);
    text(" " + plural(n, copy("fiche de test", "test record"), copy("fiches de test", "test records")));
    hidden(() => {
      text(" · ");
      ref("criterion", cell.criterion.i);
      text(" · ");
      ref("page", cell.page.i);
    });
  }, () => {
    for (const { path, record, target, findings } of cell.targets) {
      section("targetOut", () => {
        p("tgtHead", () => {
          slot(path + "-target", record.targetId);
          text(" ");
          chip(record.status);
        });
        if (target.sessionLoaded) p("notice", label("sessionNotice"));
        fold("records", () => {
          text(copy("Données de la cible", "Target data"));
          hidden(() => { text(" · "); ref("target", target.i); });
        }, () => {
          field("status", path + "-status", record.status);
          fixed("reasons");
          values(path + "-reason", record.reasons);
          field("complete", path + "-complete", record.complete);
          fixed("notRun");
          values(path + "-notrun", record.notRun);
        });
        node("ul", { class: "testList" }, () => findings.forEach(record => testRow(data, out, record)));
      }, path);
    }
  }, cell.block);
}
