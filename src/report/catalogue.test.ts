import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { OFFICIAL_DIR, loadOfficialData } from "../rulesets/rgaa-4.1.2/official-data.ts";
import {
  CATALOGUE_RULESET_ID,
  CATALOGUE_SOURCE_COMMIT,
  CATALOGUE_VERSION,
  CRITERES_SHA256,
  readCatalogue,
} from "./catalogue.ts";
import { REFUSAL_EXIT_CODE, REFUSAL_MESSAGES } from "./refusal.ts";

const sourceMd = readFileSync(join(OFFICIAL_DIR, "SOURCE.md"), "utf8");
const vendored = readFileSync(join(OFFICIAL_DIR, "criteres.json"));

describe("catalogue reader", () => {
  it("holds the constants recorded in SOURCE.md and the design", () => {
    expect(sourceMd).toContain(`\`criteres.json\` | 243156 | \`${CRITERES_SHA256}\``);
    expect(sourceMd).toContain(`**Commit:** \`${CATALOGUE_SOURCE_COMMIT}\``);
    expect(CATALOGUE_RULESET_ID).toBe("rgaa-4.1.2");
    expect(CATALOGUE_VERSION).toBe("4.1.2");
  });

  it("yields the same ids, order, titles and test ids as loadOfficialData() for every criterion", () => {
    const official = loadOfficialData();
    const expected = official.themes.flatMap((t) =>
      t.criteria.map((id) => {
        const c = official.criteria.get(id)!;
        return { id: c.id, title: c.title, tests: [...c.tests] };
      }),
    );
    const r = readCatalogue();
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.catalogue.criteria.map((c) => ({ id: c.id, title: c.title, tests: [...c.tests] }))).toEqual(expected);
    expect(r.catalogue.criteria).toHaveLength(106);
    expect(r.catalogue.criteria.flatMap((c) => c.tests)).toHaveLength(258);
    expect(r.catalogue.rulesetId).toBe("rgaa-4.1.2");
    expect(r.catalogue.version).toBe("4.1.2");
    expect(r.catalogue.sourceCommit).toBe("ca4019f95073b6cbd2482a16e9f12b52d8de678d");
  });

  it("preserves all thirteen French theme names and the 258 questions in source order", () => {
    const data = loadOfficialData();
    const result = readCatalogue({ bytes: vendored });
    if (!result.ok) throw new Error("Catalogue refused");
    expect(result.catalogue.themes).toEqual(data.themes.map(theme => theme.name));
    expect(result.catalogue.themes).toHaveLength(13);
    expect([...result.catalogue.questions]).toEqual([...data.tests].map(([id, test]) => [id, test.lines]));
    expect(result.catalogue.questions.size).toBe(258);
  });

  it("accepts the vendored bytes passed directly", () => {
    expect(readCatalogue({ bytes: new Uint8Array(vendored) }).ok).toBe(true);
  });

  it("refuses a single changed byte with a fixed message", () => {
    const changed = new Uint8Array(vendored);
    // Inside the first title text: change one ASCII letter.
    const at = vendored.indexOf(Buffer.from('"title"')) + 10;
    changed[at] = changed[at] === 0x61 ? 0x62 : 0x61;
    expect(changed).not.toEqual(new Uint8Array(vendored));
    const r = readCatalogue({ bytes: changed });
    expect(r).toEqual({
      ok: false,
      code: "catalogue_changed",
      message: REFUSAL_MESSAGES.catalogue_changed,
      exitCode: REFUSAL_EXIT_CODE,
    });
    expect(REFUSAL_EXIT_CODE).toBe(2);
  });

  it("refuses an unreadable catalogue path with a fixed message", () => {
    const r = readCatalogue({ path: join(OFFICIAL_DIR, "no-such-criteres.json") });
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.code).toBe("catalogue_unreadable");
      expect(r.message).not.toContain("no-such");
    }
  });
});
