import { FREQUENCIES, type Frequency } from "@/features/payroll/recurrence";
import { kindLabel, type RunKind } from "@/features/payroll/runs";
import { formatDate } from "@/lib/format-date";

export const frequencyLabel = (frequency: Frequency) =>
  FREQUENCIES.find(({ value }) => value === frequency)!.label;

/** A bonus or a correction is not regular pay, though the run holds it in the same place. */
export const basePayLabel = (kind: RunKind) =>
  kind === "regular" ? "Regular pay" : kindLabel(kind);

/**
 * What a payslip is for, from what the schedule says and nothing more. CONFPAY does not know which
 * days someone worked, so it names the cycle and never a period from one date to another.
 */
export const cycleOf = ({
  kind,
  frequency,
  cycleDate,
}: {
  kind: RunKind;
  frequency: Frequency | null;
  cycleDate: string | null;
}) =>
  frequency && cycleDate
    ? `${frequencyLabel(frequency)}, cycle of ${formatDate(cycleDate)}`
    : kindLabel(kind);
