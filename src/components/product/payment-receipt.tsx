import { BadgeCheck } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { ConfidentialAmount, type ConfidentialValue } from "./confidential-amount";

/** Proof that a payment reached someone. Everything but the amount can be checked by anyone. */
export function PaymentReceipt({
  title = "Arrived in full",
  value,
  symbol,
  decimals,
  note,
  facts,
  action,
}: {
  /** Leave the default only where the amount has been compared with what was owed. */
  title?: string;
  value: ConfidentialValue;
  symbol: string;
  decimals: number;
  note?: ReactNode;
  facts: readonly { term: string; detail: ReactNode; mono?: boolean }[];
  action?: ReactNode;
}) {
  return (
    <div className="@container mx-auto h-full max-w-md rounded-lg border bg-raised shadow-raised">
      <div className="flex flex-col items-center px-6 pt-8 pb-7 text-center">
        <span className="flex size-12 items-center justify-center rounded-full bg-success-soft text-success">
          <BadgeCheck aria-hidden className="size-6" />
        </span>
        <p className="mt-4 max-w-full truncate text-sm text-muted-foreground">{title}</p>
        <ConfidentialAmount
          value={value}
          symbol={symbol}
          decimals={decimals}
          className="mt-1 font-display text-[clamp(1.25rem,8cqi,1.875rem)] font-semibold tracking-tight"
        />
        {note ? <div className="mt-2">{note}</div> : null}
      </div>
      <dl className="divide-y border-t border-dashed px-6 py-2 text-sm">
        {facts.map(({ term, detail, mono }) => (
          <div key={term} className="flex justify-between gap-4 py-3">
            <dt className="shrink-0 text-muted-foreground">{term}</dt>
            <dd className={cn("min-w-0 text-right", mono && "font-mono text-xs break-all")}>
              {detail}
            </dd>
          </div>
        ))}
      </dl>
      {action ? <div className="px-6 pb-6">{action}</div> : null}
    </div>
  );
}
