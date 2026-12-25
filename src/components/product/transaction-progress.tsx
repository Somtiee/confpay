"use client";

import { Check, X } from "lucide-react";
import { motion } from "motion/react";
import { cn } from "@/lib/utils";

/** The life of one confidential payment, in order. */
export const PAYMENT_STEPS = [
  { title: "Encrypt", detail: "The amount is encrypted in the payer's browser." },
  { title: "Sign", detail: "The payer approves the payment in their wallet." },
  { title: "Confirm", detail: "BNB Smart Chain records the encrypted transfer." },
  { title: "Verify", detail: "CONFPAY checks the full amount arrived, then marks it paid." },
] as const;

/**
 * Where a payment is. `current` is the index of the step in progress; one past the end means paid.
 */
export function TransactionProgress({
  current,
  failed = false,
}: {
  current: number;
  failed?: boolean;
}) {
  const status =
    current >= PAYMENT_STEPS.length
      ? "Payment complete"
      : `${PAYMENT_STEPS[current]!.title}: ${failed ? "failed" : "in progress"}`;

  return (
    <div>
      <p role="status" className="sr-only">
        {status}
      </p>
      <ol>
        {PAYMENT_STEPS.map(({ title, detail }, index) => {
          const done = index < current;
          const active = index === current;
          const broken = active && failed;
          return (
            <li key={title} className="relative flex gap-4 pb-7 last:pb-0">
              {index < PAYMENT_STEPS.length - 1 ? (
                <span
                  aria-hidden
                  className="absolute top-8 bottom-0 left-4 w-px -translate-x-1/2 bg-border"
                >
                  <motion.span
                    className="block h-full origin-top bg-success"
                    initial={false}
                    animate={{ scaleY: done ? 1 : 0 }}
                    transition={{ duration: 0.4, ease: "easeOut" }}
                  />
                </span>
              ) : null}
              <span
                aria-hidden
                className={cn(
                  "relative flex size-8 shrink-0 items-center justify-center rounded-full border text-xs font-medium transition-colors duration-300",
                  done && "border-transparent bg-success-soft text-success",
                  active && !broken && "border-transparent bg-accent-soft text-accent-text",
                  broken && "border-transparent bg-danger-soft text-danger",
                  !done && !active && "text-muted-foreground",
                )}
              >
                {done ? (
                  <motion.span
                    initial={{ scale: 0.4, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                  >
                    <Check className="size-4" strokeWidth={2.5} />
                  </motion.span>
                ) : broken ? (
                  <X className="size-4" strokeWidth={2.5} />
                ) : (
                  index + 1
                )}
                {active && !broken ? (
                  <span className="absolute inset-0 rounded-full border-2 border-accent border-t-transparent motion-safe:animate-spin" />
                ) : null}
              </span>
              <span className="pt-1">
                <span
                  className={cn(
                    "block font-medium transition-colors duration-300",
                    !done && !active && "text-muted-foreground",
                  )}
                >
                  {title}
                </span>
                <span className="block text-sm text-muted-foreground">{detail}</span>
              </span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
