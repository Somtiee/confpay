import { ConfidentialAmount, type ConfidentialValue } from "./confidential-amount";
import { PaymentStatusBadge } from "./payment-status";

/** One payment as its recipient sees it. */
export function Payslip({
  period,
  from,
  paidOn,
  reference,
  value,
  symbol,
  decimals,
}: {
  period: string;
  from: string;
  paidOn: string;
  reference: string;
  value: ConfidentialValue;
  symbol: string;
  decimals: number;
}) {
  return (
    <div>
      <div className="flex items-center justify-between gap-3">
        <p className="font-medium">{period}</p>
        <PaymentStatusBadge status="paid" />
      </div>
      <p className="mt-6 text-sm text-muted-foreground">You received</p>
      <ConfidentialAmount
        value={value}
        symbol={symbol}
        decimals={decimals}
        className="mt-1 font-display text-3xl font-semibold tracking-tight"
      />
      <dl className="mt-6 divide-y border-t text-sm">
        {[
          ["From", from],
          ["Paid on", paidOn],
        ].map(([term, detail]) => (
          <div key={term} className="flex justify-between gap-4 py-3">
            <dt className="text-muted-foreground">{term}</dt>
            <dd>{detail}</dd>
          </div>
        ))}
        <div className="flex justify-between gap-4 pt-3">
          <dt className="text-muted-foreground">Transaction</dt>
          <dd className="font-mono text-[0.8125rem]">{reference}</dd>
        </div>
      </dl>
    </div>
  );
}
