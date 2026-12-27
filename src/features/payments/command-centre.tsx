"use client";

import { useQuery } from "@tanstack/react-query";
import { ChevronRight, Radar, Send, ShieldCheck, Square } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { payrollToken } from "@/blockchain/network";
import { Person } from "@/components/product/person";
import { PageButtons, usePages } from "@/components/ui/paged-list";
import { UpgradeNotice } from "@/components/workspace/upgrade-notice";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ProgressBar } from "@/components/ui/progress-bar";
import { TransactionLink } from "@/features/money/transaction-link";
import { WalletRequired } from "@/features/money/wallet-required";
import { shortAddress } from "@/lib/address";
import { formatDateTime } from "@/lib/format-date";
import { formatTokenAmount } from "@/lib/token-amount";
import { cn } from "@/lib/utils";
import { CompletionReport } from "./completion-report";
import { ConfirmPaymentDialog } from "./confirm-payment-dialog";
import { ExecutionBadge } from "./execution-badge";
import { batchState, currentAttempt, EXECUTION_STATES, isLost, tallyOf } from "./execution-state";
import { LiveSteps } from "./live-steps";
import type { Payee } from "./payee";
import { PaymentSheet } from "./payment-sheet";
import { maySend } from "./progress";
import { ReadinessCard, useReadiness, useSigner } from "./readiness-card";
import { LIVE, lookForTransfer, type Sendable, usePaymentSender } from "./use-payment-sender";

const { symbol, decimals } = payrollToken;
const PEOPLE = 20;
/** Side by side where there is room for the table, in two lines a person where there is not. */
const COLUMNS =
  "gap-x-4 @2xl:grid-cols-[minmax(0,1.3fr)_minmax(0,0.9fr)_minmax(0,1.1fr)_9.5rem_5rem]";

/**
 * Where approved payments are carried out: one person or a whole pay run. The treasury's wallet pays
 * people one after another, each in a transaction of its own that is confirmed by hand. It stops at
 * the first that does not end in "paid", so nobody is asked to confirm more while something is
 * wrong, and nobody who was paid is asked for again.
 */
