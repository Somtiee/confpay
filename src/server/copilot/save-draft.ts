import "server-only";
import { reviewRun } from "@/features/payroll/allocation";
import { createRun, prepareNextCycle, saveRun } from "@/features/payroll/actions";
import { newLine } from "@/features/payroll/lines";
import { getRun } from "@/features/payroll/queries";
import { type ActionResult, failed } from "@/lib/action-result";
import { cycleAhead, type RunDraft } from "./draft";
import type { Records } from "./records";
import { TOKEN } from "./tools/shared";

export const CHANGED =
  "Something changed since this preview was made, so nothing was saved. Ask for a new one.";

/**
 * Turns a confirmed proposal into a draft run, through the same payroll service as the pages, as the
 * person who confirmed it. That service checks everything again. Answers with the run.
 */
export async function saveDraft(
  {
    organisationId,
    proposalId,
    draft,
  }: { organisationId: string; proposalId: string; draft: RunDraft },
  records: Records,
): Promise<ActionResult<string>> {
  if (draft.type === "cycle") {
    const plan = (await records.schedules()).find(({ id }) => id === draft.planId);
    const cycle = plan && (await cycleAhead(records, plan));
    // What is saved has to be what was looked at.
    if (!cycle || cycle.fingerprint !== draft.fingerprint) return failed(CHANGED);
    return prepareNextCycle(draft.planId);
  }

  const { kind, name, payDate, lines, source } = draft;
  const staff = new Map((await records.staff()).map((person) => [person.id, person]));
  const current = lines.map((line) => {
    const person = staff.get(line.workerId);
    return person && { ...newLine(person), ...line };
  });
  if (current.some((line) => line === undefined)) return failed(CHANGED);
  const review = reviewRun(
    current.filter((line) => line !== undefined),
    { decimals: TOKEN.decimals },
  );
  if (review.issues.some(({ code }) => code === "cannot_be_paid")) return failed(CHANGED);

  // The proposal's own name is the key, so a second try goes on with the same run.
  const created = await createRun(organisationId, { key: proposalId, kind, name, payDate });
  if (!created.ok) return created;
  const run = await getRun(organisationId, created.data);
  if (!run) return failed(CHANGED);
  if (run.items.length > 0) return created;
  const saved = await saveRun(run.id, run.version, {
    name,
    payDate,
    lines,
    ...(source ? { source } : {}),
  });
  return saved.ok
    ? created
    : failed(`${saved.message} The run ${name} was started and is still empty.`);
}
