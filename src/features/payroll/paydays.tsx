import { StatusBadge } from "@/components/ui/status-badge";
import { formatDate } from "@/lib/format-date";
import type { Payday } from "./queries";
import { kindLabel } from "./runs";

/** Where a payday stands, for the person who is paid. No more than they need to know. */
export const STAGES: Record<
  Payday["stage"],
  { label: string; tone: "neutral" | "progress" | "success" | "warning"; detail: string }
> = {
  planned: { label: "Planned", tone: "neutral", detail: "On the schedule" },
  preparing: { label: "Being prepared", tone: "progress", detail: "The payroll team is on it" },
  approved: { label: "Approved", tone: "neutral", detail: "It waits to be signed and sent" },
  sending: { label: "On its way", tone: "progress", detail: "Payments are going out" },
  delayed: { label: "Delayed", tone: "warning", detail: "Ask your payroll team" },
  paid: { label: "Paid", tone: "success", detail: "In your wallet" },
};

/** Coming paydays, soonest first, then those that have been. */
export const splitPaydays = (paydays: readonly Payday[]) => ({
  ahead: paydays.filter(({ stage }) => stage !== "paid"),
  paid: paydays.filter(({ stage }) => stage === "paid").reverse(),
});

export const PaydayList = ({ paydays }: { paydays: readonly Payday[] }) => (
  <ul className="divide-y">
    {paydays.map(({ id, name, kind, payDate, stage }) => (
      <li
        key={id ?? `${name}${payDate}`}
        className="flex items-center justify-between gap-3 px-5 py-3.5 text-sm"
      >
        <span className="min-w-0">
          <span className="block font-medium">{formatDate(payDate)}</span>
          <span className="block truncate text-xs text-muted-foreground">
            {name}
            {kind === "regular" ? "" : `, ${kindLabel(kind).toLowerCase()}`}
          </span>
        </span>
        <StatusBadge tone={STAGES[stage].tone}>{STAGES[stage].label}</StatusBadge>
      </li>
    ))}
  </ul>
);
