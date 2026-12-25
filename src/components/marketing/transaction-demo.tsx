"use client";

import { RotateCcw } from "lucide-react";
import { useInView, useReducedMotion } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { PAYMENT_STEPS, TransactionProgress } from "@/components/product/transaction-progress";
import { Button } from "@/components/ui/button";
import { PreviewFrame } from "./preview-frame";

/** Plays one payment through its stages when it is scrolled to. */
export function TransactionDemo() {
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { once: true, amount: 0.5 });
  const reducedMotion = useReducedMotion();
  const [step, setStep] = useState(0);
  const finished = step >= PAYMENT_STEPS.length;

  useEffect(() => {
    if (!inView || finished) return;
    // Without motion there is nothing to watch: go straight to the finished payment.
    const timer = setTimeout(
      () => setStep(reducedMotion ? PAYMENT_STEPS.length : step + 1),
      reducedMotion ? 0 : 1700,
    );
    return () => clearTimeout(timer);
  }, [inView, finished, reducedMotion, step]);

  return (
    <div ref={ref}>
      <PreviewFrame
        note="Simulated payment. Real ones take longer to encrypt and confirm."
        className="p-5 sm:p-7"
      >
        <div className="mb-6 flex min-h-9 items-center justify-between gap-3">
          <p className="font-medium">One payment, start to finish</p>
          {finished ? (
            <Button
              variant="outline"
              size="sm"
              className="animate-fade-in"
              onClick={() => setStep(0)}
            >
              <RotateCcw aria-hidden /> Replay
            </Button>
          ) : null}
        </div>
        <TransactionProgress current={step} />
      </PreviewFrame>
    </div>
  );
}
