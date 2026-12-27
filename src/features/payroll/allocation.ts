import type { PayState } from "@/server/supabase/database.types";
import { MAX_PAY } from "@/features/workforce/fields";
import { PAY_STATES } from "@/features/workforce/pay-state";
import { parseTokenAmount } from "@/lib/token-amount";
import { compareCycles, type CycleChange } from "./compare";

/*
 * What people in a run get, and what stands in the way of sending it on. Plain functions over plain
 * data: the studio shows their answers while someone types, and the server asks them again before it
 * makes a payment out of a run.
 */

/** In the token's smallest unit. Only an adjustment may be negative. */
export type Allocation = { base: bigint; bonus: bigint; adjustment: bigint };
export const totalOf = ({ base, bonus, adjustment }: Allocation) => base + bonus + adjustment;

/** One person in a run, as typed. */
export type Line = {
  workerId: string;
  name: string;
  detail: string;
  classification: "employee" | "contractor";
  payState: PayState;
  base: string;
  bonus: string;
  adjustment: string;
  /** What the bonus or adjustment is for. */
  note: string;
  /** Why they are left out. Null when they are not. */
  excluded: string | null;
  /** Whether this amount came from the file that is saved together with it. */
  imported?: boolean;
};

const MINUS = /^\s*[-−]\s*/;
/** An optional amount. Empty and zero are nothing at all; null is a mistake. */
function parseOptional(typed: string, decimals: number): bigint | null {
  const value = typed.trim();
  return value === "" || /^0*(\.0*)?$/.test(value) ? 0n : parseTokenAmount(value, decimals);
}

/** What was typed for someone, in base units, or the reason it cannot be paid. */
export function readAllocation(
  line: Pick<Line, "base" | "bonus" | "adjustment" | "note">,
  decimals: number,
): { ok: true; allocation: Allocation } | { ok: false; problem: string } {
  const problem = (text: string) => ({ ok: false, problem: text }) as const;
  const extras = line.bonus.trim() !== "" || line.adjustment.trim() !== "";
  if (line.base.trim() === "" && !extras) return problem("needs an amount");
  const base = parseOptional(line.base, decimals);
  const bonus = parseOptional(line.bonus, decimals);
  const size = parseOptional(line.adjustment.replace(MINUS, ""), decimals);
  if (base === null) return problem("has an amount that cannot be paid");
  if (bonus === null) return problem("has a bonus that cannot be paid");
  if (size === null) return problem("has an adjustment that is not an amount");
  const adjustment = MINUS.test(line.adjustment) ? -size : size;
  if ((bonus !== 0n || adjustment !== 0n) && line.note.trim() === "") {
    return problem(`has ${bonus === 0n ? "an adjustment" : "a bonus"} without a reason`);
  }
  const allocation = { base, bonus, adjustment };
  const total = totalOf(allocation);
  if (total <= 0n) return problem("would be paid nothing");
  if (total > MAX_PAY || base > MAX_PAY || bonus > MAX_PAY || size > MAX_PAY) {
    return problem("has more than one payment can hold");
  }
  return { ok: true, allocation };
}

export type Flag = "pay_changed" | "paid_twice";
const FLAGS: Record<Flag, string> = {
  pay_changed: "has had a change of agreed pay since this amount was set",
  paid_twice: "is in another run like this one, within three days of it",
};

/** What kind of thing it is, for whoever has more to say about it than `message` does. */
export type IssueCode =
  "amount" | "cannot_be_paid" | "no_reason" | Flag | "unusual_change" | "missing_person";
export type RunIssue = {
  code: IssueCode;
  workerId: string;
  name: string;
  /** A blocker keeps the run from being sent on. A warning asks a person to look. */
  level: "blocker" | "warning";
  /** Follows their name. */
  message: string;
};
export type RunReview = {
  total: bigint;
  /** Everyone who is not left out. */
  included: number;
  /** Those of them who could be paid as things are. */
  valid: number;
  withoutWallet: number;
  issues: RunIssue[];
  changes: CycleChange[];
  ready: boolean;
};

