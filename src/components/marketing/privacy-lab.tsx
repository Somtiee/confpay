"use client";

import { Equal, Eye, EyeOff, KeyRound, Minus, UserRound, UsersRound } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { type ReactNode, useEffect, useState } from "react";
import { glide, settle } from "@/components/motion/transitions";
import { Ciphertext, ConfidentialAmount } from "@/components/product/confidential-amount";
import { SampleTag } from "@/components/product/sample-frame";
import { SAMPLE_COMPANY, SAMPLE_TOKEN, samplePeople } from "@/components/showcase/sample-data";
import { Button } from "@/components/ui/button";
import { cipherText } from "@/lib/cipher";
import { parseTokenAmount } from "@/lib/token-amount";
import { cn } from "@/lib/utils";

const VIEWS = [
  {
    title: "Ordinary token transfer",
    body: "The amount is part of the public record, for as long as the chain exists.",
  },
  {
    title: "Encrypted amount",
    body: "The same transfer on CONFPAY. The amount is encrypted before it leaves the payer.",
  },
  {
    title: "Confidential computation",
    body: "The contract takes the payment from the balance without decrypting either of them.",
  },
  {
    title: "Authorised decryption",
    body: "The recipient signs a request with their wallet, and the amount opens on their device.",
  },
] as const;

const [recipient] = samplePeople;

/**
 * Follows one amount, typed by the visitor, through an open transfer and an encrypted one. It is an
 * illustration: nothing here is encrypted and nothing leaves the page.
 */
export function PrivacyLab() {
  const [view, setView] = useState(0);
  const [typed, setTyped] = useState("4,250.00");
  const amount = parseTokenAmount(typed, SAMPLE_TOKEN.decimals);

  return (
    <div className="grid gap-4 lg:grid-cols-[22rem_1fr] lg:gap-6">
      <div className="flex flex-col gap-4">
        <label className="block stage p-5">
          <span className="text-sm font-semibold">Type a salary</span>
          <span className="mt-2 flex items-baseline gap-2 border-b-2 border-accent pb-1">
            <input
              value={typed}
              onChange={(event) => setTyped(event.target.value)}
              inputMode="decimal"
              autoComplete="off"
              maxLength={14}
              aria-invalid={amount === null || undefined}
              className="w-full min-w-0 bg-transparent font-display text-3xl font-semibold tracking-tight tabular-nums outline-none"
            />
            <span className="text-sm text-muted-foreground">{SAMPLE_TOKEN.symbol}</span>
          </span>
          <span className="mt-2 block text-xs text-muted-foreground">
            {amount === null
              ? "Enter an amount such as 4,250.00"
              : "It stays on this page. Follow it through each step."}
          </span>
        </label>
        <ol className="grid flex-1 gap-1.5">
          {VIEWS.map(({ title, body }, index) => (
            <li key={title} className="flex">
              <button
                type="button"
                aria-pressed={index === view}
                onClick={() => setView(index)}
                className={cn(
                  "relative w-full rounded-md px-5 py-3.5 text-left transition-colors",
                  index !== view && "hover:bg-muted",
                )}
              >
                {index === view ? (
                  <motion.span
                    aria-hidden
                    layoutId="lab-view"
                    transition={glide}
                    className="absolute inset-0 rounded-md border bg-surface shadow-raised"
                  />
                ) : null}
                <span className="relative block">
                  <span className="block font-semibold">{title}</span>
                  <AnimatePresence initial={false}>
                    {index === view ? (
                      <motion.span
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: "auto", opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        transition={settle}
                        className="block overflow-hidden text-sm text-muted-foreground"
                      >
                        <span className="block pt-1">{body}</span>
                      </motion.span>
                    ) : null}
                  </AnimatePresence>
                </span>
              </button>
            </li>
          ))}
        </ol>
      </div>

      <div className="relative flex min-h-112 flex-col overflow-hidden stage">
        <div className="flex flex-1 flex-col justify-center p-5 sm:p-10">
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={view}
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10, transition: { duration: 0.14 } }}
              transition={settle}
            >
              {view === 0 ? (
                <Transfer amount={amount} open />
              ) : view === 1 ? (
                <Transfer amount={amount} />
              ) : view === 2 ? (
                <Computation amount={amount} />
              ) : (
                <Decryption amount={amount} />
              )}
            </motion.div>
          </AnimatePresence>
        </div>
        <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3 border-t bg-subtle/60 px-5 py-4 text-sm sm:px-10">
          <dl className="grid flex-1 grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-3">
            {[
              ["From", SAMPLE_COMPANY.address],
              ["To", recipient.address],
              ["Time", "31 Dec, 09:00"],
            ].map(([term, detail]) => (
              <div key={term}>
                <dt className="flex items-center gap-1.5 text-xs text-muted-foreground">
                  <Eye aria-hidden className="size-3" /> {term}, always public
                </dt>
                <dd className="mt-0.5 font-mono text-xs">{detail}</dd>
              </div>
            ))}
          </dl>
          <SampleTag>Illustration</SampleTag>
        </div>
      </div>
    </div>
  );
}

const big =
  "font-display text-[clamp(1.875rem,1.2rem+3vw,3.75rem)] leading-tight font-semibold tracking-tight";

