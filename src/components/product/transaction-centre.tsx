"use client";

import { ArrowUpRight, ChevronRight, RefreshCw, Search, ShieldAlert } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import type { Route } from "next";
import Link from "next/link";
import { type ReactNode, useState } from "react";
import { glide, settle } from "@/components/motion/transitions";
import { Button } from "@/components/ui/button";
import { PageButtons, usePages } from "@/components/ui/paged-list";
import { SearchField } from "@/components/ui/search-field";
import { Sheet, SheetContent } from "@/components/ui/sheet";
import { Tabs } from "@/components/ui/tabs";
import { ConfidentialAmount } from "./confidential-amount";
import { type PaymentStatus, PaymentStatusBadge } from "./payment-status";
import { Avatar, Person } from "./person";
import { TransactionTimeline } from "./transaction-timeline";

export type TransactionRecord = {
  id: string;
  payee: { name: string; detail: string; address: string };
  run: string;
  status: PaymentStatus;
  /** The stage it is at, or stopped at. See PAYMENT_STAGES. */
  stage: number;
  /** Null for someone who may not decrypt it. */
  amount: bigint | null;
  at: string;
  /** Null until the network has it, and always for a simulation. */
  hash: string | null;
  /** Where it can be acted on. */
  href?: Route;
  failure?: { title: string; detail: string; next: string; retry: boolean };
};

const FILTERS: readonly { value: string; label: string; statuses?: readonly PaymentStatus[] }[] = [
  { value: "all", label: "All" },
  {
    value: "moving",
    label: "In progress",
    statuses: [
      "awaiting-approval",
      "awaiting-signature",
      "ready",
      "sending",
      "encrypting",
      "confirming",
    ],
  },
  { value: "attention", label: "Needs you", statuses: ["underfunded", "failed", "unchecked"] },
  { value: "paid", label: "Paid", statuses: ["paid"] },
];

/** Every payment with where it has got to. Opening one explains it, and what can be done. */
export function TransactionCentre({
  transactions,
  symbol,
  decimals,
  explorer,
  simulated = false,
}: {
  transactions: readonly TransactionRecord[];
  symbol: string;
  decimals: number;
  /** Where transactions can be looked up, without a trailing slash. */
  explorer: string;
  /** For invented records, which never have a transaction. */
  simulated?: boolean;
}) {
  const [filter, setFilter] = useState("all");
  const [query, setQuery] = useState("");
  const [opened, setOpened] = useState<TransactionRecord | null>(null);
  const [open, setOpen] = useState(false);

  const inFilter = (value: string) => {
    const statuses = FILTERS.find((option) => option.value === value)?.statuses;
    return transactions.filter(({ status }) => !statuses || statuses.includes(status));
  };
  const wanted = query.trim().toLowerCase();
  const shown = inFilter(filter).filter(({ payee, run }) =>
    `${payee.name} ${payee.address} ${run}`.toLowerCase().includes(wanted),
  );

  const { shown: visible, setPage, bar } = usePages(shown, 10);

  return (
    <div data-paged>
      <div className="flex flex-col gap-3 border-b p-4 sm:p-5 lg:flex-row lg:items-center lg:justify-between">
        <Tabs
          label="Show payments"
          value={filter}
          onValueChange={(next) => {
            setFilter(next);
            setPage(1);
          }}
          tabs={FILTERS.map(({ value, label }) => ({
            value,
            label: (
              <>
                {label}{" "}
                <span className="text-xs text-muted-foreground tabular-nums">
                  {inFilter(value).length}
                </span>
              </>
            ),
          }))}
        />
        <SearchField
          label="Search payments"
          placeholder="Name, address or run"
          value={query}
          onValueChange={(next) => {
            setQuery(next);
            setPage(1);
          }}
          className="lg:w-64"
        />
      </div>
      <ul className="divide-y">
        <AnimatePresence initial={false} mode="popLayout">
          {visible.map((transaction) => (
            <motion.li
              key={transaction.id}
              layout="position"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, transition: { duration: 0.12 } }}
              transition={glide}
            >
              <button
                type="button"
                onClick={() => {
                  setOpened(transaction);
                  setOpen(true);
                }}
                className="group grid w-full grid-cols-[1fr_auto] items-center gap-x-4 gap-y-2 px-4 py-3.5 text-left text-sm transition-colors hover:bg-muted/60 sm:grid-cols-[1fr_5.5rem_9.5rem_10rem] sm:px-5"
              >
                <Person name={transaction.payee.name} detail={transaction.run} />
                <span className="hidden text-muted-foreground sm:block">{transaction.at}</span>
                <span className="justify-self-end">
                  <PaymentStatusBadge status={transaction.status} />
                </span>
                <span className="col-span-2 flex items-center justify-between gap-2 sm:col-span-1 sm:justify-end">
                  <span className="text-xs text-muted-foreground sm:hidden">{transaction.at}</span>
                  <Amount transaction={transaction} symbol={symbol} decimals={decimals} />
                  <ChevronRight
                    aria-hidden
                    className="hidden size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5 sm:block"
                  />
                </span>
              </button>
            </motion.li>
          ))}
        </AnimatePresence>
      </ul>
      <PageButtons {...bar} label="Pages of payments" />
      {shown.length === 0 ? (
        <p className="flex items-center justify-center gap-2 px-5 py-14 text-sm text-muted-foreground">
          <Search aria-hidden className="size-4" /> No payment matches that.
        </p>
      ) : null}

      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent title="Payment" side="right">
          {opened ? (
            <Detail
              transaction={opened}
              explorer={explorer}
              simulated={simulated}
              amount={<Amount transaction={opened} symbol={symbol} decimals={decimals} />}
            />
          ) : null}
        </SheetContent>
      </Sheet>
    </div>
  );
}

