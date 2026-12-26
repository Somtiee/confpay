import { parseTokenAmount } from "@/lib/token-amount";

/*
 * What a pay run draft adds up to and what stands in its way. Plain functions over plain data: the
 * Payroll Studio, the copilot's draft card and the public demonstrations all check a draft here, so
 * a warning means the same thing everywhere.
 */

export type Payee = {
  id: string;
  name: string;
  detail: string;
  /** Employees and contractors are listed and filtered apart. */
  kind: "employee" | "contractor";
  /** Whether they have chosen the wallet they are paid to. */
  hasWallet: boolean;
};

export type DraftIssue = {
  payeeId: string;
  /** A blocker stops the run; a warning asks a person to look. */
  level: "blocker" | "warning";
  message: string;
};

export type DraftLine = { payee: Payee; amount: bigint | null };

export type DraftReview = {
  lines: DraftLine[];
  total: bigint;
  issues: DraftIssue[];
  ready: boolean;
};

/** `amounts` holds what was typed for each selected payee, by payee ID. */
export function reviewDraft(
  payees: readonly Payee[],
  amounts: ReadonlyMap<string, string>,
  decimals: number,
): DraftReview {
  const issues: DraftIssue[] = [];
  const lines = payees
    .filter(({ id }) => amounts.has(id))
    .map((payee) => {
      const typed = amounts.get(payee.id)!;
      const amount = parseTokenAmount(typed, decimals);
      if (!payee.hasWallet) {
        issues.push({
          payeeId: payee.id,
          level: "blocker",
          message: `${payee.name} has not chosen a wallet to be paid to.`,
        });
      }
      if (amount === null) {
        issues.push({
          payeeId: payee.id,
          level: "blocker",
          message:
            typed.trim() === ""
              ? `${payee.name} needs an amount.`
              : `The amount for ${payee.name} is not one that can be paid.`,
        });
      }
      return { payee, amount };
    });

  return {
    lines,
    total: lines.reduce((sum, { amount }) => sum + (amount ?? 0n), 0n),
    issues,
    ready: lines.length > 0 && issues.every(({ level }) => level !== "blocker"),
  };
}

export type CycleChange =
  | { payeeId: string; kind: "new" }
  /** Paid last time and missing now. */
  | { payeeId: string; kind: "missing"; previous: bigint }
  /** Whole percent, negative when the amount went down. */
  | { payeeId: string; kind: "changed"; percent: number; unusual: boolean };

/** Compares two cycles, person by person. A move of `threshold` percent or more is unusual. */
export function compareCycles(
  current: ReadonlyMap<string, bigint>,
  previous: ReadonlyMap<string, bigint>,
  threshold = 25,
): CycleChange[] {
  const changes: CycleChange[] = [];
  for (const [payeeId, amount] of current) {
    const before = previous.get(payeeId);
    if (before === undefined || before === 0n) {
      changes.push({ payeeId, kind: "new" });
    } else if (before !== amount) {
      // Whole percent, worked out in integers: amounts do not fit in a `number`.
      const percent = Number(((amount - before) * 100n) / before);
      changes.push({
        payeeId,
        kind: "changed",
        percent,
        unusual: Math.abs(percent) >= threshold,
      });
    }
  }
  for (const [payeeId, amount] of previous) {
    if (!current.has(payeeId)) changes.push({ payeeId, kind: "missing", previous: amount });
  }
  return changes;
}
