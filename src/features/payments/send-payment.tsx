"use client";

import { useQuery } from "@tanstack/react-query";
import { LoaderCircle, Send, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { type FormEvent, type ReactNode, useEffect, useState } from "react";
import type { Hex } from "viem";
import { payrollToken } from "@/blockchain/network";
import { moneyProblem, type Problem, wasCancelled, wasNotSent } from "@/blockchain/payment-problem";
import { useConfidentialWallet } from "@/blockchain/use-confidential-money";
import { type PaymentStatus, PaymentStatusBadge } from "@/components/product/payment-status";
import { TransactionTimeline } from "@/components/product/transaction-timeline";
import { Alert } from "@/components/ui/alert";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { TransactionLink } from "@/features/money/transaction-link";
import { WalletRequired } from "@/features/money/wallet-required";
import { sameAddress } from "@/lib/address";
import { formatDateTime } from "@/lib/format-date";
import { submitAction } from "@/lib/submit-action";
import { formatTokenAmount } from "@/lib/token-amount";
import {
  checkTransfer,
  recordTransfer,
  releaseTransfer,
  settleTransfer,
  startTransfer,
} from "./actions";
import { maySend, type Progress, type TransferState } from "./progress";

/** What this tab is doing right now. Everything else on the page comes from the database. */
type Live = "unlocking" | "starting" | "encrypting" | "signing" | "confirming" | "checking";

const LIVE: Record<Live, { stage: number; status?: PaymentStatus; label: string }> = {
  unlocking: { stage: 0, label: "Sign in your wallet to open the treasury balance" },
  starting: { stage: 0, label: "Checking the approval and the recipient's wallet" },
  encrypting: { stage: 1, status: "encrypting", label: "Encrypting the amount on this device" },
  signing: { stage: 2, status: "sending", label: "Confirm the payment in your wallet" },
  confirming: { stage: 4, status: "confirming", label: "Waiting for the network to record it" },
  checking: {
    stage: 4,
    status: "confirming",
    label: "Decrypting what arrived, to compare it with what is owed",
  },
};
const PAUSE_MS = 2_000;
const PATIENCE = 30;
const pause = () => new Promise((resolve) => setTimeout(resolve, PAUSE_MS));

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
  item: {
    id: string;
    name: string;
    address: string;
    amount: bigint;
    transfer: TransferState | null;
  };
  /** From the database, for when nothing is going on in this tab. */
  progress: Progress;
  treasury: string;
  /** Authorised and not expired. */
  sendable: boolean;
  /** Whether this person has been appointed to send payments. */
  maySign: boolean;
}) {
  const wallet = useConfidentialWallet();
  const router = useRouter();
  const [live, setLive] = useState<Live | null>(null);
  const [problem, setProblem] = useState<Problem | null>(null);
  const { transfer } = item;
  const status = transfer?.status;

  useEffect(() => {
    if (!live) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [live]);

  // Closing the tab halfway is fine: whoever opens the page next picks the transaction up here.
  useQuery({
    queryKey: ["settle", transfer?.id],
    queryFn: async () => {
      const result = await settleTransfer(transfer!.id);
      if (result.ok && result.data !== "waiting") router.refresh();
      return result.ok ? result.data : "waiting";
    },
    enabled: maySign && status === "submitted" && live === null,
    refetchInterval: ({ state }) => (state.data === "waiting" ? 5_000 : false),
  });

  const say = (title: string, description: string) => setProblem({ title, description });

  /** Asks the server until it has found the transaction on chain. It decides, not this browser. */
  const settle = async (id: string, hash?: string) => {
    for (let attempt = 0; attempt < PATIENCE; attempt++) {
      const result = await submitAction(settleTransfer(id, hash));
      if (result && !result.ok) return say("We could not check the transaction", result.message);
      if (result?.data === "confirmed" || result?.data === "reverted") return result.data;
      await pause();
    }
    say("Still waiting", "The network has not recorded it yet. This page keeps looking.");
  };

  /** Compares what moved with what was owed: a transfer the balance cannot cover moves zero. */
  const check = async (id: string, encryptedAmount: Hex) => {
    setLive("checking");
    const moved = await wallet.transferredAmount(encryptedAmount);
    const checked = await submitAction(checkTransfer(id, moved === item.amount));
    if (checked && !checked.ok) say("We could not save the check", checked.message);
  };

  const attempt = async (task: () => Promise<void>) => {
    setProblem(null);
    try {
      if (!(await wallet.isUnlocked())) {
        setLive("unlocking");
        await wallet.unlock();
      }
      await task();
    } catch (error) {
      setProblem(moneyProblem(error));
    }
    router.refresh();
    setLive(null);
  };

  const send = () =>
    attempt(async () => {
      setLive("starting");
      const started = await submitAction(startTransfer(item.id));
      if (!started) return;
      if (!started.ok) return say("This payment cannot be sent", started.message);
      const { id, from, to } = started.data;
      const amount = BigInt(started.data.amount);
      // The server says what to send, and the person agreed to what is on this page.
      if (amount !== item.amount || !sameAddress(to, item.address)) {
        await submitAction(releaseTransfer(id, true));
        return say("This payment changed", "Reload the page and check it again.");
      }

      let asked = false;
      let hash: Hex | undefined;
      try {
        const paid = await wallet.pay({ from, to, amount }, (at) => {
          setLive(at.step);
          if (at.step === "signing") asked = true;
          if (at.step === "confirming") {
            hash = at.hash;
            void submitAction(recordTransfer(id, at.hash));
          }
        });
        if ((await settle(id, paid.hash)) === "confirmed") await check(id, paid.encryptedAmount);
      } catch (error) {
        const nothingSent = !hash && (!asked || wasNotSent(error));
        if (nothingSent || wasCancelled(error)) await submitAction(releaseTransfer(id, true));
        else if (hash) await settle(id, hash);
        throw error;
      }
    });

  const { stage, status: shown = progress.status } = live
    ? LIVE[live]
    : { ...progress, status: progress.status };
  const broken = !live && (status === "failed" || status === "short");
  return (
    <Card>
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
                    onClick={send}
                  >
                    <Send aria-hidden /> {transfer ? "Send again" : "Send payment"}
                  </Button>
                </WalletRequired>
              ) : null}
              {status === "sending" && !live ? (
                <Unresolved
                  onFound={async (hash) => {
                    setProblem(null);
                    setLive("confirming");
                    await settle(transfer!.id, hash);
                    router.refresh();
                    setLive(null);
                  }}
                  onNothing={async () => {
                    setProblem(null);
                    const result = await submitAction(releaseTransfer(transfer!.id, false));
                    if (result && !result.ok) say("Not yet", result.message);
                    router.refresh();
                  }}
                />
              ) : null}
              {status === "submitted" && !live ? (
                <Button
                  variant="outline"
                  onClick={async () => {
                    setProblem(null);
                    const result = await submitAction(releaseTransfer(transfer!.id, false));
                    if (result && !result.ok) say("Not yet", result.message);
                    router.refresh();
                  }}
                >
                  It never arrived
                </Button>
              ) : null}
              {status === "confirmed" && !transfer!.checked && !live ? (
                <WalletRequired
                  address={treasury}
                  name="the treasury wallet"
                  reason="check the amount that arrived"
                >
                  <Button
                    variant="accent"
                    onClick={() =>
                      attempt(() => check(transfer!.id, transfer!.encryptedAmount as Hex))
                    }
                  >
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
function Consent({
  item: { name, address, amount },
}: {
  item: Parameters<typeof SendPayment>[0]["item"];
}) {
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
function Situation({
  item: { transfer, name },
}: {
  item: Parameters<typeof SendPayment>[0]["item"];
}) {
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
