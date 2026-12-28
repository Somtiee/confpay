import "server-only";
import { cache } from "react";
import type { Classification } from "@/features/workforce/fields";
import { shortAddress } from "@/lib/address";
import { type Page, readPage } from "@/lib/pages";
import { openPlanAmounts, openRunAmounts } from "@/server/payroll/amounts";
import { getBatches } from "@/server/payroll/execution";
import { requireSupabase } from "@/server/supabase/client";
import type {
  Database,
  PaydayStage,
  PayState,
  RuleColumns,
  WorkerStatus,
} from "@/server/supabase/database.types";
import { type Allocation, type Flag, totalOf } from "./allocation";
import type { Rule } from "./recurrence";
import type { RunKind, RunState, RunStatus } from "./runs";

// The organisation's calendar ----------------------------------------------------------------

export type PayCalendar = {
  timeZone: string;
  workingDays: number[];
  holidays: { day: string; name: string }[];
};

export const getPayCalendar = cache(async (organisationId: string): Promise<PayCalendar> => {
  const supabase = await requireSupabase();
  const [calendar, holidays] = await Promise.all([
    supabase
      .from("payroll_calendars")
      .select("time_zone, working_days")
      .eq("organisation_id", organisationId)
      .single(),
    supabase
      .from("payroll_holidays")
      .select("day, name")
      .eq("organisation_id", organisationId)
      .order("day"),
  ]);
  const error = calendar.error ?? holidays.error;
  if (error) throw new Error("Could not load the pay calendar", { cause: error });
  return {
    timeZone: calendar.data!.time_zone,
    workingDays: calendar.data!.working_days,
    holidays: holidays.data!,
  };
});

/** Today where the organisation is, as yyyy-mm-dd. */
export const todayIn = (timeZone: string) =>
  new Intl.DateTimeFormat("en-CA", { timeZone, dateStyle: "short" }).format(new Date());

/** The scheduler looks every five minutes. After this long without a sign, something is wrong. */
const OVERDUE_MS = 20 * 60_000;

/** When the database last looked for work to prepare, and whether that is recent enough. */
export async function getScheduler() {
  const { data, error } = await (await requireSupabase()).rpc("payroll_scheduler_last_ran", {});
  if (error) throw new Error("Could not ask about the scheduler", { cause: error });
  return { lastRan: data, working: data !== null && Date.now() - Date.parse(data) < OVERDUE_MS };
}

// Plans --------------------------------------------------------------------------------------

const RULE_COLUMNS =
  "frequency, starts_on, every, every_unit, first_day, second_day, month_rule, month_day, month_week, month_weekday, rolls, cutoff_days";
const PLAN_COLUMNS =
  `id, name, status, owner_id, required_approvals, separate_approver, next_pay_date, next_run_at, last_cycle, ${RULE_COLUMNS}, payroll_plan_members(worker_id, set_at)` as const;

/** A stored rule. What does not apply to its kind gets a sensible value for when that changes. */
const toRule = (row: RuleColumns): Rule => ({
  frequency: row.frequency,
  startsOn: row.starts_on,
  every: row.every ?? 10,
  everyUnit: row.every_unit ?? "day",
  firstDay: row.first_day ?? 15,
  secondDay: row.second_day ?? 31,
  monthRule: row.month_rule ?? "last_working_day",
  monthDay: row.month_day ?? 28,
  monthWeek: row.month_week ?? 5,
  monthWeekday: row.month_weekday ?? 5,
  rolls: row.rolls,
  cutoffDays: row.cutoff_days,
});

type PlanRow = Pick<
  Database["public"]["Tables"]["payroll_plans"]["Row"],
  "id" | "name" | "status" | "owner_id" | "next_pay_date" | "next_run_at" | "last_cycle"
> &
  RuleColumns & {
    required_approvals: number;
    separate_approver: boolean;
    payroll_plan_members: { worker_id: string }[];
  };
const toPlan = (row: PlanRow) => ({
  id: row.id,
  name: row.name,
  status: row.status,
  rule: toRule(row),
  ownerId: row.owner_id,
  approvals: row.required_approvals,
  separateApprover: row.separate_approver,
  people: row.payroll_plan_members.length,
  memberIds: row.payroll_plan_members.map(({ worker_id }) => worker_id),
  nextPayDate: row.next_pay_date,
  /** When its next run is prepared. */
  nextRunAt: row.next_run_at,
});
export type Plan = ReturnType<typeof toPlan>;

