"use client";

import { useQuery } from "@tanstack/react-query";
import { ChevronRight, LoaderCircle, Send, Square } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { payrollToken } from "@/blockchain/network";
import { Person } from "@/components/product/person";
import { PaymentStatusBadge } from "@/components/product/payment-status";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ProgressBar } from "@/components/ui/progress-bar";
import { TransactionLink } from "@/features/money/transaction-link";
import { WalletRequired } from "@/features/money/wallet-required";
import { maySend, type Progress } from "@/features/payments/progress";
import {
  LIVE,
  lookForTransfer,
  type Sendable,
  usePaymentSender,
} from "@/features/payments/use-payment-sender";
import { formatTokenAmount } from "@/lib/token-amount";
import { cn } from "@/lib/utils";
import { leaveOutUnpaid } from "./actions";
import { ReasonDialog } from "./reason-dialog";

export type RunPayment = {
  /** The run item. */
  id: string;
  detail: string;
  /** The payment that carries it, in the request it belongs to. */
  item: Sendable;
  requestId: string;
  progress: Progress;
};

/**
 * Everyone in a run that has been approved. The treasury's wallet pays them one after another: each
 * is a transaction of its own, confirmed by hand. It stops at the first that does not end in "paid",
 * so nobody is asked to confirm more while something is wrong. Nobody who was paid is asked again.
 */
