"use client";

import { AnimatePresence, motion } from "motion/react";
import { useEffect, useId, useRef, useState } from "react";
import { decipher } from "@/components/motion/decipher";
import { settle } from "@/components/motion/transitions";
import { cipherText } from "@/lib/cipher";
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
  const revealed = value.status === "revealed";
  // Nothing plays on first sight; opening or sealing an amount is what animates.
  const [wasSealed, setWasSealed] = useState(!revealed);
  if (!revealed && !wasSealed) setWasSealed(true);
  return (
    <span
      className={cn(
        "relative inline-flex items-baseline whitespace-nowrap tabular-nums",
        className,
      )}
    >
      {/* Kept out of AnimatePresence: an amount that is hidden is gone at once. A fade would leave it
          on the page, and stops halfway in a tab that is not in front. */}
      {revealed ? (
        <Revealed
          text={formatTokenAmount(value.amount, decimals)}
          symbol={symbol}
          animated={wasSealed}
        />
      ) : null}
      <AnimatePresence initial={false} mode="popLayout">
        {revealed ? null : (
          <motion.span
            key="sealed"
            initial={{ opacity: 0, clipPath: "inset(0 0 0 100%)" }}
            animate={{ opacity: 1, clipPath: "inset(0 0 0 0%)" }}
            exit={{ opacity: 0, clipPath: "inset(0 0 0 100%)" }}
            transition={settle}
            className="relative inline-block whitespace-nowrap"
          >
            <span className="sr-only">{LABELS[value.status]}</span>
            {/* Fixed width: a chip as long as the number would leak its size. */}
            <span aria-hidden className="invisible">
              00,000.00 <span className="text-[0.8em]">{symbol}</span>
            </span>
            <Ciphertext
              working={value.status === "decrypting"}
              className={value.status === "denied" ? "opacity-45" : undefined}
            />
          </motion.span>
        )}
      </AnimatePresence>
    </span>
  );
}

function Revealed({ text, symbol, animated }: { text: string; symbol: string; animated: boolean }) {
  const digits = useRef<HTMLSpanElement>(null);
  const stop = useRef<() => void>(undefined);
  useEffect(() => () => stop.current?.(), []);

  return (
    <motion.span
      initial={animated ? { opacity: 0 } : false}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.25 }}
      onAnimationStart={(animation) => {
        const entering = typeof animation === "object" && "opacity" in animation;
        if (entering && animation.opacity === 1 && digits.current) {
          stop.current = decipher(digits.current, text);
        }
      }}
    >
      <span ref={digits}>{text}</span>{" "}
      <span className="text-[0.8em] text-muted-foreground">{symbol}</span>
    </motion.span>
  );
}

/** The chip over an encrypted amount, printed with made-up ciphertext. Fills its parent. */
export function Ciphertext({
  working = false,
  className,
}: {
  working?: boolean;
  className?: string;
}) {
  const id = useId();
  return (
    <span
      aria-hidden
      className={cn(
        "absolute inset-x-0 inset-y-[0.06em] flex items-center overflow-hidden rounded-xs bg-sealed px-[0.45em] font-mono text-sealed-ink",
        className,
      )}
    >
      <span className="min-w-0 overflow-hidden [mask-image:linear-gradient(90deg,black_70%,transparent)] text-[0.68em] leading-none font-normal tracking-[0.08em]">
        {cipherText(id, 24)}
      </span>
      {working ? (
        <span className="absolute inset-0 animate-shimmer bg-[linear-gradient(90deg,transparent_30%,var(--accent)_50%,transparent_70%)] bg-[length:200%_100%] opacity-70" />
      ) : null}
    </span>
  );
}