/** Every plan that is still of use, those that run first. */
export async function getPlans(organisationId: string, archived = false): Promise<Plan[]> {
  const query = (await requireSupabase())
    .from("payroll_plans")
    .select(PLAN_COLUMNS)
    .eq("organisation_id", organisationId)
    .order("next_pay_date", { nullsFirst: false })
    .order("name")
    .limit(100);
  const { data, error } = await (archived
    ? query.eq("status", "archived")
    : query.neq("status", "archived"));
  if (error) throw new Error("Could not load the plans", { cause: error });
  return data.map(toPlan);
}

export async function getPlan(organisationId: string, id: string) {
  const { data, error } = await (
    await requireSupabase()
  )
    .from("payroll_plans")
    .select(PLAN_COLUMNS)
    .eq("organisation_id", organisationId)
    .eq("id", id)
    .maybeSingle();
  if (error) throw new Error("Could not load the plan", { cause: error });
  if (!data) return null;
  const opened = await openPlanAmounts(id);
  return {
    ...toPlan(data),
    members: data.payroll_plan_members.map(({ worker_id, set_at }) => ({
      workerId: worker_id,
      setAt: set_at,
      base: opened.amounts.get(worker_id)?.base ?? null,
    })),
    unreadable: opened.unreadable,
  };
}

export type PayDate = { planId: string; payDate: string; cutoffDate: string; runAt: string };

/** What the plans will prepare next, soonest first. */
export async function getUpcoming(organisationId: string, perPlan = 6): Promise<PayDate[]> {
  const { data, error } = await (
    await requireSupabase()
  ).rpc("upcoming_pay_dates", { target_organisation: organisationId, how_many: perPlan });
  if (error) throw new Error("Could not load the pay dates", { cause: error });
  return data.map((row) => ({
    planId: row.plan_id,
    payDate: row.pay_date,
    cutoffDate: row.cutoff_date,
    runAt: row.run_at,
  }));
}

/** People who can be in a plan or a run: everyone who has not left. */
export async function getCandidates(organisationId: string) {
  const { data, error } = await (
    await requireSupabase()
  )
    .from("workers")
    .select(CANDIDATE_COLUMNS)
    .eq("organisation_id", organisationId)
    .neq("status", "ended")
    .order("worker_name")
    .limit(1000);
  if (error) throw new Error("Could not load the workforce", { cause: error });
  return data.map(toCandidate);
}
const CANDIDATE_COLUMNS =
  "id, worker_name, pay_state, status, classification, job_title, department, staff_number, contact_email, wallet_address";
export type Candidate = {
  id: string;
  name: string;
  detail: string;
  classification: Classification;
  payState: PayState;
  staffNumber: string | null;
  email: string | null;
  wallet: string | null;
};
const toCandidate = (row: {
  id: string;
  worker_name: string;
  pay_state: PayState;
  status: WorkerStatus;
  classification: Classification;
  job_title: string | null;
  department: string | null;
  staff_number: string | null;
  contact_email: string | null;
  wallet_address: string | null;
}): Candidate => ({
  id: row.id,
  name: row.worker_name,
  detail:
    [row.job_title, row.department].filter(Boolean).join(", ") ||
    (row.wallet_address ? shortAddress(row.wallet_address) : "Joined before wallets"),
  classification: row.classification,
  payState: row.pay_state,
  staffNumber: row.staff_number,
  email: row.contact_email,
  wallet: row.wallet_address,
});

// Runs ---------------------------------------------------------------------------------------

const RUN_COLUMNS =
  "id, name, kind, status, submitted_at, pay_date, cutoff_date, late, plan_id, created_at, payroll_run_items(excluded_reason)";

export type RunSummary = RunState & {
  id: string;
  name: string;
  kind: RunKind;
  payDate: string;
  late: boolean;
  planId: string | null;
  /** Those who are not left out. */
  people: number;
  createdAt: string;
};

/** Every state a run can be waiting in, grouped the way people look for them. */
export const RUN_FILTERS = {
  open: ["draft", "preparing", "review_required", "rejected", "paused"],
  payment: ["approved", "execution_queued", "processing", "partially_completed", "failed"],
  completed: ["completed"],
  cancelled: ["cancelled"],
} as const satisfies Record<string, readonly RunStatus[]>;
export type RunFilter = keyof typeof RUN_FILTERS;

