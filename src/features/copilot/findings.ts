import type { Route } from "next";
import type { IssueCode, RunIssue } from "@/features/payroll/allocation";
import type { RowIssue } from "@/features/payroll/import";
import type { Candidate, Plan } from "@/features/payroll/queries";
import { PAY_STATES } from "@/features/workforce/pay-state";
import type { PayFrequency, PayState, WorkerStatus } from "@/server/supabase/database.types";
import type { Finding } from "./cards";

/*
 * What is wrong or odd in the records, in words that say what, why it matters and what to do. Every
 * answer comes from a rule in here or in the payroll checks. No model has a part in it.
 */

export const personHref = (id: string) => `/app/employer/workforce/${id}` as Route;
export const runHref = (id: string) => `/app/employer/payroll/${id}` as Route;
export const scheduleHref = (id: string) => `/app/employer/schedules/${id}` as Route;

const STATE_FIX: Record<Exclude<PayState, "ready">, { why: string; fix: string }> = {
  no_wallet: {
    why: "There is nowhere to send their pay.",
    fix: "Ask them to choose a pay wallet in their own portal. Nobody can do it for them.",
  },
  unapproved: {
    why: "Your settings ask for a check before a new wallet is paid.",
    fix: "Open their record and approve the wallet, once you know it is theirs.",
  },
  excluded: {
    why: "Someone on your team switched payroll off for them.",
    fix: "Switch it on in their record if they should be paid.",
  },
  invited: {
    why: "Only people who accepted their invitation can be paid.",
    fix: "Remind them, or send their invitation again.",
  },
  suspended: {
    why: "Suspended people are not paid.",
    fix: "Make them active again, or leave them out with a reason.",
  },
  ended: {
    why: "Their employment has ended.",
    fix: "Leave them out. Pay anything still owed as a one-time payout before they leave.",
  },
};

const ISSUES: Record<Exclude<IssueCode, "cannot_be_paid">, { why: string; fix: string }> = {
  amount: {
    why: "A payment needs an exact amount above zero, within what one payment can hold.",
    fix: "Enter the amount in Payroll Studio.",
  },
  no_reason: {
    why: "Leaving someone out stays on record, with a reason.",
    fix: "Write down why they are left out.",
  },
  pay_changed: {
    why: "The amount here may be from before the change.",
    fix: "Compare it with their agreed pay, and enter it again if it is out of date.",
  },
  paid_twice: {
    why: "They could be paid twice for the same work.",
    fix: "Open the other run. Leave them out of one of the two if it is the same pay.",
  },
  unusual_change: {
    why: "A change of 25% or more is often right, and sometimes a typing mistake.",
    fix: "Check the amount with whoever agreed it.",
  },
  missing_person: {
    why: "They may have been forgotten, or their work may have ended.",
    fix: "Add them if they should be paid.",
  },
};

const sentence = (text: string) => text[0]!.toUpperCase() + text.slice(1);

/** What the payroll checks found, explained. */
export function fromReview(
  issues: readonly RunIssue[],
  stateOf: ReadonlyMap<string, PayState>,
): Finding[] {
  return issues.map(({ code, workerId, name, level, message }) => {
    const state = stateOf.get(workerId);
    const { why, fix } =
      code === "cannot_be_paid"
        ? STATE_FIX[state && state !== "ready" ? state : "excluded"]
        : ISSUES[code];
    return {
      code: code === "cannot_be_paid" ? (state ?? code) : code,
      level: level === "blocker" ? "error" : "look",
      who: name,
      href: personHref(workerId),
      what: sentence(message),
      why,
      fix,
    };
  });
}

/** A quarter more or fewer people than last time, and more than one of them. */
export function headcountChange(now: number, before: number): Finding | null {
  const difference = Math.abs(now - before);
  if (difference < 2 || difference * 4 < before) return null;
  return {
    code: "headcount",
    level: "look",
    what: `${now} people now, ${before} last time`,
    why: "A jump in how many are paid can mean that people were added or dropped by mistake.",
    fix: "Go through who is new and who is missing below.",
  };
}

/** Someone on the workforce list who has not left. */
export type StaffRecord = Candidate & {
  status: Exclude<WorkerStatus, "ended">;
  jobTitle: string | null;
  department: string | null;
  payFrequency: PayFrequency | null;
  /** Where they are paid, when they chose it. */
  payout: string | null;
  /** Null when the reader may not know whether pay is recorded. */
  payRecorded: boolean | null;
};
type Schedule = Pick<Plan, "name" | "status" | "rule" | "memberIds">;

/** What keeps one person from being paid, as a finding. Null when nothing does. */
export function blockerOf({ id, name, payState }: Pick<StaffRecord, "id" | "name" | "payState">) {
  if (payState === "ready") return null;
  return {
    code: payState,
    level: "error",
    who: name,
    href: personHref(id),
    what: sentence(PAY_STATES[payState].reason!),
    ...STATE_FIX[payState],
  } satisfies Finding;
}

/** What is missing from someone's record, besides what already keeps them from being paid. */
export function missingDetails(person: StaffRecord): string[] {
  return [
    person.jobTitle === null && "job title",
    person.department === null && "department",
    person.staffNumber === null && "staff number",
    person.payRecorded === false && "agreed pay",
  ].filter((what) => what !== false);
}

