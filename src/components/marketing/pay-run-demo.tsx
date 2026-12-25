"use client";

import { RotateCcw } from "lucide-react";
import { useEffect, useState } from "react";
import { ConfidentialAmount } from "@/components/product/confidential-amount";
import type { PaymentStatus } from "@/components/product/payment-status";
import { PaymentsTable } from "@/components/product/payments-table";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogTrigger } from "@/components/ui/dialog";
import { ProgressBar } from "@/components/ui/progress-bar";
import { PreviewFrame } from "./preview-frame";
import { SAMPLE_TOKEN, samplePayments, sampleTotal } from "./sample-data";

const STAGES: readonly PaymentStatus[] = ["awaiting-approval", "encrypting", "confirming", "paid"];
const LAST_STAGE = STAGES.length - 1;
/** Payments start one tick apart, so the run visibly works down the list. */
const TOTAL_TICKS = LAST_STAGE + samplePayments.length - 1;

const statusAt = (tick: number, index: number) =>
  STAGES[Math.min(Math.max(tick - index, 0), LAST_STAGE)]!;

/** A pay run to approve. Nothing is sent anywhere: approving it plays the states a real one has. */
export function PayRunDemo() {
  const [tick, setTick] = useState(0);
  const finished = tick === TOTAL_TICKS;

  useEffect(() => {
    if (tick === 0 || finished) return;
    const timer = setTimeout(() => setTick(tick + 1), 900);
    return () => clearTimeout(timer);
  }, [tick, finished]);

  const payments = samplePayments.map((payment, index) => ({
    ...payment,
    status: statusAt(tick, index),
  }));
  const paid = payments.filter(({ status }) => status === "paid").length;

  return (
    <PreviewFrame note="Try it: sample data, and nothing is sent">
      <div className="flex min-h-22 flex-wrap items-center justify-between gap-4 border-b p-4 sm:p-5">
        <div>
          <p className="font-medium">December pay run</p>
          <p role="status" className="text-sm text-muted-foreground">
            {tick === 0
              ? `${payments.length} people, waiting for approval`
              : `${paid} of ${payments.length} paid`}
          </p>
        </div>
        {tick === 0 ? (
          <Dialog>
            <DialogTrigger asChild>
              <Button variant="accent">Review and approve</Button>
            </DialogTrigger>
            <DialogContent
              title="Approve December pay run?"
              description="Each amount is encrypted in your browser before your wallet asks you to sign."
            >
              <dl className="divide-y border-y text-sm">
                <div className="flex justify-between py-3">
                  <dt className="text-muted-foreground">People</dt>
                  <dd>{payments.length}</dd>
                </div>
                <div className="flex justify-between py-3">
                  <dt className="text-muted-foreground">Total</dt>
                  <dd className="font-medium">
                    <ConfidentialAmount
                      {...SAMPLE_TOKEN}
                      value={{ status: "revealed", amount: sampleTotal }}
                    />
                  </dd>
                </div>
              </dl>
              <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                <DialogClose asChild>
                  <Button variant="outline">Keep as draft</Button>
                </DialogClose>
                <DialogClose asChild>
                  <Button variant="accent" onClick={() => setTick(1)}>
                    Approve run
                  </Button>
                </DialogClose>
              </div>
            </DialogContent>
          </Dialog>
        ) : finished ? (
          <Button variant="outline" className="animate-fade-in" onClick={() => setTick(0)}>
            <RotateCcw aria-hidden /> Start again
          </Button>
        ) : (
          <ProgressBar
            label="Payments completed"
            value={paid}
            max={payments.length}
            className="w-32"
          />
        )}
      </div>
      <PaymentsTable
        caption="People in this pay run"
        payments={payments}
        audience="organisation"
        {...SAMPLE_TOKEN}
      />
    </PreviewFrame>
  );
}