function Amount({
  transaction: { amount },
  symbol,
  decimals,
}: {
  transaction: TransactionRecord;
  symbol: string;
  decimals: number;
}) {
  return (
    <ConfidentialAmount
      symbol={symbol}
      decimals={decimals}
      value={amount === null ? { status: "sealed" } : { status: "revealed", amount }}
      className="font-medium"
    />
  );
}

function Detail({
  transaction: { payee, run, status, stage, at, hash, failure, href },
  explorer,
  simulated,
  amount,
}: {
  transaction: TransactionRecord;
  explorer: string;
  simulated: boolean;
  amount: ReactNode;
}) {
  return (
    <div className="space-y-6 px-3 pb-4">
      <div className="flex items-center gap-4">
        <Avatar name={payee.name} size="md" />
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold">{payee.name}</p>
          <p className="truncate text-sm text-muted-foreground">{payee.detail}</p>
        </div>
        <PaymentStatusBadge status={status} />
      </div>
      {failure ? (
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={settle}
          className="rounded-md bg-warning-soft p-4 text-sm"
        >
          <p className="flex items-center gap-2 font-semibold text-warning">
            <ShieldAlert aria-hidden className="size-4 shrink-0" /> {failure.title}
          </p>
          <p className="mt-1.5">{failure.detail}</p>
          <p className="mt-3 flex items-start gap-2 border-t border-warning/20 pt-3 font-medium">
            <RefreshCw aria-hidden className="mt-0.5 size-4 shrink-0" />
            <span>
              {failure.retry ? "Can be tried again. " : "Cannot be tried again. "}
              <span className="font-normal">{failure.next}</span>
            </span>
          </p>
        </motion.div>
      ) : null}
      <dl className="divide-y border-y text-sm">
        <Row term="Amount">{amount}</Row>
        <Row term="For">{run}</Row>
        <Row term="Paid to">
          <span className="font-mono text-xs break-all">{payee.address}</span>
        </Row>
        <Row term="Updated">{at}</Row>
        <Row term="Transaction">
          {hash ? (
            <a
              href={`${explorer}/tx/${hash}`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 font-mono text-xs text-accent-text underline underline-offset-4"
            >
              {hash.slice(0, 10)}…{hash.slice(-6)}
              <ArrowUpRight aria-hidden className="size-3" />
              <span className="sr-only">Opens the block explorer</span>
            </a>
          ) : (
            <span className="text-muted-foreground">
              {simulated ? "None: this is a simulation" : "None yet"}
            </span>
          )}
        </Row>
      </dl>
      {href ? (
        <Button asChild variant="accent" className="w-full">
          <Link href={href}>Open payment</Link>
        </Button>
      ) : null}
      <TransactionTimeline current={stage} failed={failure !== undefined} />
    </div>
  );
}

function Row({ term, children }: { term: string; children: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-4 py-3">
      <dt className="text-muted-foreground">{term}</dt>
      <dd className="text-right">{children}</dd>
    </div>
  );
}
