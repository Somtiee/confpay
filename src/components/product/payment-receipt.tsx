import { BadgeCheck } from "lucide-react";
import { ConfidentialAmount, type ConfidentialValue } from "./confidential-amount";

/** Proof that a payment reached someone. Everything but the amount can be checked by anyone. */
export function PaymentReceipt({
  value,
  symbol,
  decimals,
  facts,
}: {
  value: ConfidentialValue;
  symbol: string;
  decimals: number;
  facts: readonly { term: string; detail: string; mono?: boolean }[];
}) {
  return (
    <div className="mx-auto max-w-md rounded-lg border bg-raised shadow-raised">
      <div className="flex flex-col items-center px-6 pt-8 pb-7 text-center">
        <span className="flex size-12 items-center justify-center rounded-full bg-success-soft text-success">
          <BadgeCheck aria-hidden className="size-6" />
        </span>
        <p className="mt-4 text-sm text-muted-foreground">Arrived in full</p>
        <ConfidentialAmount
          value={value}
          symbol={symbol}
          decimals={decimals}
          className="mt-1 font-display text-3xl font-semibold tracking-tight"
        />
      </div>
      <dl className="divide-y border-t border-dashed px-6 py-2 text-sm">
        {facts.map(({ term, detail, mono }) => (
          <div key={term} className="flex justify-between gap-4 py-3">
            <dt className="text-muted-foreground">{term}</dt>
            <dd className={mono ? "text-right font-mono text-xs" : "text-right"}>{detail}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