export function RunPayments({
  payments,
  treasury,
  sendable,
  maySign,
  mayLeaveOut,
}: {
  payments: RunPayment[];
  treasury: string;
  /** Authorised, not expired and not on hold. */
  sendable: boolean;
  maySign: boolean;
  /** Whether what is left may be given up on. */
  mayLeaveOut: boolean;
}) {
  const router = useRouter();
  const { live, problem, send, check } = usePaymentSender();
  const [running, setRunning] = useState(false);
  const [stopping, setStopping] = useState(false);
  const stop = useRef(false);
  const { symbol, decimals } = payrollToken;

  const paid = payments.filter(({ progress }) => progress.status === "paid").length;
  const unchecked = payments.filter(({ progress }) => progress.status === "unchecked");
  const unsent = payments.filter(({ item }) => sendable && maySend(item.transfer));
  // What has arrived is looked at first. It may be all there is left to do.
  const todo = [...unchecked, ...unsent];
  const owed = unsent.reduce((sum, { item }) => sum + item.amount, 0n);
  const onTheirWay = payments.flatMap(({ item: { transfer } }) =>
    transfer?.status === "submitted" ? [transfer.id] : [],
  );

  // A transaction whose tab was closed is picked up here by whoever looks next.
  useQuery({
    queryKey: ["settle-run", ...onTheirWay],
    queryFn: async () => {
      let waiting = false;
      for (const id of onTheirWay) {
        if ((await lookForTransfer(id, router.refresh)) === "waiting") waiting = true;
      }
      return waiting;
    },
    enabled: maySign && onTheirWay.length > 0 && !running,
    refetchInterval: ({ state }) => (state.data ? 5_000 : false),
  });

  const payAll = async () => {
    stop.current = false;
    setStopping(false);
    setRunning(true);
    for (const { item, progress } of todo) {
      if (stop.current) break;
      const done = await (progress.status === "unchecked" ? check(item) : send(item));
      if (!done) break;
    }
    setRunning(false);
    setStopping(false);
  };

  return (
    <Card className="overflow-hidden">
      <div className="space-y-4 border-b p-5 sm:p-6">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="text-heading">
              {paid} of {payments.length} paid
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Paid means the network recorded it and the treasury found the full amount moved.
            </p>
          </div>
          <span aria-hidden className="font-display text-2xl font-semibold tabular-nums">
            {payments.length === 0 ? 0 : Math.round((paid / payments.length) * 100)}%
          </span>
        </div>
        <ProgressBar label="People paid" value={paid} max={payments.length} />
        {problem ? (
          <Alert role="alert" variant="danger">
            <p className="font-medium">{problem.title}</p>
            <p>{problem.description}</p>
            <p className="mt-1">Payments stopped here. Those already paid stay paid.</p>
            {problem.needsShielding ? (
              <Button asChild variant="outline" size="sm" className="mt-3">
                <Link href="/app/employer/payments">Shield test USDC</Link>
              </Button>
            ) : null}
          </Alert>
        ) : null}
        {todo.length > 0 && maySign ? (
          <WalletRequired address={treasury} name="the treasury wallet" reason="pay these people">
            <div className="flex flex-wrap items-center justify-between gap-4 rounded-md border bg-subtle p-4">
              <p className="min-w-0 flex-1 basis-60 text-sm text-muted-foreground">
                {unsent.length > 0
                  ? `${formatTokenAmount(owed, decimals)} ${symbol} to ${unsent.length} ${unsent.length === 1 ? "person" : "people"}. Your wallet asks you to confirm each one.`
                  : "Everything has been sent. Open what arrived, to be sure of the amounts."}
              </p>
              {running ? (
                <Button
                  variant="outline"
                  disabled={stopping}
                  onClick={() => {
                    stop.current = true;
                    setStopping(true);
                  }}
                >
                  <Square aria-hidden />{" "}
                  {stopping ? "Stopping after this one…" : "Stop after this one"}
                </Button>
              ) : (
                <Button variant="accent" onClick={payAll}>
                  <Send aria-hidden />{" "}
                  {unsent.length === 0
                    ? "Check the amounts"
                    : paid > 0 || unsent.some(({ item }) => item.transfer)
                      ? unsent.length === 1
                        ? "Pay the last one"
                        : `Pay the other ${unsent.length}`
                      : `Pay ${unsent.length} ${unsent.length === 1 ? "person" : "people"}`}
                </Button>
              )}
            </div>
          </WalletRequired>
        ) : todo.length > 0 ? (
          <p className="text-sm text-muted-foreground">
            Only the people an owner has appointed can pay this run or check it.
          </p>
        ) : null}
      </div>
      <ul className="divide-y">
        {payments.map(({ id, detail, item, requestId, progress }) => {
          const step = live?.item === item.id ? live.step : null;
          const stuck = maySend(item.transfer);
          return (
            <li
              key={id}
              className={cn(
                "px-5 py-3.5 text-sm transition-colors sm:px-6",
                step && "bg-accent-soft",
              )}
            >
              <div className="flex items-center justify-between gap-3">
                <Person name={item.name} detail={detail} />
                <span className="flex shrink-0 items-center gap-3">
                  <span className="text-right tabular-nums max-sm:hidden">
                    {formatTokenAmount(item.amount, decimals)}{" "}
                    <span className="text-xs text-muted-foreground">{symbol}</span>
                  </span>
                  <PaymentStatusBadge status={(step && LIVE[step].status) || progress.status} />
                </span>
              </div>
              {step ? (
                <p role="status" className="mt-2 flex items-center gap-2 text-accent-text">
                  <LoaderCircle aria-hidden className="size-3.5 animate-spin" /> {LIVE[step].label}
                </p>
              ) : (
                <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 pl-11 text-xs">
                  <span className="text-muted-foreground tabular-nums sm:hidden">
                    {formatTokenAmount(item.amount, decimals)} {symbol}
                  </span>
                  {item.transfer?.hash ? <TransactionLink hash={item.transfer.hash} /> : null}
                  <Link
                    href={`/app/employer/payments/${requestId}#${item.id}`}
                    className="inline-flex items-center text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
                  >
                    {progress.status === "sending" || progress.status === "underfunded"
                      ? "Sort this out"
                      : "Details"}
                    <ChevronRight aria-hidden className="size-3" />
                  </Link>
                  {mayLeaveOut && stuck && !running ? (
                    <ReasonDialog
                      trigger="Leave out"
                      title={`Leave out ${item.name}?`}
                      description="They are not paid in this run, and the reason stays on record. You can pay them another way later."
                      confirm="Leave out"
                      placeholder="Such as paid by bank this time"
                      action={(reason) => leaveOutUnpaid(id, reason)}
                    />
                  ) : null}
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </Card>
  );
}
