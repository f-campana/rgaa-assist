/**
 * Q80 / build review finding 1: a frame whose element is assigned to a slot
 * inside a shadow root, under an editable ancestor in that shadow tree. The
 * frame's content is withheld unless every host frame element's flat-tree
 * context, up the chain, is established through closed roots by the engine's
 * CDP path. Each case is a full saved `runAudit` with `allProviders()`, read
 * back from `run.json`; the controls are the same structures without
 * `contenteditable`, which Q81 rule 1 (design 3.8) now withholds too: a
 * frame under a shadow host is withheld whatever the slot's context.
 */
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { allProviders } from "../../src/checks/index.ts";
import { runAudit } from "../../src/engine/index.ts";
import { serveFixture } from "../../src/engine/testing/index.ts";
import { RunFileSchema } from "../../src/schema/index.ts";
import type { Evidence, RunFile } from "../../src/schema/index.ts";

const MARKER = "qxslotmarker7731";
const MASK = "[redacted]";
const CROSS = "__CROSS_ORIGIN__";
const LINK = `<a href="/"><span aria-hidden="true">${MARKER}</span></a>`;
const frameDoc = `<!doctype html><html lang="fr"><title>Frame</title><body>${LINK}</body></html>`;
const page = (body: string): string => `<!doctype html><html lang="fr"><title>Fixture</title><body>${body}</body></html>`;
const iframe = (src: string): string => `<iframe title="f" src="${src}"></iframe>`;
/** A host whose shadow root (closed or open) holds `inner`; `light` is in light DOM, assigned to the slot. */
const slotted = (light: string, mode: "closed" | "open", inner: string): string =>
  `<div id="host">${light}</div><script>document.getElementById("host").attachShadow({ mode: "${mode}" }).innerHTML = ${JSON.stringify(inner)};</script>`;
const EDITABLE = "<div contenteditable><slot></slot></div>";
const PLAIN = "<div><slot></slot></div>";

interface Case {
  readonly label: string;
  readonly files: Record<string, string>;
  /** Documents in the run (main included). */
  readonly documents: number;
  /** Frame documents whose content must be withheld. */
  readonly protectedFrames: number;
  /** True when the marker's frame document is reported by axe `bypass` (top-level frame of the chain). */
  readonly bypass: boolean;
}

function cases(inner: string): Case[] {
  return [
    { label: "same-origin frame", files: { "index.html": page(slotted(iframe("/f.html"), "closed", inner)), "f.html": frameDoc }, documents: 2, protectedFrames: 1, bypass: true },
    { label: "cross-origin frame", files: { "index.html": page(slotted(iframe(`${CROSS}/f.html`), "closed", inner)), "f.html": frameDoc }, documents: 2, protectedFrames: 1, bypass: true },
    { label: "open-root variant", files: { "index.html": page(slotted(iframe("/f.html"), "open", inner)), "f.html": frameDoc }, documents: 2, protectedFrames: 1, bypass: true },
    {
      label: "nested: the outer frame slotted, a cross-origin frame inside it",
      files: { "index.html": page(slotted(iframe("/o.html"), "closed", inner)), "o.html": page(iframe(`${CROSS}/f.html`)), "f.html": frameDoc },
      documents: 3,
      protectedFrames: 2,
      bypass: true,
    },
    {
      label: "nested: a cross-origin outer frame, the inner frame slotted inside it",
      files: { "index.html": page(iframe(`${CROSS}/o.html`)), "o.html": page(slotted(iframe("/f.html"), "closed", inner)), "f.html": frameDoc },
      documents: 3,
      protectedFrames: 1,
      bypass: false,
    },
  ];
}

async function savedRun(files: Record<string, string>): Promise<{ exitCode: number; saved: string; run: RunFile }> {
  const server = await serveFixture(files);
  const dir = mkdtempSync(join(tmpdir(), "rgaa-q80-"));
  try {
    const samplePath = join(dir, "sample.json");
    writeFileSync(
      samplePath,
      JSON.stringify({
        project: { name: "Synthetic fixture", ruleset: "rgaa-4.1.2", regime: "to_confirm", reportLanguage: "en" },
        pages: [{ id: "home", url: server.url("index.html"), kinds: ["home"] }],
      }),
    );
    const r = await runAudit({ samplePath, outDir: join(dir, "out"), providers: allProviders() });
    const saved = readFileSync(r.runFilePath ?? "", "utf8");
    return { exitCode: r.exitCode, saved, run: JSON.parse(saved) as RunFile };
  } finally {
    await server.close();
    rmSync(dir, { recursive: true, force: true });
  }
}

