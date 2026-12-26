"use client";

import { Download, RotateCcw } from "lucide-react";
import type { ComponentProps } from "react";
import { Button } from "@/components/ui/button";
import { downloadCsv } from "@/lib/csv";
import { formatTokenAmount } from "@/lib/token-amount";
import { PayrollStudio } from "./payroll-studio";

/** The studio with an organisation's own people. A finished draft can be kept, but not sent yet. */
export function PayrollPlanner(props: Omit<ComponentProps<typeof PayrollStudio>, "finish">) {
  const { symbol, decimals } = props;
  return (
    <PayrollStudio
      {...props}
      finish={({ lines }, restart) => (
        <div className="space-y-4">
          <p className="text-sm text-muted-foreground">
            This draft adds up. It lives in this tab only: sending it for approval is not built yet,
            and nobody has been asked for anything.
          </p>
          <div className="flex flex-wrap gap-2">
            <Button
              variant="accent"
              onClick={() =>
                downloadCsv("payroll-draft.csv", [
                  ["Name", "Wallet", `Amount (${symbol})`],
                  ...lines.map(({ payee, amount }) => [
                    payee.name,
                    payee.detail,
                    formatTokenAmount(amount ?? 0n, decimals).replaceAll(",", ""),
                  ]),
                ])
              }
            >
              <Download aria-hidden /> Download the draft
            </Button>
            <Button variant="outline" onClick={restart}>
              <RotateCcw aria-hidden /> Start over
            </Button>
          </div>
        </div>
      )}
    />
  );
}
