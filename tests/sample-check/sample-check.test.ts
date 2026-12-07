/**
 * The sample check (spec 7.5, Q70, Q80 item 4) on synthetic samples.
 * Each checked rule passes and fails; the cannot-check list and the
 * screenshot notice are asserted; messages never carry sample values.
 */
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  CANNOT_CHECK,
  SCREENSHOT_NOTICE,
  checkSampleFile,
  formatSampleCheck,
} from "../../src/sample-check/index.ts";
import { FIXED_PAGE_KINDS, SAMPLE_UNVERIFIABLE, SampleFileSchema } from "../../src/schema/index.ts";

type Raw = Record<string, unknown>;
type RawPage = { id: string; url: string; kinds: string[] } & Raw;

const FIXED_ONLY: RawPage[] = FIXED_PAGE_KINDS.map((k) => ({ id: `p-${k}`, url: "http://127.0.0.1:9/" + k, kinds: [k] }));
/** Every fixed kind plus one random page: 7 other pages need 1 random page, so no warning. */
const ALL_FIXED: RawPage[] = [...FIXED_ONLY, { id: "r-base", url: "http://127.0.0.1:9/r-base", kinds: ["random"] }];

function build(pages: RawPage[], extra: Raw = {}): { raw: unknown; run: ReturnType<typeof checkSampleFile> } {
  const raw = { project: { name: "Fixture", ruleset: "rgaa-4.1.2" }, pages, ...extra };
  const sample = SampleFileSchema.parse(raw);
  return { raw, run: checkSampleFile(sample, raw) };
}
const codes = (r: { run: ReturnType<typeof checkSampleFile> }) => r.run.warnings.map((w) => w.code);

describe("rule 1: fixed kinds", () => {
  it("passes when every fixed kind is present", () => {
    expect(codes(build(ALL_FIXED))).toEqual([]);
  });
  it("passes when a missing kind is listed in absentKinds", () => {
    expect(codes(build(ALL_FIXED.slice(1), { absentKinds: ["home"] }))).toEqual([]);
  });
  it("warns for a fixed kind neither present nor absent", () => {
    const r = build(ALL_FIXED.slice(1));
    expect(r.run.warnings).toEqual([{ code: "fixed_kind_missing", kind: "home" }]);
  });
});

describe("rule 2: services", () => {
  const svc = { services: [{ id: "pay", name: "Pay" }] };
  it("passes when a page names the service", () => {
    expect(codes(build([...ALL_FIXED, { id: "s", url: "http://127.0.0.1:9/s", kinds: ["service"], service: "pay" }], svc))).toEqual([]);
  });
  it("warns for a service with no page", () => {
    expect(build(ALL_FIXED, svc).run.warnings).toEqual([{ code: "service_without_page", service: "pay" }]);
  });
});

describe("rule 3: process steps in pages", () => {
  const step = { id: "st1", url: "http://127.0.0.1:9/st1", kinds: ["process_step"] };
  it("passes when every step is a page", () => {
    const proc = { processes: [{ id: "buy", name: "Buy", steps: ["st1"] }] };
    expect(codes(build([...ALL_FIXED, step], proc))).toEqual([]);
  });
  it("warns for a step that is not a page", () => {
    const proc = { processes: [{ id: "buy", name: "Buy", steps: ["st1", "gone"] }] };
    expect(build([...ALL_FIXED, step], proc).run.warnings).toEqual([
      { code: "process_step_not_in_pages", process: "buy", step: "gone" },
    ]);
  });
});

describe("rule 4: process_step pages in a process", () => {
  const step = { id: "st1", url: "http://127.0.0.1:9/st1", kinds: ["process_step"] };
  it("passes when a process lists the page", () => {
    expect(codes(build([...ALL_FIXED, step], { processes: [{ id: "buy", name: "Buy", steps: ["st1"] }] }))).toEqual([]);
  });
  it("warns for a process_step page in no process", () => {
    expect(build([...ALL_FIXED, step]).run.warnings).toEqual([{ code: "process_step_without_process", page: "st1" }]);
  });
});

describe("rule 5: random pages are at least 10% of the others", () => {
  it("passes at exactly the rounded-up threshold (7 other pages, 1 random)", () => {
    expect(codes(build(ALL_FIXED))).toEqual([]);
  });
  it("warns below it, with counts", () => {
    expect(build(FIXED_ONLY).run.warnings).toEqual([{ code: "too_few_random_pages", randomPages: 0, otherPages: 7, required: 1 }]);
  });
  it("rounds up: 11 other pages need 2", () => {
    const extra: RawPage[] = [1, 2, 3, 4].map((i) => ({ id: `d${i}`, url: `http://127.0.0.1:9/d${i}`, kinds: ["distinct_template"] }));
    expect(build([...ALL_FIXED, ...extra]).run.warnings).toEqual([{ code: "too_few_random_pages", randomPages: 1, otherPages: 11, required: 2 }]);
  });
  it("does not count a page with another kind besides random", () => {
    const mixed: RawPage = { id: "m", url: "http://127.0.0.1:9/m", kinds: ["random", "search"] };
    expect(codes(build([...FIXED_ONLY, mixed]))).toEqual(["too_few_random_pages"]);
  });
});

