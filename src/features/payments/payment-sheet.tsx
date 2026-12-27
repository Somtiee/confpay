"use client";

import { Send, ShieldCheck } from "lucide-react";
import { type FormEvent, type ReactNode, useState } from "react";
import { payrollToken } from "@/blockchain/network";
import type { Problem } from "@/blockchain/payment-problem";
import { PaymentReceipt } from "@/components/product/payment-receipt";
import { TransactionTimeline } from "@/components/product/transaction-timeline";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Field } from "@/components/ui/field";
import { Sheet, SheetContent } from "@/components/ui/sheet";
import { TransactionLink } from "@/features/money/transaction-link";
import { WalletRequired } from "@/features/money/wallet-required";
import { formatDateTime } from "@/lib/format-date";
import { formatTokenAmount } from "@/lib/token-amount";
import { ExecutionBadge } from "./execution-badge";
import {
  type Attempt,
  currentAttempt,
  describeEvent,
  EXECUTION_STATES,
  recoveryFor,
} from "./execution-state";
import type { Payee } from "./payee";
import { maySend } from "./progress";
import { formatFee } from "./readiness-card";
import { LIVE, type Live } from "./use-payment-sender";

const { symbol, decimals } = payrollToken;

/** Everything about one person's payment: where it is, what to do about it, and its receipt. */
export function PaymentSheet({
  payee,
  treasury,
  live,
  problem,
  sendable,
  maySign,
  busy,
  onClose,
  onPay,
  onCheck,
  onFound,
  onRelease,
}: {
  payee: Payee;
  treasury: string;
  /** What this tab is doing about it, if anything. */
  live: Live | null;
  problem: Problem | null;
  sendable: boolean;
  maySign: boolean;
  /** Something is going on for anyone here. */
  busy: boolean;
  onClose: () => void;
  onPay: () => void;
  onCheck: () => void;
  onFound: (attemptId: string, hash: string) => Promise<void>;
  onRelease: (attemptId: string) => Promise<void>;
}) {
  const { item, attempts, progress } = payee;
  const attempt = currentAttempt(attempts);
  const state = live ? LIVE[live].state : payee.state;
  const recovery = live ? null : recoveryFor(state, attempt);
  const status = attempt?.status;
  const receipt = state === "COMPLETED" && attempt ? attempt : null;
  const extra = attempts.filter((one) => one.status === "extra");
  const { transfer } = item;
  return (
    <Sheet open onOpenChange={(open) => !open && onClose()}>
      <SheetContent
        side="right"
        title={item.name}
        className="gap-6 px-5 text-sm sm:w-lg sm:px-6"
        heading={<p className="-ml-3 min-w-0 truncate text-heading">{item.name}</p>}
      >
        <div className="space-y-2">
          <ExecutionBadge state={state} />
          <p className="text-muted-foreground">
            {live ? LIVE[live].label : EXECUTION_STATES[state].meaning}
          </p>
        </div>

        {problem ? (
          <Alert role="alert" variant="danger">
            <p className="font-medium">{problem.title}</p>
            <p>{problem.description}</p>
          </Alert>
        ) : null}
        {extra.map(({ id, hash }) => (
          <Alert key={id} variant="danger">
            <p className="font-medium">They may have been paid twice</p>
            <p>
              A second transaction for this payment turned up after it had been given up. Compare
              both on the block explorer, and ask {item.name} before you pay them anything more.
            </p>
            {hash ? <TransactionLink hash={hash} className="mt-2" /> : null}
          </Alert>
        ))}

        {recovery ? (
          <Alert
            variant={EXECUTION_STATES[state].tone === "danger" ? "danger" : "info"}
            role="status"
          >
            {recovery}
          </Alert>
        ) : null}
        {maySign && !busy ? (
          <div className="space-y-4 empty:hidden">
            {sendable && maySend(transfer) ? (
              <WalletRequired address={treasury} name="the treasury wallet" reason="pay them">
                <Button variant="accent" className="w-full" onClick={onPay}>
                  <Send aria-hidden />{" "}
                  {attempts.length > 0 ? "Pay this person again" : "Pay only this person"}
                </Button>
              </WalletRequired>
            ) : null}
            {status === "confirmed" && !attempt!.checkedAt ? (
              <WalletRequired
                address={treasury}
                name="the treasury wallet"
                reason="check the amount that arrived"
              >
                <Button variant="accent" className="w-full" onClick={onCheck}>
                  <ShieldCheck aria-hidden /> Check the amount
                </Button>
              </WalletRequired>
            ) : null}
            {status === "sending" ? (
              <Unresolved
                onFound={(hash) => onFound(attempt!.id, hash)}
                onRelease={() => onRelease(attempt!.id)}
              />
            ) : null}
            {status === "submitted" && state === "PENDING_RECONCILIATION" ? (
              <Button variant="outline" onClick={() => onRelease(attempt!.id)}>
                I cancelled it in my wallet
              </Button>
            ) : null}
          </div>
        ) : null}

        {receipt ? (
          <div>
            <PaymentReceipt
              value={{ status: "revealed", amount: item.amount }}
              symbol={symbol}
              decimals={decimals}
              note={
                <p className="text-xs text-muted-foreground">
                  From your records. The treasury opened the encrypted transfer and found the same
                  amount.
                </p>
              }
              facts={[
                { term: "To", detail: item.address, mono: true },
                { term: "From", detail: treasury, mono: true },
                { term: "Transaction", detail: <TransactionLink hash={receipt.hash!} /> },
                { term: "Recorded", detail: formatDateTime(receipt.confirmedAt!) },
                { term: "Block", detail: String(transfer?.blockNumber ?? "") },
                ...(receipt.fee !== null
                  ? [{ term: "Network fee", detail: formatFee(receipt.fee) }]
                  : []),
                ...(receipt.startedBy ? [{ term: "Sent by", detail: receipt.startedBy }] : []),
              ]}
            />
          </div>
        ) : (
          <>
            <dl className="divide-y rounded-md border bg-subtle px-4">
              <Line term="Amount">
                {formatTokenAmount(item.amount, decimals)} {symbol}
              </Line>
              <Line term="Their wallet">
                <span className="font-mono text-xs break-all">{item.address}</span>
              </Line>
              {attempt?.hash ? (
                <Line term="Transaction">
                  <TransactionLink hash={attempt.hash} />
                </Line>
              ) : null}
            </dl>
            <TransactionTimeline
              current={live ? LIVE[live].stage : progress.stage}
              failed={!live && (status === "failed" || status === "short")}
              waiting={!live && status !== "submitted"}
            />
          </>
        )}

        {transfer?.encryptedAmount ? (
          <details className="rounded-md border px-4 py-3">
            <summary className="cursor-pointer font-medium">What everyone else sees</summary>
            <p className="mt-2 text-muted-foreground">
              Both wallet addresses, the time, and this code in place of the amount. It is a pointer
              to an encrypted value, not the amount in another form.
            </p>
            <p className="mt-2 font-mono text-xs break-all">{transfer.encryptedAmount}</p>
          </details>
        ) : null}
        <History attempts={attempts} />
      </SheetContent>
    </Sheet>
  );
}

