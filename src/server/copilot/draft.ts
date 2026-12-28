import "server-only";
import { createHash } from "node:crypto";
import { z } from "zod";
import { payrollToken } from "@/blockchain/network";
import type { Card, ChangeRow, DraftLine, Finding } from "@/features/copilot/cards";
import {
  fromReview,
  headcountChange,
  paidTwice,
  payChanged,
  sortFindings,
} from "@/features/copilot/findings";
import {
  type Line,
  readAllocation,
  type RunReview,
  reviewRun,
  totalOf,
} from "@/features/payroll/allocation";
import { newLine, typed } from "@/features/payroll/lines";
import { type Candidate, type Plan } from "@/features/payroll/queries";
import { describeRule } from "@/features/payroll/recurrence";
import { runSchema } from "@/features/payroll/schema";
import { type RunKind } from "@/features/payroll/runs";
import type { PayState } from "@/server/supabase/database.types";
import { formatDate } from "@/lib/format-date";
import { formatTokenAmount } from "@/lib/token-amount";
import type { Records } from "./records";
import type { ToolContext } from "./tool";

const { decimals, symbol } = payrollToken;
export const money = (amount: bigint) => `${formatTokenAmount(amount, decimals)} ${symbol}`;

/** What a confirmed proposal does. It is kept encrypted until then, and checked again on the way. */
export const draftSchema = z.discriminatedUnion("type", [
  /** The next cycle of a schedule, prepared by the payroll service itself. */
  z.object({ type: z.literal("cycle"), planId: z.uuid(), fingerprint: z.string() }),
  /** A run of its own. */
  z.object({
    type: z.literal("run"),
    kind: z.enum(["one_time", "contractor", "bonus", "off_cycle"]),
    ...runSchema.shape,
  }),
  /** Something to tell the people who are paid here. */
  z.object({
    type: z.literal("announcement"),
    title: z.string(),
    body: z.string(),
    audience: z.enum(["everyone", "employee", "contractor"]),
    byEmail: z.boolean(),
  }),
  /** Words for every invitation that is emailed. */
  z.object({ type: z.literal("note"), body: z.string() }),
]);
export type Draft = z.infer<typeof draftSchema>;
export type RunDraft = Extract<Draft, { type: "cycle" | "run" }>;
export type MessageDraft = Exclude<Draft, RunDraft>;
export const isMessage = (draft: Draft): draft is MessageDraft =>
  draft.type === "announcement" || draft.type === "note";

/** Why prepare_cycle() in the database leaves someone out. */
const LEFT_OUT: Partial<Record<PayState, string>> = {
  invited: "Had not joined yet",
  suspended: "Was suspended",
  excluded: "Is left out of payroll",
};

export type Previous = Awaited<ReturnType<Records["previousOf"]>>;

/** What the next cycle of a schedule would hold, before anything is prepared. */
export async function cycleAhead(records: Records, plan: Plan) {
  const [detail, upcoming, staff] = await Promise.all([
    records.schedule(plan.id),
    records.upcoming(),
    records.staff(),
  ]);
  const next = upcoming.find(({ planId }) => planId === plan.id);
  if (!detail || !next) return null;
  const people = new Map(staff.map((person) => [person.id, person]));
  const lines = detail.members.flatMap(({ workerId, base }): Line[] => {
    const person = people.get(workerId);
    if (!person) return [];
    return [
      {
        ...newLine(person, base === null ? "" : typed(base)),
        excluded: LEFT_OUT[person.payState] ?? null,
      },
    ];
  });
  const previous = await records.previousOf(plan.id, next.payDate);
  // The database compares the same two times once the cycle is a run.
  const setAt = new Map(detail.members.map((member) => [member.workerId, member.setAt]));
  const changes = await records.changes([...setAt.values()].sort()[0] ?? next.payDate);
  return {
    plan,
    payDate: next.payDate,
    cutoffDate: next.cutoffDate,
    lines,
    previous,
    payChanged: new Set(
      changes.flatMap(({ workerId, what, at }) => {
        const set = setAt.get(workerId);
        return what === "pay" && set && Date.parse(at) > Date.parse(set) ? [workerId] : [];
      }),
    ),
    unreadable: detail.unreadable,
    /** Changes when anything does that a person looked at before they confirmed. */
    fingerprint: createHash("sha256")
      .update(
        JSON.stringify([
          next.payDate,
          lines.map(({ workerId, base, excluded }) => [workerId, base, excluded]).sort(),
        ]),
      )
      .digest("hex"),
  };
}
export type CycleAhead = NonNullable<Awaited<ReturnType<typeof cycleAhead>>>;