type RunRow = Pick<
  Database["public"]["Tables"]["payroll_runs"]["Row"],
  | "id"
  | "name"
  | "kind"
  | "status"
  | "submitted_at"
  | "pay_date"
  | "late"
  | "plan_id"
  | "created_at"
> & { payroll_run_items: { excluded_reason: string | null }[] };

const toRunSummary = (row: RunRow): RunSummary => ({
  id: row.id,
  name: row.name,
  kind: row.kind,
  status: row.status,
  submittedAt: row.submitted_at,
  payDate: row.pay_date,
  late: row.late,
  planId: row.plan_id,
  people: row.payroll_run_items.filter(({ excluded_reason }) => !excluded_reason).length,
  createdAt: row.created_at,
});

/** One page of the runs, the latest pay date first. */
export async function getRunPage(
  organisationId: string,
  {
    filter,
    planId,
    page,
    size,
  }: { filter?: RunFilter; planId?: string; page: number; size: number },
): Promise<Page<RunSummary>> {
  const supabase = await requireSupabase();
  const found = await readPage(
    page,
    size,
    (from, to) => {
      let query = supabase
        .from("payroll_runs")
        .select(RUN_COLUMNS, { count: "exact" })
        .eq("organisation_id", organisationId);
      if (filter) query = query.in("status", RUN_FILTERS[filter]);
      if (planId) query = query.eq("plan_id", planId);
      return query
        .order("pay_date", { ascending: false })
        .order("created_at", { ascending: false })
        .order("id")
        .range(from, to);
    },
    "Could not load the pay runs",
  );
  return { ...found, rows: found.rows.map(toRunSummary) };
}

/** The latest runs, for pages that work something out from them. */
export async function getRuns(
  organisationId: string,
  { from, limit }: { from?: string; limit: number },
): Promise<RunSummary[]> {
  let query = (await requireSupabase())
    .from("payroll_runs")
    .select(RUN_COLUMNS)
    .eq("organisation_id", organisationId);
  if (from) query = query.gte("pay_date", from);
  const { data, error } = await query
    .order("pay_date", { ascending: false })
    .order("created_at", { ascending: false })
    .limit(limit);
  if (error) throw new Error("Could not load the pay runs", { cause: error });
  return data.map(toRunSummary);
}

/** How many runs there are in each state. */
export async function countRuns(organisationId: string) {
  const { data, error } = await (
    await requireSupabase()
  )
    .from("payroll_runs")
    .select("status, submitted_at")
    .eq("organisation_id", organisationId)
    .order("created_at", { ascending: false })
    .limit(1000);
  if (error) throw new Error("Could not count the pay runs", { cause: error });
  const count = (
    test: (
      row: Pick<Database["public"]["Tables"]["payroll_runs"]["Row"], "status" | "submitted_at">,
    ) => boolean,
  ) => data.filter(test).length;
  const inGroup = (group: RunFilter) =>
    count(({ status }) => (RUN_FILTERS[group] as readonly RunStatus[]).includes(status));
  return {
    all: data.length,
    open: inGroup("open"),
    payment: inGroup("payment"),
    completed: inGroup("completed"),
    cancelled: inGroup("cancelled"),
    toReview: count((row) => row.status === "review_required" && row.submitted_at === null),
    awaitingApproval: count((row) => row.status === "review_required" && row.submitted_at !== null),
  };
}

export type RunItem = {
  id: string;
  workerId: string | null;
  name: string;
  detail: string;
  classification: Classification;
  payState: PayState;
  note: string | null;
  excluded: string | null;
  /** Null when the scheduler left them out. */
  excludedBy: string | null;
  imported: boolean;
  /** Null when nobody has decided it, or when the reader may not read pay. */
  allocation: Allocation | null;
  flags: Flag[];
};