describe("what cannot be checked", () => {
  it("lists all four 7.5 items, each with a reason, in every output", () => {
    expect(CANNOT_CHECK.map((c) => c.statement)).toEqual([...SAMPLE_UNVERIFIABLE]);
    for (const c of CANNOT_CHECK) expect(c.reason.length).toBeGreaterThan(10);
    for (const r of [build(ALL_FIXED), build(ALL_FIXED.slice(1))]) {
      const text = formatSampleCheck(r.run).join("\n");
      expect(text).toContain("What the sample check cannot verify:");
      for (const s of SAMPLE_UNVERIFIABLE) expect(text).toContain(s);
    }
  });
});

describe("Q70 screenshot notice and the explicit setting (Q80 item 4)", () => {
  const withCapture = (capture: unknown): RawPage[] => [{ ...ALL_FIXED[0] as RawPage, capture }, ...ALL_FIXED.slice(1)];
  const text = (pages: RawPage[]) => formatSampleCheck(build(pages).run).join("\n");

  it("no capture block: no notice", () => {
    const r = build(ALL_FIXED);
    expect(r.run.captureSettings).toEqual([]);
    expect(formatSampleCheck(r.run).join("\n")).not.toContain("No screenshots in v1");
  });
  it("an empty capture block is not a setting: no notice", () => {
    expect(build(withCapture({})).run.captureSettings).toEqual([]);
    expect(text(withCapture({}))).not.toContain("No screenshots in v1");
  });
  it.each([
    ["screenshots true", { screenshots: true }, { screenshots: true, mask: false }],
    ["screenshots false, written explicitly", { screenshots: false }, { screenshots: true, mask: false }],
    ["mask written, even empty", { mask: [] }, { screenshots: false, mask: true }],
    ["both", { screenshots: false, mask: ["#x"] }, { screenshots: true, mask: true }],
  ])("%s: notice printed, explicit vs unset spelled out", (_l, capture, expected) => {
    const r = build(withCapture(capture));
    expect(r.run.captureSettings).toEqual([{ page: "p-home", ...expected }]);
    const out = text(withCapture(capture));
    for (const line of SCREENSHOT_NOTICE) expect(out).toContain(line);
    expect(out).toContain('page "p-home" sets');
  });
  it("the notice says explicit true or false has no effect and unset gives the same result", () => {
    const joined = SCREENSHOT_NOTICE.join(" ");
    expect(joined).toContain("No screenshots in v1");
    expect(joined).toContain("true or false");
    expect(joined).toContain("Leaving them unset gives the same result");
  });
  it("does not echo a mask locator or a page url", () => {
    const out = text(withCapture({ mask: ["#secret-locator-qx88"] }));
    expect(out).not.toContain("secret-locator-qx88");
    expect(out).not.toContain("127.0.0.1");
  });
});

describe("messages do not echo sample values", () => {
  it("project name, urls, documents and step values stay out of the output", () => {
    const pages: RawPage[] = ALL_FIXED.map((p, i) =>
      i === 0 ? { ...p, url: "http://127.0.0.1:9/?token=qx88secret", states: [{ id: "s1", steps: [{ fill: { locator: "#a", value: "qx88-fill-value" } }], expect: { visible: "#qx88-visible" } }] } : p,
    );
    const raw = {
      project: { name: "qx88-project-name", ruleset: "rgaa-4.1.2" },
      pages,
      documents: [{ url: "http://127.0.0.1:9/doc-qx88.pdf" }],
      services: [{ id: "pay", name: "qx88-service-name" }],
    };
    const out = formatSampleCheck(checkSampleFile(SampleFileSchema.parse(raw), raw)).join("\n");
    for (const v of ["qx88secret", "qx88-fill-value", "qx88-visible", "qx88-project-name", "doc-qx88", "qx88-service-name"]) {
      expect(out).not.toContain(v);
    }
  });
});

describe("the check-sample command prints the check", () => {
  const ROOT = join(import.meta.dirname, "..", "..");
  const MAIN = join(ROOT, "src", "cli", "main.ts");
  function run(pages: unknown[]): { status: number | null; stdout: string } {
    const dir = mkdtempSync(join(tmpdir(), "rgaa-q88-"));
    const p = join(dir, "sample.json");
    try {
      writeFileSync(p, JSON.stringify({ project: { name: "Fixture", ruleset: "rgaa-4.1.2" }, pages }));
      const r = spawnSync(process.execPath, [MAIN, "check-sample", p], { encoding: "utf8", cwd: ROOT });
      return { status: r.status, stdout: r.stdout };
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }
  it("prints the cannot-check list and no notice without capture settings", () => {
    const r = run([{ id: "home", url: "http://127.0.0.1:9/", kinds: ["home"] }]);
    expect(r.status).toBe(0);
    expect(r.stdout).toContain("fixed_kind_missing");
    expect(r.stdout).toContain("What the sample check cannot verify:");
    expect(r.stdout).not.toContain("No screenshots in v1");
  });
  it("prints the notice when capture.screenshots is written", () => {
    const r = run([{ id: "home", url: "http://127.0.0.1:9/", kinds: ["home"], capture: { screenshots: false } }]);
    expect(r.status).toBe(0);
    expect(r.stdout).toContain("No screenshots in v1");
    expect(r.stdout).toContain('page "home" sets capture.screenshots');
  });
});
