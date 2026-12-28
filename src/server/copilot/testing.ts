import type { StaffRecord } from "@/features/copilot/findings";
import type { PayRun, Plan, RunSummary } from "@/features/payroll/queries";
import type { Rule } from "@/features/payroll/recurrence";
import type { RecordChange, Records } from "./records";
import { References } from "./references";
import type { ToolContext } from "./tool";
import type { Recorder } from "./run-tool";

/* Invented records for tests. Nothing in the application imports this file. */

export const TODAY = "2027-01-10";
export const PAYDAY = "2027-01-29";
export const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
export const wallet = (n: number) => `0x${String(n).padStart(40, "a")}`;
export const units = (amount: number) => BigInt(Math.round(amount * 1_000_000));

const RULE: Rule = {
  frequency: "monthly",
  startsOn: "2026-01-01",
  every: 10,
  everyUnit: "day",
  firstDay: 15,
  secondDay: 31,
  monthRule: "last_working_day",
  monthDay: 28,
  monthWeek: 5,
  monthWeekday: 5,
  rolls: "before",
  cutoffDays: 3,
};

export const person = (
  n: number,
  name: string,
  changes: Partial<StaffRecord> = {},
): StaffRecord => ({
  id: id(n),
  name,
  detail: "Editor, Studio Oslo",
  classification: "contractor",
  status: "active",
  payState: "ready",
  jobTitle: "Editor",
  department: "Studio Oslo",
  staffNumber: `S-${n}`,
  email: `person${n}@studio.example`,
  wallet: wallet(n),
  payFrequency: null,
  payout: wallet(n + 500),
  payRecorded: true,
  ...changes,
});

export const plan = (
  n: number,
  name: string,
  members: number[],
  changes: Partial<Plan> = {},
): Plan => ({
  id: id(n),
  name,
  status: "active",
  rule: RULE,
  ownerId: null,
  approvals: 1,
  separateApprover: false,
  people: members.length,
  memberIds: members.map(id),
  nextPayDate: PAYDAY,
  nextRunAt: null,
  ...changes,
});

export const run = (n: number, name: string, changes: Partial<RunSummary> = {}): RunSummary => ({
  id: id(n),
  name,
  kind: "regular",
  status: "review_required",
  submittedAt: null,
  payDate: PAYDAY,
  late: false,
  planId: null,
  people: 2,
  createdAt: "2027-01-01T00:00:00Z",
  ...changes,
});

type World = {
  staff?: StaffRecord[];
  plans?: Plan[];
  /** What everyone gets by default, in whole tokens, by person. */
  pay?: Record<number, number | null>;
  previous?: { workerId: string; name: string; amount: bigint }[] | null;
  runs?: RunSummary[];
  run?: PayRun;
  clashes?: number[];
  changes?: RecordChange[];
  prepare?: boolean;
  readPay?: boolean;
  write?: boolean;
  manage?: boolean;
  file?: string;
  said?: string;
};

export function contextOf({
  staff = [],
  plans = [],
  pay = {},
  previous = null,
  runs = [],
  run: opened,
  clashes = [],
  changes = [],
  prepare = true,
  readPay = true,
  write = true,
  manage = true,
  file,
  said = "",
}: World = {}): ToolContext {
  const byId = new Map(plans.map((one) => [one.id, one]));
  const amountOf = (workerId: string) => pay[Number(workerId.slice(-12))] ?? null;
  const records: Records = {
    staff: async () => staff,
    today: async () => TODAY,
    schedules: async () => plans,
    schedule: async (planId) => {
      const found = byId.get(planId);
      return found
        ? {
            ...found,
            members: found.memberIds.map((workerId) => {
              const amount = amountOf(workerId);
              return {
                workerId,
                setAt: "2027-01-01T00:00:00Z",
                base: amount === null ? null : units(amount),
              };
            }),
            unreadable: false,
          }
        : null;
    },
    upcoming: async () =>
      plans
        .filter(({ status }) => status === "active")
        .map(({ id: planId }) => ({
          planId,
          payDate: PAYDAY,
          cutoffDate: "2027-01-26",
          runAt: "2027-01-26T00:00:00Z",
        })),
    runs: async () => runs,
    run: async (runId) => (opened?.id === runId ? opened : null),
    previousOf: async () => previous && { id: id(900), name: "December pay", people: previous },
    readiness: async () => ({ checks: [] }) as unknown as Awaited<ReturnType<Records["readiness"]>>,
    reach: async () => ({
      everyone: { people: 3, byEmail: 2 },
      employee: { people: 1, byEmail: 1 },
      contractor: { people: 2, byEmail: 1 },
    }),
    paidRuns: async () => [],
    clashes: async () => new Set(clashes.map(id)),
    changes: async () => changes,
    agreedPay: async (ids) =>
      new Map(
        ids.map((workerId) => {
          const amount = amountOf(workerId);
          return [workerId, amount === null ? null : { amount: units(amount), unit: "month" }];
        }),
      ),
    payments: async () => [],
  };
  return {
    organisationId: id(1000),
    may: { prepare, readPay, write, manage },
    records,
    references: new References("conversation"),
    file: file === undefined ? null : { name: "january.csv", text: file },
    said,
  };
}

/** Remembers what would have been written down. */
export function recorder() {
  const entries: Parameters<Recorder>[0][] = [];
  const record: Recorder = async (entry) => {
    entries.push(entry);
    return `action-${entries.length}`;
  };
  return { entries, record };
}
