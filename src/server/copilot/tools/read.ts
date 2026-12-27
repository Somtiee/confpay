import "server-only";
import type { Route } from "next";
import { z } from "zod";
import type { Card } from "@/features/copilot/cards";
import { missingDetails, runHref, scheduleHref } from "@/features/copilot/findings";
import { carriedPayments } from "@/features/payroll/carried";
import { RUN_FILTERS, type RunSummary } from "@/features/payroll/queries";
import { describeRule, FREQUENCIES } from "@/features/payroll/recurrence";
import { byDepartment, byMonth } from "@/features/payroll/report";
import { isEditable, runDisplay } from "@/features/payroll/runs";
import type { PaymentStatus } from "@/components/product/payment-status";
import { PAY_STATES } from "@/features/workforce/pay-state";
import { formatDate } from "@/lib/format-date";
import { money } from "../draft";
import { defineTool, ToolProblem, type ToolResult } from "../tool";
import {
  aboutRun,
  are,
  contains,
  count,
  findRun,
  findSchedule,
  givePerson,
  giveRun,
  giveSchedule,
  people,
  personRow,
  reference,
  SHOWN,
  toTag,
} from "./shared";

const DAY = 86_400_000;
const nothing = z.object({});
const frequencyLabel = (value: string) =>
  FREQUENCIES.find((frequency) => frequency.value === value)?.label ?? value;

export const getPayrollSummary = defineTool({
  name: "get_payroll_summary",
  label: "Looking at where payroll stands",
  description:
    "Where payroll stands now: pay runs by state, the next pay date, how many people could be paid, and whether the organisation is set up to pay. Use it for general questions about the state of payroll.",
  input: nothing,
  async run(_, { records }) {
    const [runs, upcoming, staff, readiness] = await Promise.all([
      records.runs(),
      records.upcoming(),
      records.staff(),
      records.readiness(),
    ]);
    const inState = (states: readonly string[]) =>
      runs.filter(({ status }) => states.includes(status)).length;
    const toReview = runs.filter(isEditable).length;
    const awaiting = runs.filter(
      ({ status, submittedAt }) => status === "review_required" && submittedAt !== null,
    ).length;
    const troubled = inState(["partially_completed", "failed"]);
    const ready = staff.filter(({ payState }) => payState === "ready").length;
    const next = upcoming[0];
    const open = readiness.checks.filter(({ ok }) => !ok);
    return {
      data: {
        runs_to_prepare_or_review: toReview,
        runs_awaiting_approval: awaiting,
        runs_awaiting_signature_or_payment: inState(["approved", "execution_queued", "processing"]),
        runs_partly_paid_or_failed: troubled,
        runs_completed: inState(["completed"]),
        next_pay_date_from_a_schedule: next?.payDate ?? null,
        people_on_record: staff.length,
        people_ready_to_pay: ready,
        setup_still_missing: open.map(({ label }) => label),
      },
      summary: [
        toReview > 0
          ? `${count(toReview, "pay run")} ${are(toReview)} waiting for review.`
          : "No pay run is waiting for review.",
        next
          ? `The next pay date from a schedule is ${formatDate(next.payDate)}.`
          : "No schedule has a next pay date.",
        `${ready} of ${people(staff.length)} could be paid today.`,
      ].join(" "),
      cards: [
        {
          kind: "facts",
          title: "Payroll now",
          facts: [
            {
              label: "To review",
              value: String(toReview),
              attention: toReview > 0,
              href: "/app/employer/payroll",
            },
            { label: "Awaiting approval", value: String(awaiting) },
            { label: "Partly paid or failed", value: String(troubled), attention: troubled > 0 },
            { label: "Next pay date", value: next ? formatDate(next.payDate) : "None planned" },
            {
              label: "Ready to pay",
              value: `${ready} of ${staff.length}`,
              attention: ready < staff.length,
              href: "/app/employer/workforce",
            },
            ...open.map(({ label, detail, href }) => ({
              label,
              value: detail,
              attention: true,
              ...(href ? { href } : {}),
            })),
          ],
        },
      ],
      about: { runs: runs.length, people: staff.length },
    };
  },
});

