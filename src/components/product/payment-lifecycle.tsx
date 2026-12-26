"use client";

import { Building2, Check, Pause, PenLine, Play, RotateCcw, Smartphone } from "lucide-react";
import { AnimatePresence, LayoutGroup, motion } from "motion/react";
import { type ReactNode, useId, useRef } from "react";
import { glide, settle } from "@/components/motion/transitions";
import { usePlayback } from "@/components/motion/use-playback";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { ConfidentialAmount, type ConfidentialValue } from "./confidential-amount";
import { SampleFrame } from "./sample-frame";
import { PAYMENT_STAGES, TransactionTimeline } from "./transaction-timeline";

type Sample = {
  payer: { name: string; address: string };
  recipient: { name: string; address: string };
  amount: bigint;
  symbol: string;
  decimals: number;
};

const DONE = PAYMENT_STAGES.length;

/**
 * One payment travelling from the payer to the recipient, a stage at a time. Always a simulation:
 * it takes invented people and is framed as sample data. A real payment uses TransactionTimeline.
 */
export function PaymentLifecycle({ sample }: { sample: Sample }) {
  const ref = useRef<HTMLDivElement>(null);
  const playback = usePlayback(ref, { steps: DONE, interval: 2300 });
  const { step, finished, running } = playback;

  return (
    <div ref={ref}>
      <SampleFrame
        title="One confidential payment"
        note="Simulated, no blockchain involved"
        action={
          <Button variant="ghost" size="sm" onClick={playback.toggle}>
            {finished ? (
              <>
                <RotateCcw aria-hidden /> Replay
              </>
            ) : running ? (
              <>
                <Pause aria-hidden /> Pause
              </>
            ) : (
              <>
                <Play aria-hidden /> Play
              </>
            )}
          </Button>
        }
        className="grid lg:grid-cols-[1fr_1.35fr]"
      >
        <div className="order-last border-t p-5 sm:p-7 lg:order-first lg:border-t-0 lg:border-r">
          <TransactionTimeline current={step} onSelect={playback.goTo} />
        </div>
        <Journey step={step} sample={sample} />
      </SampleFrame>
    </div>
  );
}

function Journey({ step, sample }: { step: number; sample: Sample }) {
  const group = useId();
  const { payer, recipient, amount, symbol, decimals } = sample;
  const place = step <= 2 ? "payer" : step <= 4 ? "network" : "recipient";
  const value: ConfidentialValue =
    step === 0 || step >= DONE
      ? { status: "revealed", amount }
      : step === 5
        ? { status: "decrypting" }
        : { status: "sealed" };

  const parcel = (
    <motion.div
      layoutId={`${group}-parcel`}
      transition={{ ...glide, duration: 0.9 }}
      className="relative z-1 rounded-md border bg-raised px-4 py-3 shadow-overlay"
    >
      <p className="text-xs text-muted-foreground">
        {step >= DONE ? "Opened by the recipient" : step === 0 ? "Amount to pay" : "Encrypted"}
      </p>
      <ConfidentialAmount
        symbol={symbol}
        decimals={decimals}
        value={value}
        className="font-display text-lg font-semibold sm:text-xl"
      />
    </motion.div>
  );

  return (
    <LayoutGroup id={group}>
      <div
        aria-hidden
        className="relative isolate flex min-h-104 flex-col justify-between gap-3 overflow-hidden bg-[radial-gradient(32rem_18rem_at_50%_110%,var(--glow),transparent)] p-5 sm:p-7"
      >
        <div className="absolute inset-0 -z-1 ledger-lines opacity-70" />
        <Station
          icon={<Building2 className="size-4" />}
          title={payer.name}
          detail={payer.address}
          active={place === "payer"}
        >
          {place === "payer" ? parcel : null}
          <AnimatePresence>
            {step === 2 ? (
              <motion.div
                initial={{ opacity: 0, y: 10, scale: 0.94 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, scale: 0.94 }}
                transition={settle}
                className="absolute top-full right-0 z-2 mt-2 flex items-center gap-2 rounded-md border bg-primary px-3.5 py-2.5 text-xs font-medium text-primary-foreground shadow-overlay"
              >
                <PenLine className="size-3.5" /> Confirm in your wallet
              </motion.div>
            ) : null}
          </AnimatePresence>
        </Station>
        <Wire live={step === 3} done={step > 3} />
        <Station
          icon={<ChainMark />}
          title="BNB Smart Chain testnet"
          detail={
            step < 3
              ? "Nothing to see yet"
              : step === 3
                ? "Waiting for a block"
                : `${payer.address} to ${recipient.address}`
          }
          active={place === "network"}
        >
          {place === "network" ? parcel : null}
        </Station>
        <Wire live={step === 5} done={step > 5} />
        <Station
          icon={<Smartphone className="size-4" />}
          title={recipient.name}
          detail={recipient.address}
          active={place === "recipient"}
          done={step >= DONE}
        >
          {place === "recipient" ? parcel : null}
        </Station>
      </div>
    </LayoutGroup>
  );
}

const ChainMark = () => (
  <span className="grid grid-cols-2 gap-0.5">
    {[0, 1, 2, 3].map((index) => (
      <span key={index} className="size-1.5 rounded-[2px] bg-current" />
    ))}
  </span>
);

function Station({
  icon,
  title,
  detail,
  active,
  done = false,
  children,
}: {
  icon: ReactNode;
  title: string;
  detail: string;
  active: boolean;
  done?: boolean;
  children: ReactNode;
}) {
  return (
    <div
      className={cn(
        "flex min-h-23 flex-wrap items-center justify-between gap-3 rounded-lg border bg-surface/80 p-3.5 transition-[border-color,box-shadow] duration-500 sm:px-5",
        active && "border-accent/60 shadow-raised",
      )}
    >
      <div className="flex min-w-0 items-center gap-3">
        <span
          className={cn(
            "flex size-9 shrink-0 items-center justify-center rounded-sm bg-muted text-muted-foreground transition-colors duration-500",
            active && "bg-accent-soft text-accent-text",
            done && "bg-success-soft text-success",
          )}
        >
          {done ? <Check className="size-4" strokeWidth={2.5} /> : icon}
        </span>
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold">{title}</p>
          <p className="truncate font-mono text-xs text-muted-foreground">{detail}</p>
        </div>
      </div>
      <div className="relative ml-auto">{children}</div>
    </div>
  );
}

/** The way between two stations. Light runs along it only while something is on its way. */
function Wire({ live, done }: { live: boolean; done: boolean }) {
  return (
    <div className="@container-[size] relative ml-8 h-8 w-0.5 rounded-full bg-border">
      <motion.span
        className="absolute inset-0 origin-top rounded-full bg-accent"
        initial={false}
        animate={{ scaleY: done || live ? 1 : 0 }}
        transition={{ duration: 0.6 }}
      />
      {live ? (
        <span className="absolute -left-1 size-2.5 animate-travel rounded-full bg-accent-lit shadow-[0_0_12px_var(--accent)] [--travel-x:0] [--travel-y:100cqh]" />
      ) : null}
    </div>
  );
}
