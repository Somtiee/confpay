"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { payrollToken } from "@/blockchain/network";
import { managesOrganisation, preparesPayroll, runsWorkforce } from "@/features/access/roles";
import { getOrganisationSettings } from "@/features/workforce/queries";
import { type ActionResult, done, failed } from "@/lib/action-result";
import { authoriseEmployer, requireSession } from "@/server/auth/session";
import { getAgreedPay } from "@/server/payroll/agreed-pay";
import * as execution from "@/server/payroll/execution";
import { sealAllocation, sealingConfigured } from "@/server/sealed";
import { requireSupabase } from "@/server/supabase/client";
import { cyclesPerYear, payPerCycle, readAllocation, reviewRun } from "./allocation";
import { getPayCalendar, getRun, todayIn } from "./queries";
import { toLines } from "./lines";
import type { Rule } from "./recurrence";
import {
  type CalendarInput,
  calendarSchema,
  MAX_PEOPLE,
  type NewRunInput,
  newRunSchema,
  type PlanInput,
  planSchema,
  ruleSchema,
  type RunInput,
  runSchema,
} from "./schema";

const NOT_ALLOWED = "Your role does not allow this.";
const DECIMALS = payrollToken.decimals;
const NO_KEY = "Amounts cannot be kept yet: this site has no encryption key. Nothing was saved.";
const REFUSALS: Record<string, string> = {
  not_allowed: NOT_ALLOWED,
  unknown_time_zone: "Choose a time zone from the list.",
  too_many_holidays: "Keep at most 200 days.",
  plan_owner_unknown: "Choose someone from your payroll team to look after this plan.",
  too_many_people: `Keep it to ${MAX_PEOPLE} people.`,
  plan_archived: "This plan is archived and does not change any more. Make a new one.",
  plan_name_taken: "Another plan already has that name.",
  plan_invalid: "These dates do not make a schedule yet.",
  plan_not_active: "This plan is paused or archived, so there is nothing to prepare.",
  person_unknown: "Someone in this list has left. Reload the page and look again.",
  run_invalid: "Check the name, the date and the people of this run.",
  run_not_finished: "Only a run that has been paid can be corrected.",
  pay_date_passed: "That pay date has passed. Choose today or later.",
  run_locked: "This run has been sent for approval, so it cannot be changed. Take it back first.",
  run_changed: "Someone changed this run in the meantime. Reload the page and look again.",
  run_moving: "Payments have been sent for this run, so it can no longer be cancelled.",
  run_state: "This run has moved on. Reload the page to see where it is.",
  run_empty: "Nobody would be left in this run. Cancel it instead.",
  reason_missing: "Give a reason. It stays on record.",
  payment_sent: "A payment of this run has been sent, so it can no longer be taken back.",
};

type Refusal = { code?: string; message: string } | null;
function outcome(action: string, error: Refusal): ActionResult {
  if (error) {
    const refusal = REFUSALS[error.message];
    if (!refusal) console.error(`[payroll] ${action} failed`, { code: error.code });
    return failed(refusal ?? "That did not work. Try again in a moment.");
  }
  revalidatePath("/app/employer", "layout");
  return done;
}
/** For functions that answer with something to pass on. */
function answer<T>(action: string, error: Refusal, data: T | null): ActionResult<T> {
  const result = outcome(action, error);
  return result.ok ? { ok: true, data: data! } : result;
}

const isId = (value: unknown): value is string => z.uuid().safeParse(value).success;
const firstProblem = (error: z.ZodError) => failed(`${error.issues[0]!.message}.`);

/** A first look at the role. The database decides, and also asks whether they may read pay. */
const mayPrepare = async (organisationId: string) =>
  isId(organisationId) && (await authoriseEmployer(organisationId, runsWorkforce)) !== null;

// Plans --------------------------------------------------------------------------------------

export async function savePlan(
  organisationId: string,
  planId: string | null,
  input: PlanInput,
): Promise<ActionResult<string>> {
  if (!(await mayPrepare(organisationId)) || (planId !== null && !isId(planId))) {
    return failed(NOT_ALLOWED);
  }
  const parsed = planSchema.safeParse(input);
  if (!parsed.success) return firstProblem(parsed.error);
  if (!sealingConfigured) return failed(NO_KEY);
  const { name, ownerId, rule, approvals, separateApprover, members } = parsed.data;
  const { data, error } = await (
    await requireSupabase()
  ).rpc("save_payroll_plan", {
    target_organisation: organisationId,
    target_plan: planId,
    plan_name: name,
    plan_owner: ownerId,
    rule: toColumns(rule),
    approvals,
    someone_else_approves: separateApprover,
    members: members.map(({ workerId, base }) => {
      const read = readAllocation({ base, bonus: "", adjustment: "", note: "" }, DECIMALS);
      return {
        worker: workerId,
        sealed: read.ok ? sealAllocation(workerId, read.allocation) : null,
      };
    }),
  });
  return answer("saving a plan", error, data);
}

