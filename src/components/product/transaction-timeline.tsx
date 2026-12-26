"use client";

import {
  Blocks,
  Check,
  ClipboardCheck,
  KeyRound,
  LockKeyhole,
  type LucideIcon,
  PenLine,
  Send,
  X,
} from "lucide-react";
import { motion } from "motion/react";
import { cn } from "@/lib/utils";

/** The life of one confidential payment, in order. */
export const PAYMENT_STAGES: readonly {
  title: string;
  short: string;
  detail: string;
  icon: LucideIcon;
}[] = [
  {
    title: "Prepare",
    short: "Prepare",
    detail: "People, wallets and amounts are checked, and someone approves the run.",
    icon: ClipboardCheck,
  },
  {
    title: "Encrypt amount",
    short: "Encrypt",
    detail: "The amount is encrypted on the payer's device. It never leaves it readable.",
    icon: LockKeyhole,
  },
  {
    title: "Request wallet signature",
    short: "Sign",
    detail: "The payer confirms the payment in their own wallet.",
    icon: PenLine,
  },
  {
    title: "Submit",
    short: "Submit",
    detail: "The encrypted transfer goes to BNB Smart Chain testnet.",
    icon: Send,
  },
  {
    title: "Confirm",
    short: "Confirm",
    detail: "The network records it, and CONFPAY checks that the full amount arrived.",
    icon: Blocks,
  },
  {
    title: "Authorise recipient access",
    short: "Open",
    detail: "The contract lets the recipient decrypt the amount with their wallet.",
    icon: KeyRound,
  },
];

/**
 * Where a payment is. `current` is the index of the stage in progress; one past the end means done.
 * Pass real state for a real payment. `onSelect` is for demonstrations, where stages can be visited.
 */
export function TransactionTimeline({
  current,
  failed = false,
  waiting = false,
  onSelect,
}: {
  current: number;
  failed?: boolean;
  /** Nothing is happening: `current` comes next, once someone acts. */
  waiting?: boolean;
  onSelect?: (stage: number) => void;
}) {
  const status =
    current >= PAYMENT_STAGES.length
      ? "Payment complete"
      : `${PAYMENT_STAGES[current]!.title}: ${failed ? "failed" : waiting ? "next" : "in progress"}`;

  return (
    <div>
      <p role="status" className="sr-only">
        {status}
      </p>
      <ol>
        {PAYMENT_STAGES.map(({ title, detail, icon: Icon }, index) => {
          const done = index < current;
          const active = index === current;
          const broken = active && failed;
          const content = (
            <>
              <span
                aria-hidden
                className={cn(
                  "relative z-1 flex size-9 shrink-0 items-center justify-center rounded-sm border bg-surface transition-colors duration-300",
                  done && "border-transparent bg-success-soft text-success",
                  active && !broken && !waiting && "border-accent bg-accent text-accent-foreground",
                  active && waiting && "border-accent text-accent-text",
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
                  <Icon className="size-4" />
                )}
                {active && !broken && !waiting ? (
                  <motion.span
                    layoutId="timeline-halo"
                    className="absolute -inset-1.5 -z-1 rounded-md bg-glow"
                  />
                ) : null}
              </span>
              <span className="min-w-0 pt-1.5 text-left">
                <span
                  className={cn(
                    "block text-sm font-semibold transition-colors duration-300",
                    !done && !active && "text-muted-foreground",
                  )}
                >
                  {title}
                </span>
                <span className="mt-0.5 block text-sm text-muted-foreground">{detail}</span>
              </span>
            </>
          );
          return (
            <li key={title} className="relative pb-5 last:pb-0">
              {index < PAYMENT_STAGES.length - 1 ? (
                <span
                  aria-hidden
                  className="absolute top-10 bottom-1 left-4.5 w-px -translate-x-1/2 bg-border"
                >
                  <motion.span
                    className="block h-full origin-top bg-success"
                    initial={false}
                    animate={{ scaleY: done ? 1 : 0 }}
                    transition={{ duration: 0.4, ease: "easeOut" }}
                  />
                </span>
              ) : null}
              {onSelect ? (
                <button
                  type="button"
                  aria-current={active ? "step" : undefined}
                  onClick={() => onSelect(index)}
                  className="flex w-full gap-4 rounded-sm"
                >
                  {content}
                </button>
              ) : (
                <div className="flex gap-4">{content}</div>
              )}
            </li>
          );
        })}
      </ol>
    </div>
  );
}
