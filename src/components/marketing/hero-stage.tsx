"use client";

import { Check, LockKeyhole, Pause, Play, Smartphone, WalletCards } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { settle } from "@/components/motion/transitions";
import { usePlayback } from "@/components/motion/use-playback";
import { ConfidentialAmount } from "@/components/product/confidential-amount";
import { PayCard } from "@/components/product/pay-card";
import { Person } from "@/components/product/person";
import { SampleTag } from "@/components/product/sample-frame";
import { PAYMENT_STAGES } from "@/components/product/transaction-timeline";
import { SAMPLE_COMPANY, SAMPLE_TOKEN, samplePeople } from "@/components/showcase/sample-data";
import { StatusBadge } from "@/components/ui/status-badge";
import { cn } from "@/lib/utils";

const PAYEES = samplePeople.slice(0, 4);
const TOTAL = PAYEES.reduce((sum, { amount }) => sum + amount, 0n);
const DONE = PAYMENT_STAGES.length;

/** Which panel a phone shows. There is room for one, so it follows the money. */
const panelAt = (stage: number) => (stage <= 2 ? "payer" : stage <= 4 ? "chain" : "recipient");

/** A pay run crossing from the payroll team, over the public chain, to one of the people paid. */
export function HeroStage() {
  const ref = useRef<HTMLDivElement>(null);
  const { step, running, goTo, toggle } = usePlayback(ref, {
    steps: DONE,
    interval: 2100,
    rest: 5200,
    loop: true,
  });
  const panel = panelAt(step);

  return (
    <div ref={ref} className="relative">
      <div className="grid min-h-104 items-center lg:grid-cols-[minmax(0,1.12fr)_3.5rem_minmax(0,1fr)_3.5rem_minmax(0,1fr)]">
        <Panel visible={panel === "payer"}>
          <PayRun stage={step} />
        </Panel>
        <Beam live={step === 3} done={step > 3} />
        <Panel visible={panel === "chain"} className="lg:-my-6">
          <Chain stage={step} />
        </Panel>
        <Beam live={step === 5} done={step > 5} />
        <Panel visible={panel === "recipient"}>
          <Received stage={step} />
        </Panel>
      </div>

      <div className="mt-6 flex items-center gap-3 lg:mt-10">
        <button
          type="button"
          onClick={toggle}
          aria-label={running ? "Pause the animation" : "Play the animation"}
          className="flex size-11 shrink-0 items-center justify-center rounded-full border bg-surface shadow-card transition-colors hover:border-input"
        >
          {running ? (
            <Pause aria-hidden className="size-4" />
          ) : (
            <Play aria-hidden className="size-4" />
          )}
        </button>
        <ol className="grid flex-1 grid-cols-6 gap-1.5 sm:gap-2">
          {PAYMENT_STAGES.map(({ title, short }, index) => (
            <li key={title}>
              <button
                type="button"
                onClick={() => goTo(index)}
                aria-label={`${short}, stage ${index + 1} of ${PAYMENT_STAGES.length}`}
                aria-current={index === step ? "step" : undefined}
                className="group block w-full py-3 text-left"
              >
                <span className="block h-1 overflow-hidden rounded-full bg-border">
                  <motion.span
                    className="block h-full origin-left rounded-full bg-accent"
                    initial={false}
                    animate={{ scaleX: index <= step ? 1 : 0 }}
                    transition={{ duration: index === step ? 0.9 : 0.25, ease: "easeOut" }}
                  />
                </span>
                <span
                  className={cn(
                    "mt-2 hidden text-xs text-muted-foreground transition-colors group-hover:text-foreground sm:block",
                    index === step && "font-semibold text-foreground",
                  )}
                >
                  {short}
                </span>
              </button>
            </li>
          ))}
        </ol>
      </div>
      <div className="mt-2 flex min-h-11 flex-wrap items-center justify-between gap-x-4 gap-y-2 sm:mt-1">
        <p className="text-sm text-muted-foreground">
          <span className="font-semibold text-foreground">
            {step >= DONE ? "Paid" : PAYMENT_STAGES[step]!.title}
          </span>
          {". "}
          {step >= DONE
            ? "Four people paid. Four amounts nobody else can read."
            : PAYMENT_STAGES[step]!.detail}
        </p>
        <SampleTag>Simulated, not a real payment</SampleTag>
      </div>
    </div>
  );
}