/** `previous` holds what each person got last time, or is null when there was no last time. */
export function reviewRun(
  lines: readonly Line[],
  {
    decimals,
    flags = new Map(),
    previous = null,
    names = new Map(),
  }: {
    decimals: number;
    flags?: ReadonlyMap<string, readonly Flag[]>;
    previous?: ReadonlyMap<string, bigint> | null;
    /** For people who were paid last time and are not in this run at all. */
    names?: ReadonlyMap<string, string>;
  },
): RunReview {
  const issues: RunIssue[] = [];
  const included = lines.filter(({ excluded }) => excluded === null);
  const amounts = new Map<string, bigint>();
  let valid = 0;
  for (const line of included) {
    const add = (code: IssueCode, level: RunIssue["level"], message: string) =>
      issues.push({ code, workerId: line.workerId, name: line.name, level, message });
    const read = readAllocation(line, decimals);
    if (read.ok) amounts.set(line.workerId, totalOf(read.allocation));
    else add("amount", "blocker", read.problem);
    const { reason } = PAY_STATES[line.payState];
    if (reason) add("cannot_be_paid", "blocker", reason);
    if (read.ok && !reason) valid++;
    for (const flag of flags.get(line.workerId) ?? []) add(flag, "warning", FLAGS[flag]);
  }

  for (const { workerId, name, excluded } of lines) {
    if (excluded?.trim() === "") {
      issues.push({
        code: "no_reason",
        workerId,
        name,
        level: "blocker",
        message: "is left out without a reason",
      });
    }
  }

  const changes = previous ? compareCycles(amounts, previous) : [];
  const nameOf = new Map(lines.map(({ workerId, name }) => [workerId, name]));
  for (const change of changes) {
    const line = nameOf.get(change.workerId);
    const name = line ?? names.get(change.workerId) ?? "Someone";
    const add = (code: IssueCode, message: string) =>
      issues.push({ code, workerId: change.workerId, name, level: "warning", message });
    if (change.kind === "changed" && change.unusual) {
      add(
        "unusual_change",
        `gets ${Math.abs(change.percent)}% ${change.percent > 0 ? "more" : "less"} than last time`,
      );
    }
    // Someone left out on purpose has a reason on record already.
    if (change.kind === "missing" && !line) {
      add("missing_person", "was paid last time and is not in this run");
    }
  }

  return {
    total: [...amounts.values()].reduce((sum, amount) => sum + amount, 0n),
    included: included.length,
    valid,
    withoutWallet: included.filter(({ payState }) => payState === "no_wallet").length,
    issues,
    changes,
    ready: included.length > 0 && issues.every(({ level }) => level !== "blocker"),
  };
}

/** How often a year a rule pays, as a fraction, so that agreed pay can be divided exactly. */
export function cyclesPerYear(rule: {
  frequency: string;
  every: number;
  everyUnit: "day" | "month";
}): [bigint, bigint] {
  switch (rule.frequency) {
    case "weekly":
      return [52n, 1n];
    case "fortnightly":
      return [26n, 1n];
    case "twice_monthly":
      return [24n, 1n];
    case "custom":
      return [rule.everyUnit === "day" ? 365n : 12n, BigInt(rule.every)];
    default:
      return [12n, 1n];
  }
}

/** What agreed pay comes to for one cycle, to the nearest cent. Null when it is by the hour. */
export function payPerCycle(
  { amount, unit }: { amount: bigint; unit: string },
  [cycles, years]: readonly [bigint, bigint],
  decimals: number,
): bigint | null {
  if (unit === "run") return amount;
  if (unit === "hour") return null;
  const yearly = unit === "month" ? amount * 12n : amount;
  const cent = 10n ** BigInt(decimals - 2);
  const divisor = cycles * cent;
  return ((yearly * years * 2n + divisor) / (divisor * 2n)) * cent;
}
