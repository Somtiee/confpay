"use client";

import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { formatTokenAmount } from "@/lib/token-amount";
import { cn } from "@/lib/utils";

export type ConfidentialValue =
  /** Encrypted, and nobody has asked to decrypt it here. */
  | { status: "sealed" }
  /** Waiting for a wallet signature or the relayer. */
  | { status: "decrypting" }
  /** This account has no permission to decrypt it. */
  | { status: "denied" }
  | { status: "revealed"; amount: bigint };

const LABELS = {
  sealed: "Encrypted amount",
  decrypting: "Decrypting amount",
  denied: "Encrypted amount you cannot view",
};

/** Every on-chain amount in CONFPAY is shown with this, so sealed always looks the same. */
export function ConfidentialAmount({
  value,
  symbol,
  decimals,
  className,
}: {
  value: ConfidentialValue;
  symbol: string;
  decimals: number;
  className?: string;
}) {
  const reducedMotion = useReducedMotion();

  return (
    <span className={cn("relative inline-flex items-center font-mono tabular-nums", className)}>
      {value.status === "revealed" ? (
        <span>
          {formatTokenAmount(value.amount, decimals)}{" "}
          <span className="text-muted-foreground">{symbol}</span>
        </span>
      ) : (
        <>
          <span className="sr-only">{LABELS[value.status]}</span>
          {/* Fixed width: a bar as long as the number would leak its size. */}
          <span aria-hidden className="invisible">
            00,000.00 {symbol}
          </span>
        </>
      )}
      <AnimatePresence initial={false}>
        {value.status !== "revealed" && (
          <motion.span
            key="bar"
            aria-hidden
            initial={{ scaleX: 0 }}
            animate={{ scaleX: 1 }}
            exit={{ scaleX: 0 }}
            transition={{ duration: reducedMotion ? 0 : 0.25, ease: "easeOut" }}
            className={cn(
              "absolute inset-x-0 inset-y-0.5 origin-right rounded-xs bg-sealed",
              value.status === "decrypting" && "motion-safe:animate-pulse",
              value.status === "denied" && "opacity-40",
            )}
          />
        )}
      </AnimatePresence>
    </span>
  );
}