/** Records that look like the same person, or that send two people's pay to one place. */
export function duplicates(people: readonly StaffRecord[]): Finding[] {
  const groups = (key: (person: StaffRecord) => string | null | undefined) => {
    const found = new Map<string, StaffRecord[]>();
    for (const person of people) {
      const value = key(person)?.trim().toLowerCase().replace(/\s+/g, " ");
      if (value) found.set(value, [...(found.get(value) ?? []), person]);
    }
    return [...found.values()].filter((group) => group.length > 1);
  };
  const named = (group: readonly StaffRecord[]) => group.map(({ name }) => name).join(" and ");
  return [
    ...groups(({ payout }) => payout).map((group): Finding => ({
      code: "same_wallet",
      level: "look",
      who: named(group),
      href: personHref(group[1]!.id),
      what: "Are paid to the same wallet",
      why: "Pay for several people would arrive in one place. It may be one person with two records.",
      fix: "Ask them. If it is one person, keep one record.",
    })),
    ...groups(({ name }) => name).map((group): Finding => ({
      code: "same_name",
      level: "look",
      who: group[0]!.name,
      href: personHref(group[1]!.id),
      what: `Is the name on ${group.length} records`,
      why: "Two people can share a name, but it may be one person added twice.",
      fix: "Compare their staff numbers and wallets.",
    })),
    ...groups(({ email }) => email).map((group): Finding => ({
      code: "same_email",
      level: "look",
      who: named(group),
      href: personHref(group[1]!.id),
      what: "Have the same contact email",
      why: "It may be one person added twice, or a mistake in one of the records.",
      fix: "Correct the email, or keep one record.",
    })),
  ];
}

const REGULAR = new Set(["weekly", "fortnightly", "twice_monthly", "monthly"]);

/** People who fall outside every schedule, are in two, or are in one that does not suit them. */
export function scheduleProblems(
  people: readonly StaffRecord[],
  schedules: readonly Schedule[],
): Finding[] {
  const active = schedules.filter(({ status }) => status === "active");
  if (active.length === 0) return [];
  return people
    .filter(({ status, payState }) => status === "active" && payState !== "excluded")
    .flatMap((person): Finding[] => {
      const own = active.filter(({ memberIds }) => memberIds.includes(person.id));
      const about = { who: person.name, href: personHref(person.id), level: "look" as const };
      if (own.length === 0) {
        return [
          {
            ...about,
            code: "no_schedule",
            what: "Is active and in no schedule",
            why: "No run is prepared for them by itself.",
            fix: "Add them to a schedule, or pay them with a run of their own.",
          },
        ];
      }
      if (own.length > 1) {
        return [
          {
            ...about,
            code: "two_schedules",
            what: `Is in ${own.length} schedules: ${own.map(({ name }) => name).join(", ")}`,
            why: "Each of them prepares pay for this person.",
            fix: "Check that this is meant. If not, take them out of one.",
          },
        ];
      }
      const [schedule] = own;
      if (
        person.payFrequency !== null &&
        REGULAR.has(schedule!.rule.frequency) &&
        person.payFrequency !== schedule!.rule.frequency
      ) {
        return [
          {
            ...about,
            code: "other_cycle",
            what: `Their record says another pay cycle than ${schedule!.name}`,
            why: "They would be paid more or less often than was agreed.",
            fix: "Correct their record, or move them to a schedule with their cycle.",
          },
        ];
      }
      return [];
    });
}

const ROW_ISSUES: Record<RowIssue["code"], { why: string; fix: string }> = {
  nobody: {
    why: "We only pay people who are in your workforce, and never guess who is meant.",
    fix: "Use their staff number or their sign-in wallet, or add them to your workforce first.",
  },
  twice: {
    why: "The same person would be paid twice.",
    fix: "Keep one row, with the whole amount.",
  },
  other_wallet: {
    why: "A wallet in a file is never used to pay. A different one can mean the wrong person.",
    fix: "Check with them which is right. Remove the wallet from the file, or correct the record.",
  },
  cannot_be_paid: {
    why: "Something in their record stands in the way of paying them.",
    fix: "Open their record in Workforce to see what is missing.",
  },
  asset: {
    why: "CONFPAY pays with one token, and does not exchange others for it.",
    fix: "Convert the amount and change the asset.",
  },
  amount: {
    why: "Amounts have to be exact. A comma can mean two things, so it is not accepted as a point.",
    fix: "Write it like 1250.50, with a reason beside every bonus or adjustment.",
  },
};

export const fromRow = (row: number, who: string, { code, level, message }: RowIssue): Finding => ({
  code,
  level: level === "problem" ? "error" : "look",
  who: `Row ${row}${who ? `, ${who}` : ""}`,
  what: message,
  ...ROW_ISSUES[code],
});

/** People who already are in another run of this kind, within three days of it. */
export const paidTwice = (people: readonly { id: string; name: string }[]): Finding[] =>
  people.map(({ id, name }) => ({
    code: "paid_twice",
    level: "look",
    who: name,
    href: personHref(id),
    what: "Is in another run like this one, within three days of it",
    ...ISSUES.paid_twice,
  }));

export const payChanged = (people: readonly { workerId: string; name: string }[]): Finding[] =>
  people.map(({ workerId, name }) => ({
    code: "pay_changed",
    level: "look",
    who: name,
    href: personHref(workerId),
    what: "Has had a change of agreed pay since this amount was set",
    ...ISSUES.pay_changed,
  }));

/** For the model: what was found and how often, and nothing about who or how much. */
export function tally(findings: readonly Finding[]) {
  const counts = new Map<string, { code: string; level: string; count: number; advice: string }>();
  for (const { code, level, fix } of findings) {
    const known = counts.get(code);
    if (known) known.count++;
    else {
      counts.set(code, {
        code,
        level: level === "error" ? "confirmed_problem" : "unusual_needs_a_look",
        count: 1,
        advice: fix,
      });
    }
  }
  return [...counts.values()];
}

/** Problems first, and what is most often wrong before the rest. */
export const sortFindings = (findings: readonly Finding[]) =>
  [...findings].sort((a, b) => (a.level === b.level ? 0 : a.level === "error" ? -1 : 1));
