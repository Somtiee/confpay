import "server-only";
import type { StaffRecord } from "@/features/copilot/findings";
import { getAnnouncementReach } from "@/features/mail/queries";
import { getPayment, type Payment } from "@/features/payments/queries";
import {
  getPaidRuns,
  getPayCalendar,
  getPlan,
  getPlans,
  getPreviousRun,
  getRun,
  getRuns,
  getUpcoming,
  todayIn,
} from "@/features/payroll/queries";
import { getPayrollReadiness } from "@/features/payroll/readiness";
import type { RunKind } from "@/features/payroll/runs";
import { shortAddress } from "@/lib/address";
import { getAgreedPay } from "@/server/payroll/agreed-pay";
import { requireSupabase } from "@/server/supabase/client";

/*
 * Everything the copilot can look at, for one organisation and one signed-in person. It is the same
 * code the pages use, and every query runs as that person: row level security decides what there is.
 */

const PER_QUERY = 100;
/** Asks in parts: a list of a thousand ids does not fit in one address. */
async function inParts<T>(ids: readonly string[], ask: (part: string[]) => Promise<T[]>) {
  const parts: Promise<T[]>[] = [];
  for (let at = 0; at < ids.length; at += PER_QUERY) parts.push(ask(ids.slice(at, at + PER_QUERY)));
  return (await Promise.all(parts)).flat();
}

async function getStaff(organisationId: string, readPay: boolean): Promise<StaffRecord[]> {
  const supabase = await requireSupabase();
  const { data, error } = await supabase
    .from("workers")
    .select(
      "id, user_id, worker_name, pay_state, status, classification, job_title, department, staff_number, contact_email, wallet_address, pay_frequency",
    )
    .eq("organisation_id", organisationId)
    .neq("status", "ended")
    .order("worker_name")
    .limit(1000);
  if (error) throw new Error("Could not load the workforce", { cause: error });

  const [wallets, paid] = await Promise.all([
    inParts(
      data.flatMap(({ user_id }) => user_id ?? []),
      async (ids) => {
        const found = await supabase
          .from("personal_wallets")
          .select("user_id, address")
          .in("user_id", ids);
        if (found.error) throw new Error("Could not load pay wallets", { cause: found.error });
        return found.data;
      },
    ),
    readPay
      ? inParts(
          data.map(({ id }) => id),
          async (ids) => {
            const found = await supabase
              .from("compensation")
              .select("worker_id")
              .in("worker_id", ids);
            if (found.error) throw new Error("Could not ask about pay", { cause: found.error });
            return found.data;
          },
        )
      : null,
  ]);
  const payout = new Map(wallets.map(({ user_id, address }) => [user_id, address]));
  const recorded = paid && new Set(paid.map(({ worker_id }) => worker_id));
  return data.map((row) => ({
    id: row.id,
    name: row.worker_name,
    detail:
      [row.job_title, row.department].filter(Boolean).join(", ") ||
      (row.wallet_address ? shortAddress(row.wallet_address) : "Joined before wallets"),
    classification: row.classification,
    status: row.status as StaffRecord["status"],
    payState: row.pay_state,
    jobTitle: row.job_title,
    department: row.department,
    staffNumber: row.staff_number,
    email: row.contact_email,
    wallet: row.wallet_address,
    payFrequency: row.pay_frequency,
    payout: (row.user_id && payout.get(row.user_id)) || null,
    payRecorded: recorded && recorded.has(row.id),
  }));
}

export type RecordChange = { workerId: string; what: "pay" | "wallet"; at: string };