const evidenceOf = (run: RunFile, checkId: string): Evidence[] => run.observations.find((o) => o.id === `home/initial:${checkId}`)?.evidence ?? [];
const withheldItems = (ev: Evidence[]): Evidence[] => ev.filter((e) => e.kind === "dom_node" && e.locator === MASK);
const docNotes = (ev: Evidence[]): Evidence[] => ev.filter((e) => e.kind === "text" && (e.note ?? "").startsWith("Document examined: "));

async function expectFrameWithheld(c: Case): Promise<void> {
  const { exitCode, saved, run } = await savedRun(c.files);
  expect(exitCode).toBe(0);
  const parsed = RunFileSchema.safeParse(run);
  expect(parsed.success ? [] : parsed.error.issues).toEqual([]);
  expect(saved).not.toContain(MARKER);

  // Snippet, locator and fingerprint parts: the faulty link is withheld whole.
  const linkName = withheldItems(evidenceOf(run, "axe/link-name"));
  expect(linkName.map((e) => [e.snippet, e.redactions, e.note])).toEqual([
    [MASK, 3, "Element in protected context: fields withheld. Redactions include 1 withheld fingerprint part(s)."],
  ]);
  const custom = withheldItems(evidenceOf(run, "custom/6-2-link-content-name"));
  expect(custom.map((e) => [e.snippet, e.redactions, e.note])).toEqual([
    [MASK, 5, "Element in protected context: fields withheld. Redactions include 3 withheld fingerprint part(s)."],
  ]);
  // One withheld html item per protected frame document.
  const orientation = withheldItems(evidenceOf(run, "axe/css-orientation-lock"));
  expect(orientation.map((e) => [e.snippet, e.redactions])).toEqual(Array.from({ length: c.protectedFrames }, () => [MASK, 2]));
  // Q83 (design 3.8, frame start tag): the html composite of the document holding the
  // rule-1 frame element is withheld whole, counted 1; its locator and note are kept.
  const startTag = evidenceOf(run, "axe/css-orientation-lock").filter((e) => e.kind === "dom_node" && e.snippet === MASK && e.locator !== MASK);
  expect(startTag.map((e) => [e.snippet, e.redactions])).toEqual([[MASK, 1]]);
  expect(startTag[0]?.locator).toMatch(/(^| >>> )html:nth-of-type\(1\)$/);
  const bypass = withheldItems(evidenceOf(run, "axe/bypass"));
  expect(bypass.map((e) => [e.snippet, e.redactions])).toEqual(c.bypass ? [[MASK, 2]] : []);

  // Note slots (frameUrl): one withheld address per protected frame, in both custom checks.
  for (const id of ["custom/6-2-link-content-name", "custom/11-1-field-label-mechanism"]) {
    const notes = docNotes(evidenceOf(run, id));
    expect(notes).toHaveLength(c.documents);
    expect(notes.filter((e) => e.note === `Document examined: ${MASK}.`).map((e) => e.redactions)).toEqual(Array.from({ length: c.protectedFrames }, () => 1));
  }

  // locatorList members: one html per document; the protected frames' are withheld.
  const langList = evidenceOf(run, "axe/html-lang-valid").find((e) => e.kind === "scope_examined");
  const members = JSON.parse(langList?.locator ?? "[]") as string[];
  expect(members).toHaveLength(c.documents);
  expect(members.filter((m) => m === MASK)).toHaveLength(c.protectedFrames);
  expect(langList?.redactions).toBe(c.protectedFrames);
}

describe("a frame slotted under an editable ancestor in a shadow root is withheld (Q80, finding 1)", () => {
  for (const c of cases(EDITABLE)) {
    it(`${c.label}: every field from the frame is exactly [redacted], counted`, async () => {
      await expectFrameWithheld(c);
    }, 120_000);
  }
});

/*
 * Q81 rule 1 (design 3.8): these Q80 controls were "kept". A frame whose host
 * element, at any depth of the chain, is a child of a shadow host (slotted or
 * not, editable or not) now has its whole content withheld, so the same
 * structures without contenteditable give the same withheld result.
 */
describe("Q81 rule 1: the same structures without contenteditable are withheld too", () => {
  for (const c of cases(PLAIN)) {
    it(`${c.label}: every field from the frame is exactly [redacted], counted`, async () => {
      await expectFrameWithheld(c);
    }, 120_000);
  }
});