/** Runs the payroll checks over a list of people, and says what they found in words. */
export async function inspect(
  { records, may }: Pick<ToolContext, "records" | "may">,
  {
    kind,
    payDate,
    lines,
    previous: last,
    payChanged: changed,
  }: {
    kind: RunKind;
    payDate: string;
    lines: readonly Line[];
    previous: Previous;
    /** Whose agreed pay moved after their amount here was set. */
    payChanged?: ReadonlySet<string> | undefined;
  },
): Promise<{ review: RunReview; findings: Finding[] }> {
  // To someone who may not read pay every amount looks empty, which says nothing about the run.
  const previous = may.readPay ? last : null;
  const review = reviewRun(lines, {
    decimals,
    previous: previous && new Map(previous.people.map((row) => [row.workerId, row.amount])),
    names: new Map(previous?.people.map(({ workerId, name }) => [workerId, name])),
  });
  const taken = await records.clashes(kind, payDate);
  const twice = lines.filter(({ workerId, excluded }) => excluded === null && taken.has(workerId));
  const jump = previous && headcountChange(review.included, previous.people.length);
  return {
    review,
    findings: sortFindings([
      ...fromReview(
        may.readPay ? review.issues : review.issues.filter(({ code }) => code !== "amount"),
        new Map(lines.map((line) => [line.workerId, line.payState])),
      ),
      ...paidTwice(twice.map(({ workerId, name }) => ({ id: workerId, name }))),
      ...(jump ? [jump] : []),
      ...payChanged(
        may.readPay
          ? lines.filter(({ workerId, excluded }) => excluded === null && changed?.has(workerId))
          : [],
      ),
    ]),
  };
}

/** Each difference with last time. Amounts only for those who may read pay, which is why it asks. */
export function changeRows(
  lines: readonly Line[],
  review: RunReview,
  previous: NonNullable<Previous>,
): ChangeRow[] {
  const before = new Map(previous.people.map((row) => [row.workerId, row]));
  const now = new Map(lines.map((line) => [line.workerId, line]));
  return review.changes
    .map((change): ChangeRow => {
      const line = now.get(change.workerId);
      const read = line && line.excluded === null ? readAllocation(line, decimals) : null;
      const was = before.get(change.workerId);
      return {
        id: change.workerId,
        name: line?.name ?? was?.name ?? "Someone",
        change: change.kind,
        before: was ? money(was.amount) : null,
        now: read?.ok ? money(totalOf(read.allocation)) : null,
        percent: change.kind === "changed" ? change.percent : null,
        unusual: change.kind !== "changed" || change.unusual,
      };
    })
    .sort((a, b) => Number(b.unusual) - Number(a.unusual));
}

export function draftCard(
  id: string,
  {
    name,
    payDate,
    reading,
    lines,
    review,
    findings,
    plan,
  }: {
    name: string;
    payDate: string;
    reading: string[];
    lines: readonly Line[];
    review: RunReview;
    findings: Finding[];
    plan?: Plan;
  },
): Card {
  return {
    kind: "draft",
    id,
    name,
    payDate,
    reading,
    lines: lines.map((line): DraftLine => {
      const read = readAllocation(line, decimals);
      return {
        id: line.workerId,
        name: line.name,
        detail: line.detail,
        amount: read.ok ? money(totalOf(read.allocation)) : null,
        note: line.note,
        excluded: line.excluded,
      };
    }),
    total: money(review.total),
    included: review.included,
    findings,
    schedule: plan ? describeRule(plan.rule) : null,
  };
}

/** Someone for a run of its own. Whoever cannot be paid is left out, with the reason in the open. */
export function lineFor(person: Candidate, base: string, note: string): Line {
  const reasons: Record<Exclude<PayState, "ready">, string> = {
    no_wallet: "Has not chosen a pay wallet",
    unapproved: "Has a pay wallet that is not approved yet",
    excluded: "Is left out of payroll",
    invited: "Had not joined yet",
    suspended: "Was suspended",
    ended: "Has left",
  };
  return {
    ...newLine(person, base),
    note,
    excluded: person.payState === "ready" ? null : reasons[person.payState],
  };
}

export const cycleName = (plan: Plan, payDate: string) => `${plan.name}, ${formatDate(payDate)}`;