/** Everything about one run, or null when it is not there for this person. */
export async function getRun(organisationId: string, id: string) {
  const supabase = await requireSupabase();
  const { data: run, error } = await supabase
    .from("payroll_runs")
    .select(
      `id, name, kind, status, held_status, submitted_at, pay_date, cutoff_date, cycle_date, late, version, plan_id, corrects_id, required_approvals, separate_approver, created_by, created_at, closed_reason, payroll_plans(name, ${RULE_COLUMNS}, payroll_plan_members(worker_id))`,
    )
    .eq("organisation_id", organisationId)
    .eq("id", id)
    .maybeSingle();
  if (error) throw new Error("Could not load the pay run", { cause: error });
  if (!run) return null;

  const [items, flags, events, imports, batches, previous] = await Promise.all([
    supabase
      .from("payroll_run_items")
      .select(
        `id, worker_id, person, note, excluded_reason, excluded_by, import_id, workers(${CANDIDATE_COLUMNS})`,
      )
      .eq("run_id", id)
      .order("person")
      .order("id"),
    supabase.rpc("payroll_run_flags", { target_run: id }),
    supabase
      .from("payroll_run_events")
      .select("id, to_status, submitted, created_at, profiles(full_name)")
      .eq("run_id", id)
      .order("id"),
    supabase
      .from("payroll_imports")
      .select("id, file_name, rows_read, rows_used, created_at")
      .eq("run_id", id)
      .order("created_at", { ascending: false }),
    getBatches(id),
    getPreviousRun(run),
  ]);
  const failure = items.error ?? flags.error ?? events.error ?? imports.error;
  if (failure) throw new Error("Could not load the pay run", { cause: failure });
  const { amounts, unreadable } = await openRunAmounts(
    id,
    new Map(items.data!.flatMap((row) => (row.worker_id ? [[row.id, row.worker_id]] : []))),
  );

  return {
    id: run.id,
    name: run.name,
    kind: run.kind,
    status: run.status,
    heldStatus: run.held_status,
    submittedAt: run.submitted_at,
    payDate: run.pay_date,
    cutoffDate: run.cutoff_date,
    late: run.late,
    version: run.version,
    plan: run.payroll_plans && {
      id: run.plan_id!,
      name: run.payroll_plans.name,
      rule: toRule(run.payroll_plans),
      members: run.payroll_plans.payroll_plan_members.map(({ worker_id }) => worker_id),
    },
    correctsId: run.corrects_id,
    approvals: run.required_approvals,
    separateApprover: run.separate_approver,
    createdBy: run.created_by,
    createdAt: run.created_at,
    closedReason: run.closed_reason,
    items: items.data!.map((row): RunItem => {
      const worker = row.workers && toCandidate(row.workers);
      return {
        id: row.id,
        workerId: row.worker_id,
        name: worker?.name ?? row.person,
        detail: worker?.detail ?? "Their record was deleted",
        classification: worker?.classification ?? "employee",
        payState: worker?.payState ?? "ended",
        note: row.note,
        excluded: row.excluded_reason,
        excludedBy: row.excluded_by,
        imported: row.import_id !== null,
        allocation: amounts.get(row.id) ?? null,
        flags: flags.data!.filter(({ item_id }) => item_id === row.id).map(({ flag }) => flag),
      };
    }),
    unreadable,
    /** Newest last. "Being prepared" lasts no time at all, so it is left out. */
    events: events
      .data!.filter(({ to_status }) => to_status !== "preparing")
      .map((event) => ({
        id: event.id,
        status: event.to_status,
        submitted: event.submitted,
        at: event.created_at,
        actor: event.profiles?.full_name || null,
      })),
    imports: imports.data!.map((row) => ({
      id: row.id,
      file: row.file_name,
      read: row.rows_read,
      used: row.rows_used,
      at: row.created_at,
    })),
    batches,
    previous,
  };
}
export type PayRun = NonNullable<Awaited<ReturnType<typeof getRun>>>;

/**
 * The run of the same plan before this one, with what each person got, to compare with. Without an
 * `id` it is for a cycle that has not been prepared yet.
 */
