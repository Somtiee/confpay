"use client";

import { Download, FileCheck2 } from "lucide-react";
import { payrollToken } from "@/blockchain/network";
import { Button } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { downloadCsv } from "@/lib/csv";
import { formatDateTime } from "@/lib/format-date";
import { formatTokenAmount } from "@/lib/token-amount";
import { currentAttempt, EXECUTION_STATES, tallyOf } from "./execution-state";
import type { Payee } from "./payee";
import { formatFee } from "./readiness-card";

const { symbol, decimals } = payrollToken;

const HEADINGS = [
  "Person",
  "Wallet",
  "Amount",
  "Asset",
  "Status",
  "Transaction",
  "Block",
  "Recorded",
  "Attempts",
];

/** One line a person, for whoever keeps the books. It has amounts, so it stays on this device. */
export const reportRows = (payees: readonly Payee[]): string[][] => [
  HEADINGS,
  ...payees.map(({ item, state, attempts }) => {
    const attempt = currentAttempt(attempts);
    return [
      item.name,
      item.address,
      formatTokenAmount(item.amount, decimals),
      `${symbol} (test)`,
      EXECUTION_STATES[state].label,
      attempt?.hash ?? "",
      String(item.transfer?.blockNumber ?? ""),
      attempt?.confirmedAt ? formatDateTime(attempt.confirmedAt) : "",
      String(attempts.length),
    ];
  }),
];

/** How it ended, once nothing is on its way any more. */
export function CompletionReport({ payees, name }: { payees: readonly Payee[]; name: string }) {
  const all = payees.flatMap(({ attempts }) => attempts);
  const tally = tallyOf(payees.map(({ state }) => state));
  const paid = payees.filter(({ state }) => state === "COMPLETED");
  const amount = paid.reduce((sum, { item }) => sum + item.amount, 0n);
  const sent = all.filter(({ hash }) => hash !== null).length;
  const fees = all.reduce((sum, { fee }) => sum + (fee ?? 0n), 0n);
  const facts = [
    { term: "Paid", value: `${tally.paid} of ${payees.length}` },
    { term: "Amount paid", value: `${formatTokenAmount(amount, decimals)} ${symbol}` },
    { term: "Transactions", value: String(sent) },
    { term: "Attempts that did not pay", value: String(all.length - paid.length) },
    ...(fees > 0n ? [{ term: "Network fees", value: formatFee(fees) }] : []),
  ];
  return (
    <Card>
      <CardHeader
        title={tally.paid === payees.length ? "Finished" : "So far"}
        hint={
          tally.paid === payees.length
            ? "Every payment was matched with the blockchain"
            : `${payees.length - tally.paid} still to be paid`
        }
        action={<FileCheck2 aria-hidden className="size-5 text-muted-foreground" />}
      />
      <dl className="grid grid-cols-2 gap-x-6 gap-y-4 px-5 pt-3 pb-5 text-sm sm:grid-cols-3">
        {facts.map(({ term, value }) => (
          <div key={term}>
            <dt className="text-xs text-muted-foreground">{term}</dt>
            <dd className="mt-0.5 font-semibold tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
      <div className="flex flex-wrap items-center justify-between gap-3 border-t px-5 py-4">
        <p className="min-w-0 flex-1 basis-56 text-xs text-muted-foreground">
          The file holds names and amounts from your records. It is made on this device.
        </p>
        <Button
          variant="outline"
          size="sm"
          onClick={() =>
            downloadCsv(
              `confpay-${name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}.csv`,
              reportRows(payees),
            )
          }
        >
          <Download aria-hidden /> Download the report
        </Button>
      </div>
    </Card>
  );
}