export const getUpcomingPayroll = defineTool({
  name: "get_upcoming_payroll",
  label: "Reading the next pay dates",
  description:
    "The next pay date of every active schedule, with how many people of each kind it pays and how many of them could be paid now, plus pay runs that are already prepared and not finished. Use it first when someone asks for an upcoming, next, weekly or monthly payroll, to find the schedule they mean.",
  input: nothing,
  async run(_, context) {
    const { records } = context;
    const [plans, upcoming, staff, runs] = await Promise.all([
      records.schedules(),
      records.upcoming(),
      records.staff(),
      records.runs(),
    ]);
    const byId = new Map(staff.map((person) => [person.id, person]));
    const active = upcoming.flatMap((date) => {
      const plan = plans.find(({ id }) => id === date.planId);
      if (!plan) return [];
      const members = plan.memberIds.flatMap((id) => byId.get(id) ?? []);
      return [{ plan, date, members }];
    });
    const prepared = runs.filter(({ status }) => !["completed", "cancelled"].includes(status));
    return {
      data: {
        schedules: active.map(({ plan, date, members }) => ({
          schedule: giveSchedule(context, plan),
          frequency: plan.rule.frequency,
          next_pay_date: date.payDate,
          prepared_by_itself_on: date.cutoffDate,
          employees: members.filter(({ classification }) => classification === "employee").length,
          contractors: members.filter(({ classification }) => classification === "contractor")
            .length,
          could_be_paid_now: members.filter(({ payState }) => payState === "ready").length,
        })),
        paused_schedules: plans.filter(({ status }) => status === "paused").length,
        runs_already_prepared: prepared.slice(0, 10).map((run) => aboutRun(context, run)),
      },
      summary:
        active.length === 0
          ? "No schedule is active, so nothing is planned. You can still make a pay run of its own."
          : `${count(active.length, "schedule")} ${active.length === 1 ? "has" : "have"} a next pay date. The first is ${formatDate(active[0]!.date.payDate)}.`,
      cards: [
        {
          kind: "paydays",
          title: "Next pay dates",
          days: active.map(({ plan, date, members }) => ({
            id: plan.id,
            name: plan.name,
            payDate: date.payDate,
            note: `${describeRule(plan.rule)}, ${people(members.length)}`,
            href: scheduleHref(plan.id),
          })),
          empty: "No active schedule.",
        },
        ...runCards("Already prepared", prepared.slice(0, 5)),
      ],
      about: { schedules: active.length, runs: prepared.length },
    };
  },
});
const runCards = (title: string, runs: readonly RunSummary[]): Card[] =>
  runs.length > 0 ? [{ kind: "runs", title, runs: runs.map(toTag), empty: "" }] : [];

export const getPayrollHistory = defineTool({
  name: "get_payroll_history",
  label: "Looking through pay runs",
  description:
    "Pay runs, newest first, with their state, kind, pay date and number of people. Use it to find the run someone means, such as the last one or the one that was partly paid.",
  input: z.object({
    state: z
      .enum(["any", "open", "payment", "completed", "cancelled"])
      .default("any")
      .describe(
        "open: being prepared or approved. payment: approved, being paid, partly paid or failed",
      ),
    limit: z.number().int().min(1).max(20).default(8),
  }),
  async run({ state, limit }, context) {
    const all = await context.records.runs();
    const states: readonly string[] | null = state === "any" ? null : RUN_FILTERS[state];
    const runs = all.filter(({ status }) => !states || states.includes(status));
    return {
      data: {
        found: runs.length,
        runs: runs.slice(0, limit).map((run) => aboutRun(context, run)),
      },
      summary:
        runs.length === 0
          ? "There are no pay runs like that."
          : `${count(runs.length, "pay run")} found, newest first.`,
      cards: [
        {
          kind: "runs",
          title: "Pay runs",
          runs: runs.slice(0, limit).map(toTag),
          empty: "No pay runs like that.",
        },
      ],
      about: { runs: runs.length },
    };
  },
});

export const getWorkforceSummary = defineTool({
  name: "get_workforce_summary",
  label: "Counting your workforce",
  description:
    "How many employees and contractors there are, and how many of them could be paid or what keeps the others from it. Counts only.",
  input: nothing,
  async run(_, { records }) {
    const staff = await records.staff();
    const states = countBy(staff.map(({ payState }) => payState));
    const contractors = staff.filter(
      ({ classification }) => classification === "contractor",
    ).length;
    const ready = states.get("ready") ?? 0;
    return {
      data: {
        people: staff.length,
        employees: staff.length - contractors,
        contractors,
        by_pay_state: Object.fromEntries(states),
        departments: new Set(staff.flatMap(({ department }) => department ?? [])).size,
      },
      summary: `You have ${count(staff.length - contractors, "employee")} and ${count(contractors, "contractor")}. ${ready} of them could be paid today.`,
      cards: [
        {
          kind: "facts",
          title: "Workforce",
          facts: [
            { label: "Employees", value: String(staff.length - contractors) },
            { label: "Contractors", value: String(contractors) },
            ...[...states].map(([state, n]) => ({
              label: PAY_STATES[state].label,
              value: String(n),
              attention: PAY_STATES[state].tone === "warning",
              href: `/app/employer/workforce?pay=${state}` as Route,
            })),
          ],
        },
      ],
      about: { people: staff.length },
    };
  },
});
function countBy<T>(values: readonly T[]) {
  const counts = new Map<T, number>();
  for (const value of values) counts.set(value, (counts.get(value) ?? 0) + 1);
  return counts;
}