/** Whose pay or pay wallet changed since a day. A first choice or a first amount is no change. */
async function getChanges(
  staff: readonly StaffRecord[],
  since: string,
  organisationId: string,
): Promise<RecordChange[]> {
  const supabase = await requireSupabase();
  const { data: workers, error } = await supabase
    .from("workers")
    .select("id, user_id")
    .eq("organisation_id", organisationId)
    .not("user_id", "is", null)
    .limit(1000);
  if (error) throw new Error("Could not load the workforce", { cause: error });
  const known = new Set(staff.map(({ id }) => id));
  const byUser = new Map(
    workers.flatMap((row) => (known.has(row.id) ? [[row.user_id!, row.id]] : [])),
  );
  const [pay, wallets] = await Promise.all([
    inParts([...known], async (ids) => {
      const found = await supabase
        .from("compensation")
        .select("worker_id, created_at")
        .in("worker_id", ids)
        .order("created_at");
      if (found.error) throw new Error("Could not ask about pay", { cause: found.error });
      return found.data;
    }),
    inParts([...byUser.keys()], async (ids) => {
      const found = await supabase
        .from("payment_destination_history")
        .select("user_id, effective_from")
        .eq("purpose", "payout")
        .in("user_id", ids)
        .order("effective_from");
      if (found.error) throw new Error("Could not load pay wallets", { cause: found.error });
      return found.data;
    }),
  ]);
  const later = (rows: { id: string; at: string }[], what: RecordChange["what"]) => {
    const seen = new Set<string>();
    const latest = new Map<string, RecordChange>();
    for (const { id, at } of rows) {
      if (seen.has(id) && at >= since) latest.set(id, { workerId: id, what, at });
      seen.add(id);
    }
    return [...latest.values()];
  };
  return [
    ...later(
      pay.map(({ worker_id, created_at }) => ({ id: worker_id, at: created_at })),
      "pay",
    ),
    ...later(
      wallets.map(({ user_id, effective_from }) => ({
        id: byUser.get(user_id!)!,
        at: effective_from,
      })),
      "wallet",
    ),
  ].sort((a, b) => b.at.localeCompare(a.at));
}

const DAY = 86_400_000;
const near = (date: string, days: number) =>
  new Date(Date.parse(date) + days * DAY).toISOString().slice(0, 10);

/** Who already is in another run of this kind, within three days. As payroll_run_flags() asks it. */
async function getClashes(organisationId: string, kind: RunKind, payDate: string) {
  const { data, error } = await (
    await requireSupabase()
  )
    .from("payroll_runs")
    .select("payroll_run_items(worker_id, excluded_reason)")
    .eq("organisation_id", organisationId)
    .eq("kind", kind)
    .not("status", "in", "(draft,rejected,cancelled)")
    .gte("pay_date", near(payDate, -3))
    .lte("pay_date", near(payDate, 3))
    .limit(20);
  if (error) throw new Error("Could not look for other runs", { cause: error });
  return new Set(
    data.flatMap(({ payroll_run_items }) =>
      payroll_run_items.flatMap(({ worker_id, excluded_reason }) =>
        worker_id && excluded_reason === null ? [worker_id] : [],
      ),
    ),
  );
}

/** Loads each thing once for one question, however many tools ask for it. */
export function recordsFor(organisationId: string, readPay: boolean) {
  const kept = new Map<string, Promise<unknown>>();
  const once = <T>(key: string, load: () => Promise<T>) => {
    const known = kept.get(key) as Promise<T> | undefined;
    if (known) return known;
    const loading = load();
    kept.set(key, loading);
    return loading;
  };
  const staff = () => once("staff", () => getStaff(organisationId, readPay));
  return {
    staff,
    today: () =>
      once("today", async () => todayIn((await getPayCalendar(organisationId)).timeZone)),
    schedules: () => once("schedules", () => getPlans(organisationId)),
    schedule: (id: string) => once(`schedule/${id}`, () => getPlan(organisationId, id)),
    upcoming: () => once("upcoming", () => getUpcoming(organisationId, 1)),
    runs: () => once("runs", () => getRuns(organisationId, { limit: 60 })),
    run: (id: string) => once(`run/${id}`, () => getRun(organisationId, id)),
    /** What people got the last time a schedule paid, before this date. */
    previousOf: (planId: string, payDate: string) =>
      once(`previous/${planId}`, () => getPreviousRun({ plan_id: planId, pay_date: payDate })),
    /** How many people a message would reach, and how many of them by email. */
    reach: () => once("reach", () => getAnnouncementReach(organisationId)),
    readiness: () => once("readiness", () => getPayrollReadiness(organisationId)),
    paidRuns: () => once("paid", () => getPaidRuns(organisationId, 60)),
    clashes: (kind: RunKind, payDate: string) => getClashes(organisationId, kind, payDate),
    changes: async (since: string) => getChanges(await staff(), since, organisationId),
    /** Only for those who read pay. The database checks, and notes that someone looked. */
    agreedPay: (ids: readonly string[], today: string) => getAgreedPay(ids, today),
    payments: async (ids: readonly string[]) =>
      (await Promise.all(ids.map((id) => getPayment(organisationId, id)))).filter(
        (payment): payment is Payment => payment !== null,
      ),
  };
}
export type Records = ReturnType<typeof recordsFor>;
