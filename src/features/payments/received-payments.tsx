"use client";

import { useQueries } from "@tanstack/react-query";
import { Eye, EyeOff, Inbox } from "lucide-react";
import { useState } from "react";
import type { Hex } from "viem";
import { useConnection } from "wagmi";
import { chain, payrollToken } from "@/blockchain/network";
import { moneyProblem } from "@/blockchain/payment-problem";
import { useConfidentialWallet } from "@/blockchain/use-confidential-money";
import {
  ConfidentialAmount,
  type ConfidentialValue,
} from "@/components/product/confidential-amount";
import { PaymentReceipt } from "@/components/product/payment-receipt";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { StatusBadge } from "@/components/ui/status-badge";
import { TransactionLink } from "@/features/money/transaction-link";
import { useReveal } from "@/features/money/use-reveal";
import { WalletRequired } from "@/features/money/wallet-required";
import { sameAddress } from "@/lib/address";
import { formatDate, formatDateTime } from "@/lib/format-date";
import type { ReceivedPayment } from "./queries";

const { symbol, decimals } = payrollToken;

/**
 * Opens the amounts someone was paid, with the wallet they were paid to. CONFPAY never sends an
 * amount to this page: it holds pointers to encrypted values, and only that wallet can open them.
 */
function useAmounts(payments: readonly ReceivedPayment[], asked: boolean) {
  const wallet = useConfidentialWallet();
  const connected = useConnection().address;
  const results = useQueries({
    queries: payments.map(({ id, to, encryptedAmount }) => ({
      queryKey: ["received", id, connected],
      queryFn: () => wallet.transferredAmount(encryptedAmount as Hex),
      enabled: asked && encryptedAmount !== null && sameAddress(connected, to),
      staleTime: Infinity,
      gcTime: 0,
      retry: 1,
    })),
  });
  const values = payments.map(({ to }, index): ConfidentialValue => {
    const { data, isFetching } = results[index]!;
    if (!asked) return { status: "sealed" };
    if (!sameAddress(connected, to)) return { status: "denied" };
    if (data !== undefined) return { status: "revealed", amount: data };
    return { status: isFetching ? "decrypting" : "sealed" };
  });
  const failure = asked ? results.find(({ error }) => error)?.error : undefined;
  return { values, problem: failure ? moneyProblem(failure) : null };
}

function OpenAmounts({
  wallet,
  open,
  onChange,
}: {
  wallet: string;
  open: boolean;
  onChange: (open: boolean) => void;
}) {
  const access = useReveal();
  return (
    <WalletRequired
      address={wallet}
      name="the wallet you are paid to"
      reason="see how much you received"
    >
      {access.problem ? (
        <Alert role="alert" variant="danger" className="mb-3">
          <p className="font-medium">{access.problem.title}</p>
          <p>{access.problem.description}</p>
        </Alert>
      ) : null}
      <Button
        variant={open ? "outline" : "accent"}
        disabled={access.asking}
        onClick={async () => onChange(open ? false : await access.reveal())}
      >
        {open ? <EyeOff aria-hidden /> : <Eye aria-hidden />}
        {access.asking ? "Sign in your wallet…" : open ? "Hide amounts" : "Open amounts"}
      </Button>
    </WalletRequired>
  );
}

const NothingArrived = () => (
  <p className="text-xs text-warning">
    This transfer moved nothing. Ask your employer to send it again.
  </p>
);
const arrivedEmpty = (value: ConfidentialValue) =>
  value.status === "revealed" && value.amount === 0n;

/** The paying wallet is left out: anyone can look it up on the transaction, but it is not ours to list. */
type Props = { payments: readonly ReceivedPayment[]; employer: string };

/** Everything someone has been paid, sealed until they open it. */
export function ReceivedPayments({ payments, employer }: Props) {
  const [open, setOpen] = useState(false);
  const { values, problem } = useAmounts(payments, open);
  return (
    <Card>
      <CardHeader title="Payments" hint="Newest first" />
      <div className="px-5 pt-3 pb-5">
        <OpenAmounts wallet={payments[0]!.to} open={open} onChange={setOpen} />
        {problem ? (
          <Alert role="alert" variant="danger" className="mt-4">
            <p className="font-medium">{problem.title}</p>
            <p>{problem.description}</p>
          </Alert>
        ) : null}
      </div>
      <ul className="divide-y border-t">
        {payments.map(({ id, reference, confirmed, at, hash }, index) => (
          <li
            key={id}
            className="grid grid-cols-[1fr_auto] items-center gap-x-4 gap-y-1.5 px-5 py-4 text-sm"
          >
            <div className="flex min-w-0 items-center gap-3">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-sm bg-accent-soft text-accent-text max-sm:hidden">
                <Inbox aria-hidden className="size-4" />
              </span>
              <div className="min-w-0">
                <p className="truncate font-medium">{reference}</p>
                <p className="text-xs text-muted-foreground">
                  {formatDate(at)} from {employer}
                </p>
              </div>
            </div>
            <ConfidentialAmount
              value={values[index]!}
              symbol={symbol}
              decimals={decimals}
              className="justify-self-end font-semibold"
            />
            <div className="sm:pl-12">
              {arrivedEmpty(values[index]!) ? <NothingArrived /> : <TransactionLink hash={hash} />}
            </div>
            <div className="justify-self-end">
              {confirmed ? (
                <StatusBadge tone="success">On the blockchain</StatusBadge>
              ) : (
                <StatusBadge tone="progress">Confirming</StatusBadge>
              )}
            </div>
          </li>
        ))}
      </ul>
    </Card>
  );
}

/** One receipt per payment the network has recorded. */
export function Receipts({ payments, employer }: Props) {
  const [open, setOpen] = useState(false);
  const { values, problem } = useAmounts(payments, open);
  return (
    <>
      <Card className="mb-6 p-5">
        <p className="mb-4 text-sm text-muted-foreground">
          Anyone can check everything on a receipt except the amount. Open the amounts to show them
          too.
        </p>
        <OpenAmounts wallet={payments[0]!.to} open={open} onChange={setOpen} />
        {problem ? (
          <Alert role="alert" variant="danger" className="mt-4">
            <p className="font-medium">{problem.title}</p>
            <p>{problem.description}</p>
          </Alert>
        ) : null}
      </Card>
      <ul className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
        {payments.map((payment, index) => (
          <li key={payment.id}>
            <PaymentReceipt
              title={payment.reference}
              value={values[index]!}
              symbol={symbol}
              decimals={decimals}
              note={arrivedEmpty(values[index]!) ? <NothingArrived /> : undefined}
              facts={[
                { term: "Recorded", detail: formatDateTime(payment.at) },
                { term: "From", detail: employer },
                { term: "To", detail: payment.to, mono: true },
                { term: "Network", detail: chain.name },
                { term: "Block", detail: String(payment.blockNumber), mono: true },
                { term: "Transaction", detail: <TransactionLink hash={payment.hash} /> },
              ]}
            />
          </li>
        ))}
      </ul>
    </>
  );
}