/** Only the parts that belong to this kind of rule. The rest would look like they mattered. */
function toColumns(rule: Rule) {
  const { frequency } = rule;
  const custom = frequency === "custom";
  const twice = frequency === "twice_monthly";
  const monthly = frequency === "monthly";
  return {
    frequency,
    starts_on: rule.startsOn,
    every: custom ? rule.every : null,
    every_unit: custom ? rule.everyUnit : null,
    first_day: twice ? rule.firstDay : null,
    second_day: twice ? rule.secondDay : null,
    month_rule: monthly ? rule.monthRule : null,
    month_day: monthly && rule.monthRule === "day" ? rule.monthDay : null,
    month_week: monthly && rule.monthRule === "weekday" ? rule.monthWeek : null,
    month_weekday: monthly && rule.monthRule === "weekday" ? rule.monthWeekday : null,
    rolls: rule.rolls,
    cutoff_days: rule.cutoffDays,
  };
}

export async function setPlanStatus(
  planId: string,
  status: "active" | "paused" | "archived",
): Promise<ActionResult> {
  await requireSession();
  if (!isId(planId) || !["active", "paused", "archived"].includes(status)) {
    return failed(NOT_ALLOWED);
  }
  const { error } = await (
    await requireSupabase()
  ).rpc("set_payroll_plan_status", { target_plan: planId, new_status: status });
  return outcome("changing a plan", error);
}

/** Prepares the next cycle of a plan now, instead of waiting for its cut-off. */
export async function prepareNextCycle(planId: string): Promise<ActionResult<string>> {
  await requireSession();
  if (!isId(planId)) return failed(NOT_ALLOWED);
  const { data, error } = await (
    await requireSupabase()
  ).rpc("prepare_next_cycle", { target_plan: planId });
  return answer("preparing a cycle", error, data);
}

export type Suggestion = { workerId: string; amount: string | null; why: "none" | "hourly" | null };

/** What agreed pay comes to for one cycle of a rule, for each of these people. */
export async function suggestAmounts(
  organisationId: string,
  workerIds: string[],
  rule: Rule,
): Promise<ActionResult<Suggestion[]>> {
  const ids = z.array(z.uuid()).max(MAX_PEOPLE).safeParse(workerIds);
  const parsed = ruleSchema.safeParse(rule);
  if (!ids.success || !parsed.success) return failed("Choose people and a schedule first.");
  const access = await authoriseEmployer(organisationId, runsWorkforce);
  if (!access) return failed(NOT_ALLOWED);
  const settings = await getOrganisationSettings(organisationId);
  if (!preparesPayroll(access.membership.role, settings)) return failed(NOT_ALLOWED);
  if (!sealingConfigured) return failed(NO_KEY);
  try {
    const { timeZone } = await getPayCalendar(organisationId);
    const agreed = await getAgreedPay(ids.data, todayIn(timeZone));
    const cycles = cyclesPerYear(parsed.data);
    return {
      ok: true,
      data: ids.data.map((workerId): Suggestion => {
        const pay = agreed.get(workerId);
        if (!pay) return { workerId, amount: null, why: "none" };
        const amount = payPerCycle(pay, cycles, DECIMALS);
        return amount === null
          ? { workerId, amount: null, why: "hourly" }
          : { workerId, amount: String(amount), why: null };
      }),
    };
  } catch {
    console.error("[payroll] agreed pay did not open");
    return failed("Agreed pay could not be opened. Type the amounts instead.");
  }
}

// Runs ---------------------------------------------------------------------------------------

export async function createRun(
  organisationId: string,
  input: NewRunInput,
): Promise<ActionResult<string>> {
  if (!(await mayPrepare(organisationId))) return failed(NOT_ALLOWED);
  const parsed = newRunSchema.safeParse(input);
  if (!parsed.success) return firstProblem(parsed.error);
  const { key, kind, name, payDate, correctsId } = parsed.data;
  const { data, error } = await (
    await requireSupabase()
  ).rpc("create_payroll_run", {
    target_organisation: organisationId,
    key,
    run_kind: kind,
    run_name: name,
    due: payDate,
    ...(correctsId ? { corrected: correctsId } : {}),
  });
  return answer("creating a run", error, data);
}

