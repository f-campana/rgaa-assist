/**
 * A schema-valid run file for the reporter's input tests, built from the
 * schema fixtures (the minimal run of `src/schema/run.test.ts`) with the
 * catalogue's ruleset id, version and full recorded source commit
 * (`official/SOURCE.md`). It is not meant to pass C1 to C8.
 */
import { SAMPLE_UNVERIFIABLE, WHAT_THIS_IS_NOT } from "../../src/schema/statements.ts";
import { finding, observation, specSample, targetInitial } from "./schema-fixtures.ts";

/** From `official/SOURCE.md`, typed here rather than imported from the code under test. */
export const SOURCE_MD_COMMIT = "ca4019f95073b6cbd2482a16e9f12b52d8de678d";

export function reportRun(): Record<string, any> {
  const hash = "0".repeat(64);
  return {
    schemaVersion: 1,
    statements: {
      covered: {
        ruleset: { id: "rgaa-4.1.2", version: "4.1.2" },
        pagesExamined: ["home"],
        targetsExamined: ["home/initial"],
        testsDecided: 0,
      },
      notCovered: {
        testsForReview: [{ test: "1.1.6", targetId: "home/initial", reason: "not_enabled" }],
        testsNotTested: [],
        targetsNotExamined: [],
        sampleUnverifiable: [...SAMPLE_UNVERIFIABLE],
      },
      whatThisIsNot: WHAT_THIS_IS_NOT,
    },
    manifest: {
      toolVersion: "0.0.0",
      rulesets: [
        {
          id: "rgaa-4.1.2",
          version: "4.1.2",
          sourceCommit: SOURCE_MD_COMMIT,
          coverageMapHash: hash,
          evaluationSummaryHash: null,
          approvalLogHash: hash,
        },
      ],
      versions: { axeCore: "4.14.0", playwright: "x", browser: "chromium x" },
      os: "darwin",
      locale: "en-GB",
      timeouts: { expect: 5000 },
      checkOptions: { "axe/object-alt": {} },
      sampleFileHash: hash,
      startedAt: "2026-11-16T10:00:00Z",
      endedAt: "2026-11-16T10:01:00Z",
      model: null,
    },
    sample: specSample(),
    sampleWarnings: [],
    targets: [targetInitial()],
    observations: [observation()],
    effectiveLevels: [
      {
        ruleset: "rgaa-4.1.2",
        levels: [{ test: "1.1.6", enabled: "none", authorised: "none", effective: "none", blockedBy: "not_enabled" }],
      },
    ],
    findings: [finding()],
    reduced: [
      {
        ruleset: "rgaa-4.1.2",
        criterionOnTarget: [],
        criterionOnPage: [],
        criterionOnPageInProcess: [],
        criterionOnSample: [],
      },
    ],
    evidenceFiles: [],
    modelDisclosures: [],
  };
}

export function toBytes(run: unknown): Uint8Array {
  return new TextEncoder().encode(JSON.stringify(run));
}