export async function getPreviousRun(run: {
  id?: string;
  plan_id: string | null;
  pay_date: string;
}) {
  if (!run.plan_id) return null;
  const query = (await requireSupabase())
    .from("payroll_runs")
    .select("id, name, pay_date, payroll_run_items(id, worker_id, person, excluded_reason)")
    .eq("plan_id", run.plan_id);
  const { data, error } = await (run.id ? query.neq("id", run.id) : query)
    .lte("pay_date", run.pay_date)
    .in("status", [...RUN_FILTERS.payment, "completed"])
    .order("pay_date", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw new Error("Could not load the previous run", { cause: error });
  if (!data) return null;
  const items = data.payroll_run_items.flatMap((item) =>
    item.worker_id && !item.excluded_reason ? [{ ...item, worker_id: item.worker_id }] : [],
  );
  const { amounts, unreadable } = await openRunAmounts(
    data.id,
    new Map(items.map((item) => [item.id, item.worker_id])),
  );
  if (unreadable) return null;
  return {
    id: data.id,
    name: data.name,
    people: items.flatMap((item) => {
      const amount = amounts.get(item.id);
      return amount
        ? [{ workerId: item.worker_id, name: item.person, amount: totalOf(amount) }]
        : [];
    }),
  };
}

// Reports ------------------------------------------------------------------------------------

export type PaidRun = {
  id: string;
  name: string;
  payDate: string;
  kind: RunKind;
  /** Only what the payer checked to have arrived in full, in the token's smallest unit. */
  employees: bigint;
  contractors: bigint;
  paid: number;
  unpaid: number;
  /** By department; null holds those without one. */
  departments: Map<string | null, bigint>;
};

/** What runs have really paid, oldest first. Drafts and approvals do not count: nothing has moved. */
export async function getPaidRuns(organisationId: string, limit = 24): Promise<PaidRun[]> {
  const { data, error } = await (
    await requireSupabase()
  )
    .from("payroll_runs")
    .select(
      `id, name, pay_date, kind,
       payroll_run_items(id, excluded_reason, workers(classification, department),
         payroll_batch_items(payment_items(amount, payment_transfers(status, amount_checked_at))))`,
    )
    .eq("organisation_id", organisationId)
    .in("status", ["processing", "partially_completed", "completed"])
    .order("pay_date", { ascending: false })
    .order("created_at", { ascending: false })
    .limit(limit);
  if (error) throw new Error("Could not load what was paid", { cause: error });
  return data
    .map((run) => {
      const row: PaidRun = {
        id: run.id,
        name: run.name,
        payDate: run.pay_date,
        kind: run.kind,
        employees: 0n,
        contractors: 0n,
        paid: 0,
        unpaid: 0,
        departments: new Map(),
      };
      for (const item of run.payroll_run_items) {
        const settled = item.payroll_batch_items.find(({ payment_items }) =>
          payment_items.payment_transfers.some(
            ({ status, amount_checked_at }) => status === "confirmed" && amount_checked_at !== null,
          ),
        );
        if (!settled) {
          if (!item.excluded_reason) row.unpaid++;
          continue;
        }
        const amount = BigInt(settled.payment_items.amount);
        const contracted = item.workers?.classification === "contractor";
        if (contracted) row.contractors += amount;
        else row.employees += amount;
        const department = item.workers?.department ?? null;
        row.departments.set(department, (row.departments.get(department) ?? 0n) + amount);
        row.paid++;
      }
      return row;
    })
    .filter(({ paid }) => paid > 0)
    .reverse();
}

// For the person who is paid -----------------------------------------------------------------

export type Payday = {
  /** Null while it is only a date in a plan. */
  id: string | null;
  /** Their own line in the run, to ask for its approved amount. */
  itemId: string | null;
  organisationId: string;
  name: string;
  kind: RunKind;
  payDate: string;
  stage: PaydayStage;
  frequency: Rule["frequency"] | null;
  asset: string;
  /** The day it is now where the organisation is, and its time zone. */
  today: string;
  timeZone: string;
};

/** Someone's own paydays with one employer, soonest first. There are no amounts in the answer. */
export const getPaydays = cache(async (organisationId: string): Promise<Payday[]> => {
  const { data, error } = await (await requireSupabase()).rpc("my_paydays", {});
  if (error) throw new Error("Could not load your paydays", { cause: error });
  return data
    .filter((row) => row.organisation_id === organisationId)
    .map((row) => ({
      id: row.id,
      itemId: row.item_id,
      organisationId: row.organisation_id,
      name: row.name,
      kind: row.kind,
      payDate: row.pay_date,
      stage: row.stage,
      frequency: row.frequency,
      asset: row.asset,
      today: row.today,
      timeZone: row.time_zone,
    }));
});