export const findPeopleTool = defineTool({
  name: "find_people",
  label: "Looking people up",
  description:
    "Finds people on the workforce list by part of a name, by kind, department, pay state or what their record lacks. The person sees the names; you get references. Use it to turn a name someone typed into a reference, and for requests such as 'show me the employees without a wallet'.",
  input: z.object({
    name: z.string().trim().min(1).max(80).optional().describe("Part of a name, as typed"),
    kind: z
      .enum(["employee", "contractor"])
      .optional()
      .describe("Leave out for everyone, which is one check and not two"),
    department: z.string().trim().min(1).max(80).optional(),
    pay_state: z
      .enum(["ready", "no_wallet", "unapproved", "excluded", "invited", "suspended"])
      .optional(),
    incomplete: z
      .boolean()
      .optional()
      .describe("Only records without a job title, department, staff number or agreed pay"),
  }),
  async run({ name, kind, department, pay_state, incomplete }, context) {
    const staff = await context.records.staff();
    if (department && !staff.some((person) => contains(person.department, department))) {
      throw new ToolProblem("No department here has a name like that.");
    }
    const found = staff.filter(
      (person) =>
        (!name || contains(person.name, name)) &&
        (!kind || person.classification === kind) &&
        (!department || contains(person.department, department)) &&
        (!pay_state || person.payState === pay_state) &&
        (!incomplete || missingDetails(person).length > 0),
    );
    const shown = found.slice(0, SHOWN);
    return {
      data: {
        found: found.length,
        // A few are enough to talk about. The person sees the whole list.
        people: shown.slice(0, 25).map((person) => ({
          person: givePerson(context, person),
          kind: person.classification,
          pay_state: person.payState,
          ...(incomplete ? { missing: missingDetails(person) } : {}),
        })),
      },
      summary: found.length === 0 ? "Nobody matches that." : `${people(found.length)} found.`,
      cards: [
        {
          kind: "people",
          title: "People",
          people: shown.map((person) =>
            personRow(person, incomplete ? `No ${missingDetails(person).join(", ")}` : undefined),
          ),
          more: found.length - shown.length,
          empty: "Nobody matches that.",
        },
      ],
      about: { people: found.length },
    };
  },
});

export const getPayrollChanges = defineTool({
  name: "get_payroll_changes",
  label: "Looking for recent changes",
  description:
    "Whose agreed pay or pay wallet changed in the last days. Use it for 'who has changed payroll information'. It tells what kind of thing changed, never the amount or the address.",
  input: z.object({ days: z.number().int().min(1).max(365).default(30) }),
  async run({ days }, context) {
    const since = new Date(Date.now() - days * DAY).toISOString();
    const [staff, changes] = await Promise.all([
      context.records.staff(),
      context.records.changes(since),
    ]);
    const byId = new Map(staff.map((person) => [person.id, person]));
    const rows = changes.flatMap((change) => {
      const person = byId.get(change.workerId);
      return person ? [{ ...change, person }] : [];
    });
    const pay = rows.filter(({ what }) => what === "pay").length;
    return {
      data: {
        in_the_last_days: days,
        // Someone who may not read pay is not told whether it changed.
        agreed_pay_changed: context.may.readPay ? pay : "not visible to this person",
        pay_wallet_changed: rows.length - pay,
        people: rows.slice(0, 25).map(({ person, what, at }) => ({
          person: givePerson(context, person),
          changed: what === "pay" ? "agreed pay" : "pay wallet",
          on: at.slice(0, 10),
        })),
      },
      summary:
        rows.length === 0
          ? `Nobody's pay wallet${context.may.readPay ? " or agreed pay" : ""} changed in the last ${days} days.`
          : `${count(rows.length, "change")} in the last ${days} days: ${[
              context.may.readPay ? `${pay} of agreed pay` : null,
              `${rows.length - pay} of pay wallets`,
            ]
              .filter(Boolean)
              .join(" and ")}.`,
      cards: [
        {
          kind: "people",
          title: `Changed in the last ${days} days`,
          people: rows.slice(0, SHOWN).map(({ person, what, at }) => ({
            ...personRow(
              person,
              `${what === "pay" ? "Agreed pay" : "Pay wallet"} changed, ${formatDate(at)}`,
            ),
            id: `${person.id}/${what}`,
          })),
          more: Math.max(rows.length - SHOWN, 0),
          empty: "No changes.",
        },
      ],
      about: { changes: rows.length, days },
    };
  },
});

