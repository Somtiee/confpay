"use client";

import { AnimatePresence, motion } from "motion/react";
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
  return (
    <span
      className={cn(
        "relative inline-flex items-baseline whitespace-nowrap tabular-nums",
        className,
      )}
    >
      {value.status === "revealed" ? (
        <span>
          {formatTokenAmount(value.amount, decimals)}{" "}
          <span className="text-[0.8em] text-muted-foreground">{symbol}</span>
        </span>
      ) : (
        <>
          <span className="sr-only">{LABELS[value.status]}</span>
          {/* Fixed width: a bar as long as the number would leak its size. */}
          <span aria-hidden className="invisible">
            00,000.00 <span className="text-[0.8em]">{symbol}</span>
          </span>
        </>
      )}
      <AnimatePresence initial={false}>
        {value.status !== "revealed" && (
          <motion.span
            key="seal"
            aria-hidden
            initial={{ scaleX: 0 }}
            animate={{ scaleX: 1 }}
            exit={{ scaleX: 0 }}
            transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
            className={cn(
              "absolute inset-x-0 inset-y-[0.12em] origin-right rounded-xs bg-sealed",
              value.status === "decrypting" &&
                "animate-shimmer bg-[linear-gradient(90deg,transparent_35%,var(--accent)_50%,transparent_65%)] bg-[length:200%_100%]",
              value.status === "denied" && "opacity-40",
            )}
          />
        )}
      </AnimatePresence>
    </span>
  );
}
