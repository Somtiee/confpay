import { StatusBadge } from "@/components/ui/status-badge";
import { formatDate } from "@/lib/format-date";
import type { PaydayStage } from "@/server/supabase/database.types";
import { ApprovedAmount } from "./approved-amount";
import type { Payday } from "./queries";
import { kindLabel } from "./runs";

/** Where a payday stands, for the person who is paid. No more than they need to know. */
export const STAGES: Record<
  PaydayStage,
  { label: string; tone: "neutral" | "progress" | "success" | "warning" | "danger"; detail: string }
> = {
  planned: {
    label: "Scheduled",
    tone: "neutral",
    detail: "A date on the schedule. No payment has been prepared for it",
  },
  preparing: {
    label: "Payroll preparing",
    tone: "neutral",
    detail: "The payroll team is working on it",
  },
  approval: {
    label: "Awaiting approval",
    tone: "neutral",
    detail: "It is prepared, and someone has to approve it",
  },
  approved: { label: "Approved", tone: "success", detail: "It waits to be signed and sent" },
  sending: { label: "Processing", tone: "progress", detail: "Your payment is on its way" },
  failed: {
    label: "Failed",
    tone: "danger",
    detail: "It did not go through. Your payroll team can send it again",
  },
  delayed: { label: "Delayed", tone: "warning", detail: "Ask your payroll team" },
  paid: { label: "Completed", tone: "success", detail: "It is in your wallet" },
};

/** Coming paydays, soonest first, then those that have been. */
export const splitPaydays = (paydays: readonly Payday[]) => ({
  ahead: paydays.filter(({ stage }) => stage !== "paid"),
  paid: paydays.filter(({ stage }) => stage === "paid").reverse(),
});

/** In days, from the day it is where the organisation is. */
export function untilPayday({ payDate, today }: Pick<Payday, "payDate" | "today">): string {
  const days = Math.round((Date.parse(payDate) - Date.parse(today)) / 86_400_000);
  if (days === 0) return "today";
  if (days === 1) return "tomorrow";
  if (days === -1) return "yesterday";
  return days > 0 ? `in ${days} days` : `${-days} days ago`;
}

export const paydayKey = ({ itemId, name, payDate }: Payday) => itemId ?? `${name}${payDate}`;
/** Approved or on its way, so there is an amount that somebody signed off. */
export const hasApprovedAmount = ({ itemId, stage }: Payday) =>
  itemId !== null && ["approved", "sending", "failed", "delayed"].includes(stage);

export const PaydayList = ({
  paydays,
  amounts = false,
}: {
  paydays: readonly Payday[];
  /** Offers the approved amount where there is one. */
  amounts?: boolean;
}) => (
  <ul className="divide-y">
    {paydays.map((payday) => {
      const { name, kind, payDate, stage, itemId } = payday;
      return (
        <li key={paydayKey(payday)} className="px-5 py-3.5 text-sm">
          <div className="flex items-center justify-between gap-3">
            <span className="min-w-0">
              <span className="block font-medium">{formatDate(payDate)}</span>
              <span className="block truncate text-xs text-muted-foreground">
                {name}
                {kind === "regular" ? "" : `, ${kindLabel(kind).toLowerCase()}`}
              </span>
            </span>
            <StatusBadge tone={STAGES[stage].tone}>{STAGES[stage].label}</StatusBadge>
          </div>
          {amounts && hasApprovedAmount(payday) ? (
            <ApprovedAmount itemId={itemId!} className="mt-3" />
          ) : null}
        </li>
      );
    })}
  </ul>
);
