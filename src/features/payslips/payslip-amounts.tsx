"use client";

import { Eye, EyeOff } from "lucide-react";
import { payrollToken } from "@/blockchain/network";
import { Ciphertext } from "@/components/product/confidential-amount";
import { Button } from "@/components/ui/button";
import { usePayRecord } from "@/features/payments/use-pay-record";
import type { RunKind } from "@/features/payroll/runs";
import { formatTokenAmount } from "@/lib/token-amount";
import { cn } from "@/lib/utils";
import { basePayLabel } from "./cycle";

const { symbol, decimals } = payrollToken;
const signed = (amount: bigint) =>
  `${amount < 0n ? "−" : ""}${formatTokenAmount(amount < 0n ? -amount : amount, decimals)} ${symbol}`;

/** The sum on a payslip, covered until its owner asks for it. */
export function PayslipAmounts({ payslipId, kind }: { payslipId: string; kind: RunKind }) {
  const { record, problem, loading, toggle } = usePayRecord({ payslip: payslipId });
  const parts = record?.parts;
  const lines = [
    { term: basePayLabel(kind), amount: parts?.base, always: true },
    { term: "Bonus", amount: parts?.bonus, always: false },
    { term: "Adjustment", amount: parts?.adjustment, always: false },
  ].filter(({ amount, always }) =>
    record ? amount !== undefined && (always || amount !== 0n) : always,
  );

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-sans text-sm font-semibold">Amount approved</h2>
        <Button variant="outline" size="sm" disabled={loading} onClick={toggle}>
          {record ? <EyeOff aria-hidden /> : <Eye aria-hidden />}
          {loading ? "One moment…" : record ? "Hide amounts" : "Show amounts"}
        </Button>
      </div>
      <dl className="mt-3 text-sm">
        {[...lines, { term: "Total paid", amount: record?.total }].map(
          ({ term, amount }, index) => {
            const total = index === lines.length;
            return (
              <div
                key={term}
                className={cn(
                  "flex items-baseline justify-between gap-4 py-2.5",
                  total &&
                    "mt-1 border-t-2 border-foreground pt-4 font-display text-lg font-semibold sm:text-xl",
                )}
              >
                <dt className="shrink-0">{term}</dt>
                <dd className="text-right tabular-nums">
                  {amount === undefined ? (
                    <span className="relative inline-block">
                      <span className="sr-only">Hidden</span>
                      <span aria-hidden className="invisible">
                        000.00 {symbol}
                      </span>
                      <Ciphertext />
                    </span>
                  ) : (
                    signed(amount)
                  )}
                </dd>
              </div>
            );
          },
        )}
      </dl>
      <p role="status" className="text-sm">
        {problem ?? (record?.note ? <>Note from the payroll team: {record.note}</> : null)}
      </p>
    </div>
  );
}