export const getScheduleDetails = defineTool({
  name: "get_schedule_details",
  label: "Reading the schedules",
  description:
    "What the recurring schedules are: how often each pays, its next date, how many people are in it and how many approvals it takes. Give a reference for one, or part of the name someone typed, or nothing for all of them.",
  input: z.object({
    schedule: reference("schedule").optional(),
    name: z.string().trim().min(1).max(80).optional(),
  }),
  async run({ schedule, name }, context) {
    const all = schedule
      ? [await findSchedule(context, schedule)]
      : await context.records.schedules();
    const plans = all.filter((plan) => !name || contains(plan.name, name));
    return {
      data: {
        found: plans.length,
        schedules: plans.slice(0, 20).map((plan) => ({
          schedule: giveSchedule(context, plan),
          state: plan.status,
          frequency: plan.rule.frequency,
          pays: describeRule(plan.rule),
          next_pay_date: plan.nextPayDate,
          people: plan.people,
          approvals_needed: plan.approvals,
        })),
      },
      summary:
        plans.length === 0
          ? "There is no schedule like that."
          : `${count(plans.length, "schedule")} found.`,
      cards: [
        {
          kind: "paydays",
          title: "Schedules",
          days: plans.slice(0, 20).map((plan) => ({
            id: plan.id,
            name: plan.name,
            payDate: plan.nextPayDate ?? "",
            note: `${plan.status === "paused" ? "Paused. " : ""}${frequencyLabel(plan.rule.frequency)}: ${describeRule(plan.rule).toLowerCase()}, ${people(plan.people)}, ${count(plan.approvals, "approval")}`,
            href: scheduleHref(plan.id),
          })),
          empty: "No schedule like that.",
        },
      ],
      about: { schedules: plans.length },
    };
  },
});

/** Why a payment is where it is, and what a person can do about it. None of it is guessed. */
const PAYMENT: Record<PaymentStatus, { why: string; fix: string }> = {
  "awaiting-approval": {
    why: "It has not been approved by enough people yet.",
    fix: "Ask an owner or administrator to look at the run.",
  },
  "awaiting-signature": {
    why: "It is approved, and nobody has signed for it with their wallet yet.",
    fix: "Someone appointed to authorise payments opens the run and signs.",
  },
  ready: {
    why: "It is signed for and was never sent.",
    fix: "Open the run with the treasury wallet connected, and pay.",
  },
  sending: {
    why: "A wallet was asked to send it, and no transaction has come back.",
    fix: "Look in the wallet for a request that is still open. The run page lets you try again.",
  },
  encrypting: { why: "Its amount is being encrypted.", fix: "Wait a moment." },
  confirming: {
    why: "The network has the transaction and has not confirmed it yet.",
    fix: "Wait a minute, then open the run and check again.",
  },
  unchecked: {
    why: "It is on chain. Nobody has compared the encrypted amount with what was owed yet.",
    fix: "Open the run with the treasury wallet and choose to check the amount.",
  },
  paid: { why: "It arrived in full, and the treasury checked it.", fix: "Nothing to do." },
  underfunded: {
    why: "The transaction went through but moved another amount than was owed, which happens when the treasury holds too little.",
    fix: "Add confidential tokens to the treasury, then send this run on again for those not paid.",
  },
  failed: {
    why: "The network refused the transaction, so nothing moved.",
    fix: "Check that the treasury has some tBNB for fees, then send this run on again for those not paid.",
  },
  expired: {
    why: "Its approval ran out before it was paid.",
    fix: "Send the run for approval again.",
  },
  closed: {
    why: "The payment request was rejected or cancelled.",
    fix: "Open the run to see why, and send it again if it should go ahead.",
  },
};