function Panel({
  visible,
  className,
  children,
}: {
  visible: boolean;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div className={cn("min-w-0", visible ? "max-lg:animate-enter" : "max-lg:hidden", className)}>
      {children}
    </div>
  );
}

/** True a moment after `value` is, so a list can follow one row at a time. */
function useDelayed(value: boolean, delay: number) {
  const [delayed, setDelayed] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setDelayed(value), value ? delay : 0);
    return () => clearTimeout(timer);
  }, [value, delay]);
  return delayed;
}

function RunAmount({ amount, sealed, index }: { amount: bigint; sealed: boolean; index: number }) {
  const covered = useDelayed(sealed, 250 + index * 260);
  return (
    <ConfidentialAmount
      {...SAMPLE_TOKEN}
      value={covered ? { status: "sealed" } : { status: "revealed", amount }}
      className="font-medium"
    />
  );
}

function PayRun({ stage }: { stage: number }) {
  return (
    <div className="relative stage">
      <div className="flex items-center justify-between gap-3 border-b px-5 py-4">
        <span className="flex items-center gap-3">
          <span className="flex size-9 items-center justify-center rounded-sm bg-accent text-accent-foreground shadow-accent">
            <WalletCards aria-hidden className="size-4" />
          </span>
          <span>
            <span className="block text-sm font-semibold">December salaries</span>
            <span className="block text-xs text-muted-foreground">{SAMPLE_COMPANY.name}</span>
          </span>
        </span>
        {stage === 0 ? (
          <StatusBadge>Draft</StatusBadge>
        ) : stage >= DONE ? (
          <StatusBadge tone="success">Paid</StatusBadge>
        ) : (
          <StatusBadge tone="progress">{stage <= 1 ? "Encrypting" : "Sending"}</StatusBadge>
        )}
      </div>
      <ul className="divide-y px-5 text-sm">
        {PAYEES.map(({ id, name, detail, amount }, index) => (
          <li key={id} className="flex h-15 items-center justify-between gap-3">
            <Person name={name} detail={detail} />
            <RunAmount amount={amount} sealed={stage >= 1} index={index} />
          </li>
        ))}
      </ul>
      <div className="flex items-center justify-between gap-3 border-t bg-subtle/60 px-5 py-4 text-sm">
        <span className="text-muted-foreground">Total</span>
        <ConfidentialAmount
          {...SAMPLE_TOKEN}
          value={{ status: "revealed", amount: TOTAL }}
          className="font-display text-lg font-semibold"
        />
      </div>
      <AnimatePresence>
        {stage === 2 ? (
          <motion.div
            initial={{ opacity: 0, y: 24, scale: 0.92 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -8, scale: 0.96 }}
            transition={settle}
            className="absolute inset-x-6 bottom-16 rounded-lg border bg-raised p-4 shadow-overlay sm:inset-x-12"
          >
            <p className="text-sm font-semibold">Confirm in your wallet</p>
            <p className="mt-0.5 text-sm text-muted-foreground">
              Pay 4 people. Amounts are encrypted.
            </p>
            <div aria-hidden className="mt-3 h-1 overflow-hidden rounded-full bg-accent-soft">
              <motion.div
                className="h-full origin-left bg-accent"
                initial={{ scaleX: 0 }}
                animate={{ scaleX: 1 }}
                transition={{ duration: 1.7, ease: "easeInOut" }}
              />
            </div>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  );
}

/** What anyone reading the network gets. Dark in both themes: it is not part of the product. */
function Chain({ stage }: { stage: number }) {
  const sent = stage >= 3;
  const confirmed = stage >= 4;
  return (
    <div
      data-theme="dark"
      className="overflow-hidden rounded-lg border bg-[linear-gradient(180deg,#171b22,#0b0d11)] text-foreground shadow-overlay"
    >
      <div className="border-b px-5 py-4">
        <p className="text-sm font-semibold">What the public sees</p>
        <p className="text-xs text-muted-foreground">BNB Smart Chain testnet</p>
      </div>
      <ul className="space-y-2 p-4 font-mono text-xs">
        {PAYEES.map(({ id, address }, index) => (
          <li key={id} className="relative h-16">
            {/* Last month's transfers, already there when this run arrives on top of them. */}
            <Transfer to={address} faded />
            <AnimatePresence>
              {sent ? (
                <motion.div
                  initial={{ opacity: 0, x: -28 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0 }}
                  transition={{ ...settle, delay: index * 0.16 }}
                  className="absolute inset-0"
                >
                  <Transfer to={address} confirmed={confirmed} delay={index * 0.12} />
                </motion.div>
              ) : null}
            </AnimatePresence>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Transfer({
  to,
  faded = false,
  confirmed = true,
  delay = 0,
}: {
  to: string;
  faded?: boolean;
  confirmed?: boolean;
  delay?: number;
}) {
  return (
    <div
      className={cn(
        "flex h-full flex-col justify-center gap-1.5 rounded-md border px-3.5",
        faded ? "border-dashed" : "bg-raised",
      )}
    >
      <span className="flex justify-between gap-2 text-muted-foreground">
        <span className="truncate">
          {SAMPLE_COMPANY.address} → {to}
        </span>
        {faded ? (
          <span className="shrink-0 font-sans">last month</span>
        ) : (
          <motion.span
            initial={false}
            animate={{ opacity: confirmed ? 1 : 0.35, scale: confirmed ? 1 : 0.8 }}
            transition={{ delay: confirmed ? delay : 0 }}
            className={cn("shrink-0", confirmed && "text-success")}
          >
            <Check aria-hidden className="size-3.5" strokeWidth={2.5} />
          </motion.span>
        )}
      </span>
      <ConfidentialAmount
        {...SAMPLE_TOKEN}
        value={{ status: "sealed" }}
        className="w-fit text-sm"
      />
    </div>
  );
}

function Received({ stage }: { stage: number }) {
  const [person] = samplePeople;
  const arrived = stage >= 5;
  return (
    <div className="stage p-3">
      <div className="flex items-center gap-3 px-2 pt-1 pb-3">
        <Smartphone aria-hidden className="size-4 text-muted-foreground" />
        <p className="text-sm font-semibold">{person.name.split(" ")[0]}&apos;s portal</p>
      </div>
      <PayCard
        label="December 2026"
        amount={
          arrived ? (
            <ConfidentialAmount
              {...SAMPLE_TOKEN}
              className="text-3xl"
              value={
                stage >= DONE
                  ? { status: "revealed", amount: person.amount }
                  : { status: "decrypting" }
              }
            />
          ) : (
            <span className="text-3xl text-white/85">
              {stage < 3 ? "Not paid yet" : "On its way"}
            </span>
          )
        }
        detail={
          stage < 3 ? `${SAMPLE_COMPANY.name} is preparing payroll` : `From ${SAMPLE_COMPANY.name}`
        }
      />
      <p className="flex items-center gap-2 px-2 pt-4 pb-2 text-sm text-muted-foreground">
        {stage >= DONE ? (
          <Check aria-hidden className="size-4 shrink-0 text-success" strokeWidth={2.5} />
        ) : (
          <LockKeyhole aria-hidden className="size-4 shrink-0" />
        )}
        {stage >= DONE ? "Opened with their own wallet" : "Only their wallet can open it"}
      </p>
    </div>
  );
}

/** Joins two panels on wide screens. Light crosses it while the payment does. */
function Beam({ live, done }: { live: boolean; done: boolean }) {
  return (
    <div aria-hidden className="@container relative hidden h-px bg-border lg:block">
      <motion.span
        className="absolute inset-x-0 -top-px h-0.75 origin-left rounded-full bg-accent"
        initial={false}
        animate={{ scaleX: live || done ? 1 : 0, opacity: live || done ? 1 : 0 }}
        transition={{ duration: 0.6, ease: "easeOut" }}
      />
      {live
        ? [0, 0.35, 0.7].map((delay) => (
            <span
              key={delay}
              style={{ animationDelay: `${delay}s` }}
              className="absolute -top-1 size-2.5 animate-travel rounded-full bg-accent-lit shadow-[0_0_14px_var(--accent)] [animation-fill-mode:both]"
            />
          ))
        : null}
    </div>
  );
}