function Transfer({ amount, open = false }: { amount: bigint | null; open?: boolean }) {
  return (
    <div>
      <p className="text-sm text-muted-foreground">Anyone looking up this transfer reads</p>
      <div className="mt-3">
        {open ? (
          <ConfidentialAmount
            {...SAMPLE_TOKEN}
            symbol="USDC"
            value={{ status: "revealed", amount: amount ?? 0n }}
            className={big}
          />
        ) : (
          <Block seed={`${amount}`} length={64} />
        )}
      </div>
      <ul className="mt-8 grid gap-2.5 text-sm sm:grid-cols-3">
        {["A colleague", "A competitor", "A stranger"].map((who, index) => (
          <motion.li
            key={who}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ ...settle, delay: 0.12 + index * 0.08 }}
            className={cn(
              "flex items-center gap-2.5 rounded-md border px-4 py-3",
              open ? "border-transparent bg-warning-soft text-warning" : "bg-surface",
            )}
          >
            {open ? (
              <Eye aria-hidden className="size-4" />
            ) : (
              <EyeOff aria-hidden className="size-4 text-success" />
            )}
            {who} {open ? "can read it" : "cannot"}
          </motion.li>
        ))}
      </ul>
    </div>
  );
}

/** Made-up ciphertext, re-dealt whenever the amount changes. */
function Block({
  seed,
  length,
  label = "Encrypted amount",
}: {
  seed: string;
  length: number;
  label?: string;
}) {
  return (
    <p className="rounded-md bg-sealed p-4 font-mono text-sm leading-relaxed break-all text-sealed-ink sm:text-base">
      <span className="sr-only">{label}</span>
      <motion.span
        aria-hidden
        key={seed}
        initial={{ opacity: 0.2 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.4 }}
      >
        0x{cipherText(seed, length)}
      </motion.span>
    </p>
  );
}

const Sign = ({ icon: Icon }: { icon: typeof Minus }) => (
  <span className="mx-auto flex size-9 shrink-0 items-center justify-center rounded-full bg-accent text-accent-foreground">
    <Icon aria-hidden className="size-4" />
  </span>
);

function Computation({ amount }: { amount: bigint | null }) {
  const operand = (title: string, seed: string, delay: number, result = false) => (
    <motion.div
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ ...settle, delay }}
      className={cn(
        "min-w-0 flex-1 rounded-md border bg-surface p-4 shadow-card",
        result && "border-accent shadow-raised",
      )}
    >
      <p className="mb-2.5 text-sm font-semibold">{title}</p>
      <Block seed={seed} length={20} label="Encrypted" />
    </motion.div>
  );
  return (
    <div>
      <p className="text-sm text-muted-foreground">What the token contract works with</p>
      <div className="mt-5 flex flex-col items-stretch gap-3 md:flex-row md:items-center">
        {operand("Treasury balance", "balance", 0.05)}
        <Sign icon={Minus} />
        {operand("This payment", `${amount}`, 0.2)}
        <Sign icon={Equal} />
        {operand("New balance", `after ${amount}`, 0.45, true)}
      </div>
      <p className="mt-6 max-w-xl text-sm text-muted-foreground">
        This is fully homomorphic encryption, provided by the Zama Protocol: arithmetic on numbers
        that stay encrypted from start to finish.
      </p>
    </div>
  );
}

function Decryption({ amount }: { amount: bigint | null }) {
  const [status, setStatus] = useState<"sealed" | "decrypting" | "revealed">("sealed");
  useEffect(() => {
    if (status !== "decrypting") return;
    const timer = setTimeout(() => setStatus("revealed"), 1200);
    return () => clearTimeout(timer);
  }, [status]);

  const card = (icon: ReactNode, title: string, body: ReactNode, footer: ReactNode) => (
    <div className="flex min-w-0 flex-col rounded-lg border bg-surface p-5 shadow-card">
      <p className="flex items-center gap-2.5 text-sm font-semibold">
        {icon} {title}
      </p>
      <div className="my-6 min-h-10">{body}</div>
      <div className="mt-auto flex min-h-11 items-center">{footer}</div>
    </div>
  );
  const size = "font-display text-2xl font-semibold sm:text-3xl";
  return (
    <div className="grid gap-4 md:grid-cols-2">
      {card(
        <UserRound aria-hidden className="size-4 text-accent-text" />,
        `${recipient.name}, who was paid`,
        <ConfidentialAmount
          {...SAMPLE_TOKEN}
          className={size}
          value={status === "revealed" ? { status, amount: amount ?? 0n } : { status }}
        />,
        <Button
          variant={status === "revealed" ? "outline" : "accent"}
          aria-disabled={status === "decrypting"}
          onClick={() => setStatus(status === "revealed" ? "sealed" : "decrypting")}
        >
          <KeyRound aria-hidden />
          {status === "sealed"
            ? "Sign and open"
            : status === "decrypting"
              ? "Opening…"
              : "Close it again"}
        </Button>,
      )}
      {card(
        <UsersRound aria-hidden className="size-4 text-muted-foreground" />,
        "Everyone else",
        <span className={cn("relative inline-block w-44", size)}>
          <span className="sr-only">Encrypted amount</span>
          <span aria-hidden className="invisible">
            0
          </span>
          <Ciphertext />
        </span>,
        <p className="text-sm text-muted-foreground">
          The contract has not given them access, so a signature gets them nothing.
        </p>,
      )}
    </div>
  );
}
