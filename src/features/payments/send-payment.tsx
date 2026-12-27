"use client";

import { useQuery } from "@tanstack/react-query";
import { LoaderCircle, Send, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { type FormEvent, type ReactNode, useState } from "react";
import { payrollToken } from "@/blockchain/network";
import { PaymentStatusBadge } from "@/components/product/payment-status";
import { TransactionTimeline } from "@/components/product/transaction-timeline";
import { Alert } from "@/components/ui/alert";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { TransactionLink } from "@/features/money/transaction-link";
import { WalletRequired } from "@/features/money/wallet-required";
import { formatDateTime } from "@/lib/format-date";
import { formatTokenAmount } from "@/lib/token-amount";
import { maySend, type Progress } from "./progress";
import { LIVE, lookForTransfer, type Sendable, usePaymentSender } from "./use-payment-sender";

/**
 * One person's part of an authorised payment, from the treasury's wallet to their own. The steps
 * shown follow what really happened: the wallet's answers here, and what the server read on chain.
 */
export function SendPayment({
  item,
  progress,
  treasury,
  sendable,
  maySign,
}: {
  item: Sendable;
  /** From the database, for when nothing is going on in this tab. */
  progress: Progress;
  treasury: string;
  /** Authorised and not expired. */
  sendable: boolean;
  /** Whether this person has been appointed to send payments. */
  maySign: boolean;
}) {
  const { live: busy, problem, send, check, lookUp, release } = usePaymentSender();
  const live = busy?.step ?? null;
  const router = useRouter();
  const { transfer } = item;
  const status = transfer?.status;

  // Closing the tab halfway is fine: whoever opens the page next picks the transaction up here.
  useQuery({
    queryKey: ["settle", transfer?.id],
    queryFn: () => lookForTransfer(transfer!.id, router.refresh),
    enabled: maySign && status === "submitted" && live === null,
    refetchInterval: ({ state }) => (state.data === "waiting" ? 5_000 : false),
  });

  const { stage, status: shown = progress.status } = live
    ? LIVE[live]
    : { ...progress, status: progress.status };
  const broken = !live && (status === "failed" || status === "short");
  return (
    <Card id={item.id} className="scroll-mt-24">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b px-5 py-4 sm:px-7">
        <div className="min-w-0">
          <h2 className="truncate font-sans font-semibold">{item.name}</h2>
          <p className="font-mono text-xs break-all text-muted-foreground">{item.address}</p>
        </div>
        <PaymentStatusBadge status={shown} />
      </div>
      <div className="grid gap-8 p-5 sm:p-7 lg:grid-cols-2">
        <TransactionTimeline
          current={stage}
          failed={broken}
          waiting={!live && status !== "submitted"}
        />
        <div className="space-y-5 text-sm">
          {problem ? (
            <Alert role="alert" variant="danger">
              <p className="font-medium">{problem.title}</p>
              <p>{problem.description}</p>
              {problem.needsShielding ? (
                <Button asChild variant="outline" size="sm" className="mt-3">
                  <Link href="/app/employer/payments">Shield test USDC</Link>
                </Button>
              ) : null}
            </Alert>
          ) : null}
          {live ? (
            <p
              role="status"
              className="flex items-center gap-3 rounded-md bg-accent-soft px-4 py-3 font-medium text-accent-text"
            >
              <LoaderCircle aria-hidden className="size-4 shrink-0 animate-spin" />{" "}
              {LIVE[live].label}
            </p>
          ) : null}
          <Situation item={item} />
          {transfer?.hash ? (
            <dl className="divide-y border-y">
              <Line term="Transaction">
                <TransactionLink hash={transfer.hash} />
              </Line>
              {transfer.confirmedAt ? (
                <>
                  <Line term="Recorded">{formatDateTime(transfer.confirmedAt)}</Line>
                  <Line term="Block">{transfer.blockNumber}</Line>
                  <div className="py-3">
                    <dt className="text-muted-foreground">Published instead of the amount</dt>
                    <dd className="mt-1 font-mono text-xs break-all">{transfer.encryptedAmount}</dd>
                  </div>
                </>
              ) : null}
            </dl>
          ) : null}
          {!maySign ? (
            status === "confirmed" && transfer?.checked ? null : (
              <p className="text-muted-foreground">
                Only the people an owner has appointed can send this or check it.
              </p>
            )
          ) : (
            <>
              {sendable && maySend(transfer) ? (
                <WalletRequired address={treasury} name="the treasury wallet" reason="send this">
                  <Consent item={item} />
                  <Button
                    variant="accent"
                    size="lg"
                    className="mt-4 w-full"
                    disabled={live !== null}
                    onClick={() => send(item)}
                  >
                    <Send aria-hidden /> {transfer ? "Send again" : "Send payment"}
                  </Button>
                </WalletRequired>
              ) : null}
              {status === "sending" && !live ? (
                <Unresolved
                  onFound={(hash) => lookUp(item, hash)}
                  onNothing={() => release(item)}
                />
              ) : null}
              {status === "submitted" && !live ? (
                <Button variant="outline" onClick={() => release(item)}>
                  It never arrived
                </Button>
              ) : null}
              {status === "confirmed" && !transfer!.checked && !live ? (
                <WalletRequired
                  address={treasury}
                  name="the treasury wallet"
                  reason="check the amount that arrived"
                >
                  <Button variant="accent" onClick={() => check(item)}>
                    <ShieldCheck aria-hidden /> Check the amount
                  </Button>
                </WalletRequired>
              ) : null}
            </>
          )}
        </div>
      </div>
    </Card>
  );
}

/** The last thing someone reads before their wallet opens. The full address, never a short one. */
function Consent({ item: { name, address, amount } }: { item: Sendable }) {
  const { symbol, decimals } = payrollToken;
  return (
    <dl className="divide-y rounded-md border bg-subtle px-4">
      <Line term="Amount">
        {formatTokenAmount(amount, decimals)} {symbol}
      </Line>
      <Line term="To">{name}</Line>
      <Line term="Their wallet">
        <span className="font-mono text-xs break-all">{address}</span>
      </Line>
    </dl>
  );
}
const Line = ({ term, children }: { term: string; children: ReactNode }) => (
  <div className="flex justify-between gap-6 py-3">
    <dt className="shrink-0 text-muted-foreground">{term}</dt>
    <dd className="min-w-0 text-right font-medium">{children}</dd>
  </div>
);

/** What the state means, in words, and what to do about it. */
function Situation({ item: { transfer, name } }: { item: Sendable }) {
  switch (transfer?.status) {
    case "confirmed":
      return transfer.checked ? (
        <Alert variant="success">
          <p className="font-medium">Paid in full</p>
          <p>
            The network recorded the transfer, {name} can open the amount with their own wallet, and
            the treasury decrypted it and found it to be what was owed.
          </p>
        </Alert>
      ) : (
        <Alert>
          <p className="font-medium">On the blockchain, amount not checked</p>
          <p>
            A transfer that the balance cannot cover also goes through, but moves nothing. The
            treasury has to open the amount before this counts as paid.
          </p>
        </Alert>
      );
    case "short":
      return (
        <Alert variant="danger">
          <p className="font-medium">Another amount moved</p>
          <p>
            The transaction went through, but not with the amount that was owed. That usually means
            the confidential balance was too low, and nothing moved. Shield more, then send it
            again.
          </p>
        </Alert>
      );
    case "failed":
      return (
        <Alert variant="danger">
          <p className="font-medium">The network refused the transaction</p>
          <p>Nothing was paid. The fee was still used. You can send it again.</p>
        </Alert>
      );
    default:
      return null;
  }
}

/** For when this page lost sight of the wallet. Only the chain can say whether something was sent. */
function Unresolved({
  onFound,
  onNothing,
}: {
  onFound: (hash: string) => Promise<void>;
  onNothing: () => Promise<void>;
}) {
  const [hash, setHash] = useState("");
  const [busy, setBusy] = useState(false);
  const run = async (task: () => Promise<void>) => {
    setBusy(true);
    await task();
    setBusy(false);
  };
  const submit = (event: FormEvent) => {
    event.preventDefault();
    void run(() => onFound(hash.trim()));
  };
  return (
    <div className="space-y-4 rounded-md border p-4">
      <div>
        <p className="font-semibold">Did your wallet send this?</p>
        <p className="mt-1 text-muted-foreground">
          It was asked to, and we did not hear back. Look at its recent activity. Another tab may
          also still be busy with it.
        </p>
      </div>
      <form onSubmit={submit} className="space-y-3">
        <Field
          label="Yes, and its transaction hash is"
          placeholder="0x…"
          autoComplete="off"
          spellCheck={false}
          className="font-mono"
          value={hash}
          onChange={(event) => setHash(event.target.value)}
        />
        <Button type="submit" size="sm" disabled={busy || hash.trim() === ""}>
          Look it up
        </Button>
      </form>
      <Button variant="outline" size="sm" disabled={busy} onClick={() => run(onNothing)}>
        No, nothing was sent
      </Button>
    </div>
  );
}
