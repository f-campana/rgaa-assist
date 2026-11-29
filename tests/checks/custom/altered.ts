/**
 * For tests that alter what the engine hands a check: turn its result into
 * an observation as `runProvider` would, through the engine guard for a
 * sourced result (`toSourcedObservation`), with the altered context as the
 * target, and the legacy path otherwise.
 */
import { createSanitiser, effectiveOptions, toObservation } from "../../../src/engine/index.ts";
import { isSourced, toSourcedObservation } from "../../../src/engine/run-checks.ts";
import type { CheckContext, CheckDefinition, CheckRunResult } from "../../../src/checks/types.ts";
import type { Observation } from "../../../src/schema/index.ts";

export async function observeResult(ctx: CheckContext, def: CheckDefinition, r: CheckRunResult): Promise<Observation> {
  const sanitiser = createSanitiser([]);
  if (isSourced(r)) return toSourcedObservation(ctx, def, effectiveOptions(def), r, sanitiser, {});
  return toObservation(ctx.targetId, def, effectiveOptions(def), r, sanitiser);
}