/** Saves a run as it stands, finished or not. An amount that is wrong is refused, never dropped. */
export async function saveRun(
  runId: string,
  version: number,
  input: RunInput,
): Promise<ActionResult<number>> {
  await requireSession();
  if (!isId(runId) || !Number.isInteger(version)) return failed(NOT_ALLOWED);
  const parsed = runSchema.safeParse(input);
  if (!parsed.success) return firstProblem(parsed.error);
  if (!sealingConfigured) return failed(NO_KEY);
  const { name, payDate, lines, source } = parsed.data;

  const items = [];
  for (const [index, line] of lines.entries()) {
    const empty = [line.base, line.bonus, line.adjustment].every((typed) => typed.trim() === "");
    const read = readAllocation(line, DECIMALS);
    if (line.excluded === "") return failed(REFUSALS.reason_missing!);
    if (!read.ok && !empty) return failed(`Person ${index + 1} ${read.problem}.`);
    items.push({
      worker: line.workerId,
      sealed: read.ok ? sealAllocation(line.workerId, read.allocation) : null,
      note: line.note || null,
      excluded: line.excluded,
      imported: line.imported,
    });
  }
  const { data, error } = await (
    await requireSupabase()
  ).rpc("save_payroll_run", {
    target_run: runId,
    seen_version: version,
    run_name: name,
    due: payDate,
    items,
    ...(source
      ? {
          source: {
            file_name: source.fileName,
            file_hash: source.fileHash,
            rows_read: source.rowsRead,
            rows_used: source.rowsUsed,
          },
        }
      : {}),
  });
  return answer("saving a run", error, data);
}

/** Checks a saved run once more and sends it for approval. It moves nothing. */
export async function submitRun(
  organisationId: string,
  runId: string,
  version: number,
): Promise<ActionResult> {
  if (!(await mayPrepare(organisationId)) || !isId(runId) || !Number.isInteger(version)) {
    return failed(NOT_ALLOWED);
  }
  const run = await getRun(organisationId, runId);
  if (!run) return failed(NOT_ALLOWED);
  const review = reviewRun(toLines(run), { decimals: DECIMALS });
  const blocker = review.issues.find(({ level }) => level === "blocker");
  if (blocker) return failed(`${blocker.name} ${blocker.message}.`);
  if (review.included === 0) return failed("Add someone to pay first.");
  const result = await execution.submitRun(runId, version);
  if (!result.ok) return result;
  revalidatePath("/app/employer", "layout");
  return done;
}

export async function withdrawRun(runId: string): Promise<ActionResult> {
  await requireSession();
  if (!isId(runId)) return failed(NOT_ALLOWED);
  const { error } = await (
    await requireSupabase()
  ).rpc("withdraw_payroll_run", { target_run: runId });
  return outcome("taking back a run", error);
}

const reasonSchema = z.string().trim().min(1).max(200);

export async function cancelRun(runId: string, reason: string): Promise<ActionResult> {
  await requireSession();
  const why = reasonSchema.safeParse(reason);
  if (!isId(runId)) return failed(NOT_ALLOWED);
  if (!why.success) return failed(REFUSALS.reason_missing!);
  const { error } = await (
    await requireSupabase()
  ).rpc("cancel_payroll_run", { target_run: runId, reason: why.data });
  return outcome("cancelling a run", error);
}

export async function holdRun(runId: string, held: boolean): Promise<ActionResult> {
  await requireSession();
  if (!isId(runId) || typeof held !== "boolean") return failed(NOT_ALLOWED);
  const { error } = await (
    await requireSupabase()
  ).rpc("hold_payroll_run", { target_run: runId, held });
  return outcome("holding a run", error);
}

/** Gives up on paying someone in a run that is otherwise finished. */
export async function leaveOutUnpaid(itemId: string, reason: string): Promise<ActionResult> {
  await requireSession();
  const why = reasonSchema.safeParse(reason);
  if (!isId(itemId)) return failed(NOT_ALLOWED);
  if (!why.success) return failed(REFUSALS.reason_missing!);
  const { error } = await (
    await requireSupabase()
  ).rpc("leave_out_unpaid", { target_item: itemId, reason: why.data });
  return outcome("leaving someone out", error);
}

// The organisation's calendar ----------------------------------------------------------------

export async function saveCalendar(
  organisationId: string,
  input: CalendarInput,
): Promise<ActionResult> {
  if (!(await authoriseEmployer(organisationId, managesOrganisation))) return failed(NOT_ALLOWED);
  const parsed = calendarSchema.safeParse(input);
  if (!parsed.success) return firstProblem(parsed.error);
  const { timeZone, workingDays, holidays } = parsed.data;
  const { error } = await (
    await requireSupabase()
  ).rpc("save_payroll_calendar", {
    target_organisation: organisationId,
    zone: timeZone,
    days: workingDays,
    holidays,
  });
  return outcome("saving the calendar", error);
}