export const getPaymentStatus = defineTool({
  name: "get_payment_status",
  label: "Following the payments",
  description:
    "Where every payment of one pay run stands, why, and what a person can do about it. Without a reference it takes the latest run that was partly paid or failed, or else the latest one with payments. Use it to explain why a run was only partly paid.",
  input: z.object({ run: reference("run").optional() }),
  async run(input, context): Promise<ToolResult> {
    const { records } = context;
    let run;
    if (input.run) run = await findRun(context, input.run);
    else {
      const runs = await records.runs();
      const wanted =
        runs.find(({ status }) => status === "partially_completed" || status === "failed") ??
        runs.find(({ status }) =>
          ["approved", "execution_queued", "processing", "completed"].includes(status),
        );
      run = wanted ? await records.run(wanted.id) : null;
    }
    if (!run) {
      return {
        data: { found: false },
        summary: "No pay run has got as far as a payment yet.",
        about: { payments: 0 },
      };
    }
    const carried = carriedPayments(
      run,
      await records.payments(run.batches.map(({ requestId }) => requestId)),
    );
    const included = run.items.filter(({ excluded }) => excluded === null);
    const rows = included.flatMap((item) => {
      const found = carried.get(item.id);
      return found ? [{ item, status: found.progress.status }] : [];
    });
    const states = countBy(rows.map(({ status }) => status));
    const paid = states.get("paid") ?? 0;
    const state = runDisplay(run).label;
    const code = giveRun(context, run);
    return {
      data: {
        run: code,
        state,
        pay_date: run.payDate,
        people: included.length,
        left_out: run.items.length - included.length,
        payments: [...states].map(([status, n]) => ({
          status,
          people: n,
          why: PAYMENT[status].why,
          what_to_do: PAYMENT[status].fix,
        })),
        not_sent_for_approval_yet: rows.length === 0,
      },
      summary:
        rows.length === 0
          ? `${run.name} has not been sent for approval yet, so there are no payments to follow.`
          : `${run.name}: ${paid} of ${people(rows.length)} paid. ${[...states]
              .filter(([status]) => status !== "paid")
              .map(([status, n]) => `${people(n)}: ${PAYMENT[status].why}`)
              .join(" ")}`.trim(),
      cards: [
        {
          kind: "payments",
          title: `${run.name}: ${state.toLowerCase()}`,
          href: runHref(run.id),
          people: rows
            .sort((a, b) => Number(a.status === "paid") - Number(b.status === "paid"))
            .slice(0, SHOWN)
            .map(({ item, status }) => ({
              id: item.id,
              name: item.name,
              status,
              ...PAYMENT[status],
            })),
        },
      ],
      about: { people: rows.length, paid },
    };
  },
});

export const generatePayrollReport = defineTool({
  name: "generate_payroll_report",
  label: "Adding up what was paid",
  description:
    "Adds up what pay runs have really paid over the last months, by department and by month. The person sees the figures; you get only how many runs, payments and months there were.",
  input: z.object({ months: z.number().int().min(1).max(24).default(6) }),
  async run({ months }, context): Promise<ToolResult> {
    const { records } = context;
    const today = await records.today();
    const [year = 0, month = 1] = today.split("-").map(Number);
    const from = new Date(Date.UTC(year, month - months, 1)).toISOString().slice(0, 10);
    const runs = (await records.paidRuns()).filter(({ payDate }) => payDate >= from);
    const payments = runs.reduce((sum, run) => sum + run.paid, 0);
    const total = runs.reduce((sum, run) => sum + run.employees + run.contractors, 0n);
    const contracted = runs.reduce((sum, run) => sum + run.contractors, 0n);
    const data = {
      from,
      to: today,
      paid_runs: runs.length,
      payments,
      months_with_payments: byMonth(runs).filter((m) => m.employees + m.contractors > 0n).length,
      counts_only: "The figures are on the person's screen and are not shared with you.",
    };
    if (runs.length === 0) {
      return {
        data,
        summary: `No pay run has been paid since ${formatDate(from)}, so there is nothing to add up.`,
        about: { runs: 0 },
      };
    }
    const share = (amount: bigint) => (total === 0n ? 0 : Number((amount * 100n) / total));
    const period = `${formatDate(from)} to ${formatDate(today)}`;
    return {
      data,
      summary: `${count(runs.length, "pay run")} and ${count(payments, "payment")} from ${period}. This counts only payments that arrived in full and were checked.`,
      cards: [
        {
          kind: "report",
          title: "Paid through payroll",
          period,
          runs: runs.length,
          payments,
          total: money(total),
          parts: [
            {
              label: "Employees",
              amount: money(total - contracted),
              share: share(total - contracted),
            },
            { label: "Contractors", amount: money(contracted), share: share(contracted) },
            ...byDepartment(runs)
              .slice(0, 6)
              .map(({ name, amount }) => ({
                label: name ?? "No department",
                amount: money(amount),
                share: share(amount),
              })),
          ],
        },
      ],
      about: { runs: runs.length, payments, months },
    };
  },
});
