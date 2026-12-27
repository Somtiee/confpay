"use client";

import { CircleCheck, Eye, EyeOff, LockKeyhole, ScrollText, TriangleAlert } from "lucide-react";
import { useState } from "react";
import { payrollToken } from "@/blockchain/network";
import { ConfidentialAmount } from "@/components/product/confidential-amount";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { type Access, AccessState } from "@/features/money/access-state";
import { useHideWhenAway } from "@/features/money/use-hide-when-away";
import { formatTokenAmount } from "@/lib/token-amount";
import type { ReceivedPayment } from "./queries";
import { arrivedEmpty, NothingArrived, OpenAmounts, useAmounts } from "./received-payments";
import { usePayRecord } from "./use-pay-record";

const { symbol, decimals } = payrollToken;

/**
 * What one payment was, from its two sources, which are never mixed up: the encrypted amount on the
 * blockchain, opened by the reader's own wallet, and what the employer wrote down.
 */
export function PaymentAmount({
  payment,
  employer,
}: {
  payment: ReceivedPayment;
  employer: string;
}) {
  const [open, setOpen] = useState(false);
  useHideWhenAway(open, () => setOpen(false));
  const { values, problem } = useAmounts([payment], open);
  const value = values[0]!;
  const { record, problem: recordProblem, loading, toggle } = usePayRecord({ payment: payment.id });

  const state: Access =
    problem || value.status === "denied"
      ? "unavailable"
      : value.status === "revealed"
        ? "available"
        : value.status === "decrypting"
          ? "decrypting"
          : "encrypted";
  const both = value.status === "revealed" && record !== null;
  const same = both && value.amount === record.total;

  return (
    <div className="grid gap-4 *:min-w-0 md:grid-cols-2">
      <section className="panel p-5 sm:p-6">
        <h2 className="flex items-center gap-2 font-sans text-sm font-semibold">
          <LockKeyhole aria-hidden className="size-4 text-accent-text" /> On the blockchain
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">Encrypted. Your wallet opens it here.</p>
        {payment.encryptedAmount ? (
          <>
            <ConfidentialAmount
              value={value}
              symbol={symbol}
              decimals={decimals}
              className="mt-5 font-display text-2xl font-semibold tracking-tight whitespace-normal sm:text-3xl"
            />
            <div className="mt-2 mb-5">
              <AccessState state={state} subject="Amount" />
              {arrivedEmpty(value) ? <NothingArrived /> : null}
            </div>
            <OpenAmounts wallet={payment.to} open={open} onChange={setOpen} />
            {problem ? (
              <Alert role="alert" variant="danger" className="mt-4">
                <p className="font-medium">{problem.title}</p>
                <p>{problem.description}</p>
              </Alert>
            ) : null}
          </>
        ) : (
          <p className="mt-5 text-sm">There is no amount until the network has recorded it.</p>
        )}
      </section>

      <section className="panel p-5 sm:p-6">
        <h2 className="flex items-center gap-2 font-sans text-sm font-semibold">
          <ScrollText aria-hidden className="size-4 text-muted-foreground" /> On the payroll record
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">
          What {employer} wrote down. Not read from the blockchain.
        </p>
        <p className="mt-5 font-display text-2xl font-semibold tracking-tight tabular-nums sm:text-3xl">
          {record ? (
            <>
              {formatTokenAmount(record.total, decimals)}{" "}
              <span className="text-[0.8em] text-muted-foreground">{symbol}</span>
            </>
          ) : (
            <span className="text-muted-foreground">Hidden</span>
          )}
        </p>
        <p role="status" className="mt-2 mb-5 text-sm text-muted-foreground">
          {recordProblem ??
            (record ? "From your employer's records." : "Shown when you ask for it.")}
        </p>
        <Button variant="outline" disabled={loading} onClick={toggle}>
          {record ? <EyeOff aria-hidden /> : <Eye aria-hidden />}
          {loading ? "One moment…" : record ? "Hide the record" : "Show the record"}
        </Button>
      </section>

      {both ? (
        <p
          role="status"
          className={
            same
              ? "flex gap-3 rounded-md bg-success-soft p-4 text-sm md:col-span-2"
              : "flex gap-3 rounded-md bg-warning-soft p-4 text-sm md:col-span-2"
          }
        >
          {same ? (
            <CircleCheck aria-hidden className="mt-0.5 size-4 shrink-0 text-success" />
          ) : (
            <TriangleAlert aria-hidden className="mt-0.5 size-4 shrink-0 text-warning" />
          )}
          {same
            ? "Both say the same: you received what was approved."
            : `These differ. Ask ${employer} about it.`}
        </p>
      ) : null}
    </div>
  );
}