export function CommandCentre({
  name,
  payees,
  treasury,
  requestId,
  sendable,
  maySign,
  current,
  lookedAt,
  rowAction,
}: {
  /** Of the run or the payment. */
  name: string;
  payees: Payee[];
  treasury: string;
  /** The request that is paid from now. */
  requestId: string;
  /** Authorised, not expired and not on hold. */
  sendable: boolean;
  /** Whether this person has been appointed to send payments. */
  maySign: boolean;
  /** Whether the database can keep track of attempts. Nothing is sent without. */
  current: boolean;
  lookedAt: string | null;
  /** What else can be done about someone who has not been paid. */
  rowAction?: (payee: Payee) => ReactNode;
}) {
  const router = useRouter();
  const { live, problem, send, fund, check, lookUp, release } = usePaymentSender(treasury);
  const signer = useSigner(treasury);
  const [running, setRunning] = useState(false);
  const [stopping, setStopping] = useState(false);
  const [confirming, setConfirming] = useState<Payee[] | null>(null);
  const [opened, setOpened] = useState<string | null>(null);
  const stop = useRef(false);
  const { shown: visible, setPage, bar } = usePages(payees, PEOPLE);
  const [followed, setFollowed] = useState<string | null>(null);
  // Whoever is being paid stays in view, whichever page they are on.
  if (live && live.item !== followed) {
    setFollowed(live.item);
    const at = payees.findIndex(({ item }) => item.id === live.item);
    if (at >= 0) setPage(Math.floor(at / PEOPLE) + 1);
  }

  // A link to one person's payment, such as from the transactions page, opens it.
  useEffect(() => {
    const open = () => {
      const id = window.location.hash.slice(1);
      if (id) setOpened(id);
    };
    open();
    window.addEventListener("hashchange", open);
    return () => window.removeEventListener("hashchange", open);
  }, []);

  const states = payees.map(({ state }) => state);
  const tally = tallyOf(states);
  const unchecked = payees.filter(({ progress }) => progress.status === "unchecked");
  const unsent = payees.filter(({ item }) => sendable && maySend(item.transfer));
  const owed = unsent.reduce((sum, { item }) => sum + item.amount, 0n);
  const busy = running || live !== null;
  /** Nobody's payment has begun, so stopping now means nothing is sent. */
  const starting = live?.step === "unlocking" || live?.step === "funding";
  const mayPay = maySign && current;
  const readiness = useReadiness(requestId, mayPay && unsent.length > 0);

  // Whoever looks next picks up what a closed tab left behind. The server does so by itself too.
  const underWay = payees.flatMap(({ attempts }) => {
    const attempt = currentAttempt(attempts);
    return attempt?.status === "submitted" || attempt?.status === "sending" ? [attempt] : [];
  });
  useQuery({
    queryKey: ["settle", ...underWay.map(({ id }) => id)],
    queryFn: async () => {
      let changed = false;
      for (const attempt of underWay) {
        // Another tab may be busy with it. The page has to say so when that takes too long.
        if (attempt.status === "submitted" || isLost(attempt)) {
          changed = (await lookForTransfer(attempt.id)) || changed;
        }
      }
      router.refresh();
      return changed;
    },
    enabled: current && underWay.length > 0 && !busy,
    refetchInterval: ({ state }) => (state.data ? false : 8_000),
  });

  const together = batchState(states);
  const shown =
    live !== null
      ? LIVE[live.step].state
      : together === "APPROVED" && mayPay && sendable
        ? signer.ready
          ? "WALLET_CONNECTED"
          : "AWAITING_WALLET"
        : together;

  const pay = async (chosen: Payee[]) => {
    const first = chosen[0]?.item;
    if (!first) return;
    stop.current = false;
    setConfirming(null);
    setStopping(false);
    setRunning(true);
    const needed = chosen.reduce((sum, { item }) => sum + item.amount, 0n);
    if (await fund(first, needed)) {
      for (const { item } of chosen) {
        if (stop.current || !(await send(item))) break;
      }
    }
    setRunning(false);
    setStopping(false);
    void readiness.refetch();
  };
  const checkAll = async () => {
    setRunning(true);
    for (const { item } of unchecked) if (!(await check(item))) break;
    setRunning(false);
  };
  const confirm = (chosen: Payee[]) => {
    setOpened(null);
    setConfirming(chosen);
    void readiness.refetch();
  };

  const liveName = payees.find(({ item }) => item.id === live?.item)?.item.name;
  const openedPayee = payees.find(({ item }) => item.id === opened);
  const counts = [
    { label: "Paid", value: tally.paid },
    { label: "On their way", value: tally.moving + tally.unsure },
    { label: "Not paid", value: tally.stopped },
    { label: "Waiting", value: tally.left },
  ];
  const settled = tally.moving + tally.unsure === 0 && payees.some((p) => p.attempts.length > 0);

  return (
    <div className="min-w-0 space-y-4">
      {current ? null : <UpgradeNotice migration="20270102000000_payment_execution" />}
      <Card className="overflow-hidden">
        <div className="space-y-5 p-5 sm:p-6">
          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0">
              <p className="text-xs font-medium text-accent-text">Payment Command Centre</p>
              <h2 className="mt-1 text-heading">
                {tally.paid} of {payees.length} paid
              </h2>
              <p className="mt-1 max-w-prose text-sm text-muted-foreground">
                {live ? LIVE[live.step].label : EXECUTION_STATES[shown].meaning}
              </p>
            </div>
            <ExecutionBadge state={shown} />
          </div>
          <ProgressBar label="People paid" value={tally.paid} max={payees.length} />
          {payees.length > 1 ? (
            <dl className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
              {counts.map(({ label, value }) => (
                <div key={label} className="rounded-md border bg-subtle px-4 py-3">
                  <dt className="text-xs text-muted-foreground">{label}</dt>
                  <dd className="mt-0.5 font-display text-xl font-semibold tabular-nums">
                    {value}
                  </dd>
                </div>
              ))}
            </dl>
          ) : null}
          {live ? <LiveSteps step={live.step} name={liveName ?? name} /> : null}
          {problem ? (
            <Alert role="alert" variant="danger">
              <p className="font-medium">{problem.title}</p>
              <p>{problem.description}</p>
              {payees.length > 1 && tally.paid > 0 ? (
                <p className="mt-1">Payments stopped here. Those already paid stay paid.</p>
              ) : null}
              {problem.needsShielding ? (
                <Button asChild variant="outline" size="sm" className="mt-3">
                  <Link href="/app/employer/payments">Shield test USDC</Link>
                </Button>
              ) : null}
            </Alert>
          ) : null}
          {mayPay && (unsent.length > 0 || unchecked.length > 0) ? (
            <WalletRequired address={treasury} name="the treasury wallet" reason="pay from it">
              <div className="flex flex-wrap items-center justify-between gap-4 rounded-md border bg-subtle p-4">
                <p className="min-w-0 flex-1 basis-60 text-sm text-muted-foreground">
                  {unchecked.length > 0
                    ? "Something arrived that the treasury has not opened yet. Do that first, to be sure of the amount."
                    : `${formatTokenAmount(owed, decimals)} ${symbol} to ${unsent.length} ${
                        unsent.length === 1 ? "person" : "people"
                      }. ${unsent.length === 1 ? "Your wallet asks you to confirm it." : `That is ${unsent.length} separate transactions, and your wallet asks you to confirm each one.`}`}
                </p>
                {running ? (
                  unsent.length > 1 ? (
                    <Button
                      variant="outline"
                      disabled={stopping}
                      onClick={() => {
                        stop.current = true;
                        setStopping(true);
                      }}
                    >
                      <Square aria-hidden />{" "}
                      {starting
                        ? "Stop"
                        : stopping
                          ? "Stopping after this one…"
                          : "Stop after this one"}
                    </Button>
                  ) : null
                ) : unchecked.length > 0 ? (
                  <Button variant="accent" disabled={busy} onClick={checkAll}>
                    <ShieldCheck aria-hidden /> Check the amounts
                  </Button>
                ) : (
                  <Button
                    variant="accent"
                    disabled={busy}
                    onClick={() => confirm(unsent)}
                    className="max-w-full"
                  >
                    <Send aria-hidden />{" "}
                    <span className="truncate">
                      {unsent.length === payees.length
                        ? `Review and pay ${unsent.length === 1 ? unsent[0]!.item.name : `${unsent.length} people`}`
                        : `Review and pay the other ${unsent.length}`}
                    </span>
                  </Button>
                )}
              </div>
            </WalletRequired>
          ) : !maySign && (unsent.length > 0 || unchecked.length > 0) ? (
            <p className="text-sm text-muted-foreground">
              Only the people an owner has appointed can pay this or check it.
            </p>
          ) : null}
        </div>
        <div className="@container border-t">
          <div
            aria-hidden
            className={cn(
              "hidden border-b bg-subtle/60 px-6 py-2.5 text-xs text-muted-foreground @2xl:grid",
              COLUMNS,
            )}
          >
            <span>Person</span>
            <span className="text-right">Amount</span>
            <span>State</span>
            <span>Transaction</span>
            <span />
          </div>
          <ul aria-label="People to pay" className="divide-y">
            {visible.map((payee) => {
              const { key, detail, item, attempts } = payee;
              const step = live?.item === item.id ? live.step : null;
              const hash = currentAttempt(attempts)?.hash;
              const action = rowAction && !busy && maySend(item.transfer) ? rowAction(payee) : null;
              return (
                <li
                  key={key}
                  className={cn(
                    "grid grid-cols-[minmax(0,1fr)_auto] items-center gap-y-2 px-5 py-3.5 text-sm transition-colors sm:px-6",
                    COLUMNS,
                    step && "bg-accent-soft",
                  )}
                >
                  <Person name={item.name} detail={detail ?? shortAddress(item.address)} />
                  <span className="text-right font-medium tabular-nums">
                    {formatTokenAmount(item.amount, decimals)}{" "}
                    <span className="text-xs font-normal text-muted-foreground">{symbol}</span>
                  </span>
                  <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    <ExecutionBadge state={step ? LIVE[step].state : payee.state} />
                    {hash ? <TransactionLink hash={hash} className="@2xl:hidden" /> : null}
                  </span>
                  <span className="hidden @2xl:block">
                    {hash ? (
                      <TransactionLink hash={hash} />
                    ) : (
                      <span className="text-xs text-muted-foreground">None yet</span>
                    )}
                  </span>
                  <span className="flex items-center justify-end gap-1">
                    {action}
                    <button
                      type="button"
                      onClick={() => setOpened(item.id)}
                      className="inline-flex h-10 items-center gap-0.5 rounded-sm px-2 text-xs font-medium text-accent-text underline-offset-4 hover:underline"
                    >
                      Details <span className="sr-only">of {item.name}</span>
                      <ChevronRight aria-hidden className="size-3.5" />
                    </button>
                  </span>
                </li>
              );
            })}
          </ul>
          <PageButtons {...bar} label="Pages of people" />
        </div>
        {current ? (
          <p className="flex gap-2.5 border-t bg-subtle/60 px-5 py-3.5 text-xs text-muted-foreground sm:px-6">
            <Radar aria-hidden className="mt-px size-3.5 shrink-0" />
            <span>
              What you see here is what CONFPAY itself read on the blockchain.{" "}
              {lookedAt
                ? `Payments are followed with this page closed too, last on ${formatDateTime(lookedAt)}.`
                : "Payments are followed while someone has this page open."}
            </span>
          </p>
        ) : null}
      </Card>
      {mayPay && unsent.length > 0 && !busy ? (
        <ReadinessCard treasury={treasury} needed={owed} readiness={readiness} />
      ) : null}
      {settled && !busy ? <CompletionReport payees={payees} name={name} /> : null}
      {confirming ? (
        <ConfirmPaymentDialog
          payees={confirming.map(({ item }): Sendable => item)}
          treasury={treasury}
          readiness={readiness}
          onClose={() => setConfirming(null)}
          onConfirm={() => pay(confirming)}
        />
      ) : null}
      {openedPayee ? (
        <PaymentSheet
          payee={openedPayee}
          treasury={treasury}
          live={live?.item === openedPayee.item.id ? live.step : null}
          problem={problem}
          sendable={sendable}
          maySign={mayPay}
          busy={busy}
          onClose={() => setOpened(null)}
          onPay={() => confirm([openedPayee])}
          onCheck={() => void check(openedPayee.item)}
          onFound={(id, hash) => lookUp(openedPayee.item, id, hash)}
          onRelease={release}
        />
      ) : null}
    </div>
  );
}
