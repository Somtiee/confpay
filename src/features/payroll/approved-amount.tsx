"use client";

import { Eye, EyeOff } from "lucide-react";
import { payrollToken } from "@/blockchain/network";
import { Button } from "@/components/ui/button";
import { usePayRecord } from "@/features/payments/use-pay-record";
import { formatTokenAmount } from "@/lib/token-amount";

/** What was approved for someone for one payday, before it is paid. Shown when they ask. */
export function ApprovedAmount({ itemId, className }: { itemId: string; className?: string }) {
  const { record, problem, loading, toggle } = usePayRecord({ runItem: itemId });
  return (
    <div className={className}>
      <Button variant="outline" size="sm" disabled={loading} onClick={toggle}>
        {record ? <EyeOff aria-hidden /> : <Eye aria-hidden />}
        {loading ? "One moment…" : record ? "Hide amount" : "Show approved amount"}
      </Button>
      <p role="status" className="text-sm">
        {record ? (
          <span className="mt-2 block">
            <span className="font-semibold tabular-nums">
              {formatTokenAmount(record.total, payrollToken.decimals)} {payrollToken.symbol}
            </span>
            , from the approved payroll record. It is not paid yet.
          </span>
        ) : problem ? (
          <span className="mt-2 block">{problem}</span>
        ) : null}
      </p>
    </div>
  );
}