const Line = ({ term, children }: { term: string; children: ReactNode }) => (
  <div className="flex justify-between gap-6 py-3">
    <dt className="shrink-0 text-muted-foreground">{term}</dt>
    <dd className="min-w-0 text-right font-medium">{children}</dd>
  </div>
);

function History({ attempts }: { attempts: readonly Attempt[] }) {
  const kept = attempts.filter(({ events }) => events.length > 0);
  if (kept.length === 0) return null;
  return (
    <section aria-label="What happened" className="space-y-5">
      {[...kept].reverse().map(({ id, number, events }) => (
        <div key={id}>
          <h3 className="font-sans font-semibold">
            {kept.length > 1 ? `Attempt ${number}` : "What happened"}
          </h3>
          <ol className="mt-3 space-y-3 border-l pl-4">
            {events.map((event) => (
              <li key={event.id} className="relative">
                <span
                  aria-hidden
                  className="absolute top-1.5 -left-[1.22rem] size-1.5 rounded-full bg-muted-foreground"
                />
                <span className="block">{describeEvent(event)}</span>
                <span className="block text-xs text-muted-foreground">
                  {formatDateTime(event.at)},{" "}
                  {event.actor ? `by ${event.actor}` : "seen by CONFPAY itself"}
                </span>
              </li>
            ))}
          </ol>
        </div>
      ))}
    </section>
  );
}

/** For when this page lost sight of the wallet. Only the chain can say whether something was sent. */
function Unresolved({
  onFound,
  onRelease,
}: {
  onFound: (hash: string) => Promise<void>;
  onRelease: () => Promise<void>;
}) {
  const [hash, setHash] = useState("");
  const [busy, setBusy] = useState(false);
  const [sure, setSure] = useState(false);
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
          Look at its recent activity. Another tab may also still be busy with it.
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
      <Button variant="outline" size="sm" disabled={busy} onClick={() => setSure(true)}>
        No, nothing was sent
      </Button>
      <Dialog open={sure} onOpenChange={setSure}>
        <DialogContent
          title="Is the request gone from your wallet?"
          description="A request that is still open there can be confirmed later. This person could then be paid twice."
        >
          <ol className="list-decimal space-y-2 pl-5 text-sm">
            <li>Open the treasury wallet.</li>
            <li>If it still shows a request from CONFPAY, decline it.</li>
            <li>Then continue here. We read the blockchain again before we let it go.</li>
          </ol>
          <Button
            className="mt-6 w-full"
            onClick={() => {
              setSure(false);
              void run(onRelease);
            }}
          >
            My wallet has no open request
          </Button>
        </DialogContent>
      </Dialog>
    </div>
  );
}
