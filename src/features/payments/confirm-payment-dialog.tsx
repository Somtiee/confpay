"use client";

import { Eye, FlaskConical, ListOrdered, LockKeyhole, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { chain, payrollToken } from "@/blockchain/network";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { formatTokenAmount } from "@/lib/token-amount";
import { formatFee, type useReadiness } from "./readiness-card";
import type { Sendable } from "./use-payment-sender";

const { symbol, decimals } = payrollToken;

/** The last thing someone reads before their wallet opens. Full addresses, never short ones. */
export function ConfirmPaymentDialog({
  payees,
  treasury,
  readiness: { data, error, isFetching },
  onClose,
  onConfirm,
}: {
  payees: readonly Sendable[];
  treasury: string;
  readiness: ReturnType<typeof useReadiness>;
  onClose: () => void;
  onConfirm: () => void;
}) {
  const many = payees.length > 1;
  const total = payees.reduce((sum, { amount }) => sum + amount, 0n);
  const wrong = data?.checks.filter(({ ok }) => !ok) ?? [];
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        title={many ? `Pay ${payees.length} people` : `Pay ${payees[0]!.name}`}
        description="Check this against what you expect. A payment cannot be taken back."
        className="sm:max-w-lg"
      >
        <div className="space-y-5 text-sm">
          <p className="font-display text-3xl font-semibold tabular-nums">
            {formatTokenAmount(total, decimals)}{" "}
            <span className="text-lg text-muted-foreground">{symbol}</span>
          </p>
          <ul
            // Long lists scroll by themselves, also with a keyboard.
            tabIndex={0}
            aria-label="Who is paid, and where"
            className="max-h-52 divide-y overflow-y-auto rounded-md border bg-subtle px-4"
          >
            {payees.map(({ id, name, address, amount }) => (
              <li key={id} className="py-3">
                <span className="flex justify-between gap-4 font-medium">
                  <span className="min-w-0 truncate">{name}</span>
                  <span className="shrink-0 tabular-nums">
                    {formatTokenAmount(amount, decimals)}
                  </span>
                </span>
                <span className="mt-0.5 block font-mono text-xs break-all text-muted-foreground">
                  {address}
                </span>
              </li>
            ))}
          </ul>
          <dl className="space-y-2">
            <Line term="From">
              <span className="font-mono text-xs break-all">{treasury}</span>
            </Line>
            <Line term="Network">{chain.name}</Line>
            <Line term="Fee, estimated">
              {data?.fee
                ? formatFee(BigInt(data.fee.each) * BigInt(payees.length))
                : "Your wallet shows it"}
            </Line>
          </dl>
          <ul className="space-y-2.5 text-muted-foreground">
            {many ? (
              <Fact icon={ListOrdered}>
                These are {payees.length} separate transactions, not one. Your wallet asks you{" "}
                {payees.length} times. If one goes wrong it stops there, and whoever was paid stays
                paid.
              </Fact>
            ) : null}
            <Fact icon={LockKeyhole}>
              {payees.length > 1
                ? "The amounts are encrypted before they leave this device."
                : "The amount is encrypted before it leaves this device."}
            </Fact>
            <Fact icon={Eye}>
              Everyone can see both wallet addresses, the time, and that a payment was made.
            </Fact>
            <Fact icon={FlaskConical}>Test money on a test network. It has no value.</Fact>
          </ul>
          {wrong.length > 0 || error ? (
            <Alert role="alert" variant="danger">
              {wrong.length > 0
                ? wrong.map(({ id, label, detail }) => (
                    <p key={id}>
                      <span className="font-medium">{label}:</span> {detail}
                    </p>
                  ))
                : error!.message}
            </Alert>
          ) : null}
          <div className="flex gap-2">
            <Button variant="outline" onClick={onClose}>
              Not now
            </Button>
            <Button
              variant="accent"
              className="min-w-0 flex-1"
              disabled={isFetching || !data || wrong.length > 0}
              onClick={onConfirm}
            >
              {isFetching ? "Checking once more…" : "Continue to my wallet"}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

const Line = ({ term, children }: { term: string; children: ReactNode }) => (
  <div className="flex justify-between gap-6">
    <dt className="shrink-0 text-muted-foreground">{term}</dt>
    <dd className="min-w-0 text-right font-medium">{children}</dd>
  </div>
);
const Fact = ({ icon: Icon, children }: { icon: LucideIcon; children: ReactNode }) => (
  <li className="flex gap-3">
    <Icon aria-hidden className="mt-0.5 size-4 shrink-0" />
    <span>{children}</span>
  </li>
);
