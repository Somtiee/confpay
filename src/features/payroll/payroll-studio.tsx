"use client";

import {
  ArrowLeft,
  ArrowRight,
  Check,
  CircleAlert,
  CircleCheck,
  CircleDashed,
  RotateCcw,
  TriangleAlert,
  UsersRound,
} from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import type { Route } from "next";
import Link from "next/link";
import { type ReactNode, useState } from "react";
import { glide, settle } from "@/components/motion/transitions";
import { ConfidentialAmount } from "@/components/product/confidential-amount";
import { Avatar, Person } from "@/components/product/person";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { controlStyles } from "@/components/ui/field";
import { SearchField } from "@/components/ui/search-field";
import { StatusBadge } from "@/components/ui/status-badge";
import { Tabs } from "@/components/ui/tabs";
import { cn } from "@/lib/utils";
import { type DraftReview, type Payee, reviewDraft } from "./draft";

const STEPS = ["Choose people", "Set amounts", "Review"] as const;

/** Something about the organisation that has to be true before a run could be sent. */
export type Readiness = { label: string; ok: boolean; detail: string; href?: Route };

/**
 * Prepares a pay run: who, how much, and what still stands in the way. It keeps the draft in this
 * tab and reports it to `finish`, which decides what happens next. It cannot approve, sign or send.
 */
export function PayrollStudio({
  payees,
  initialAmounts = {},
  symbol,
  decimals,
  readiness,
  finish,
}: {
  payees: readonly Payee[];
  /** What to start with, by payee ID. */
  initialAmounts?: Readonly<Record<string, string>>;
  symbol: string;
  decimals: number;
  readiness: readonly Readiness[];
  /** What the review step offers once the draft itself has no problems. */
  finish: (review: DraftReview, restart: () => void) => ReactNode;
}) {
  const [step, setStep] = useState(0);
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
  const [amounts, setAmounts] = useState<Readonly<Record<string, string>>>(initialAmounts);
  const chosen = new Map([...selected].map((id) => [id, amounts[id] ?? ""]));
  const review = reviewDraft(payees, chosen, decimals);
  const restart = () => {
    setStep(0);
    setSelected(new Set());
    setAmounts(initialAmounts);
  };

  return (
    <div>
      <StepRail
        step={step}
        done={[selected.size > 0, review.ready, false]}
        reachable={selected.size > 0 ? 2 : 0}
        onSelect={setStep}
      />
      <div className="grid lg:grid-cols-[1fr_19rem]">
        <div className="min-w-0 overflow-hidden lg:border-r">
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={step}
              initial={{ opacity: 0, x: 18 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -18, transition: { duration: 0.12 } }}
              transition={{ ...settle, duration: 0.35 }}
            >
              {step === 0 ? (
                <ChoosePeople payees={payees} selected={selected} onChange={setSelected} />
              ) : step === 1 ? (
                <SetAmounts
                  review={review}
                  amounts={amounts}
                  symbol={symbol}
                  onChange={(id, amount) => setAmounts({ ...amounts, [id]: amount })}
                />
              ) : (
                <Review review={review} symbol={symbol} decimals={decimals}>
                  {review.ready ? finish(review, restart) : null}
                </Review>
              )}
            </motion.div>
          </AnimatePresence>
        </div>
        <Summary review={review} readiness={readiness} symbol={symbol} decimals={decimals}>
          <div className="flex gap-2">
            {step > 0 ? (
              <Button variant="outline" onClick={() => setStep(step - 1)}>
                <ArrowLeft aria-hidden /> Back
              </Button>
            ) : null}
            {step < 2 ? (
              <Button
                className="flex-1"
                disabled={selected.size === 0}
                onClick={() => setStep(step + 1)}
              >
                {step === 0 ? "Set amounts" : "Review run"} <ArrowRight aria-hidden />
              </Button>
            ) : (
              <Button variant="ghost" className="flex-1" onClick={restart}>
                <RotateCcw aria-hidden /> Start over
              </Button>
            )}
          </div>
        </Summary>
      </div>
    </div>
  );
}

function StepRail({
  step,
  done: finished,
  reachable,
  onSelect,
}: {
  step: number;
  /** Which steps have nothing left to do. */
  done: readonly boolean[];
  reachable: number;
  onSelect: (step: number) => void;
}) {
  return (
    <ol className="grid grid-cols-3 border-b">
      {STEPS.map((title, index) => {
        const done = index < step && finished[index];
        return (
          <li key={title}>
            <button
              type="button"
              disabled={index > reachable}
              aria-current={index === step ? "step" : undefined}
              onClick={() => onSelect(index)}
              className={cn(
                "relative flex min-h-14 w-full flex-col items-center justify-center gap-1 px-2 py-2.5 text-xs text-muted-foreground transition-colors enabled:hover:text-foreground sm:flex-row sm:gap-2.5 sm:text-sm",
                index === step && "font-semibold text-foreground",
              )}
            >
              <span
                className={cn(
                  "flex size-6 shrink-0 items-center justify-center rounded-full border text-xs tabular-nums transition-colors",
                  done && "border-transparent bg-success-soft text-success",
                  index === step && "border-transparent bg-accent text-accent-foreground",
                )}
              >
                {done ? <Check aria-hidden className="size-3.5" strokeWidth={2.5} /> : index + 1}
              </span>
              {title}
              {index === step ? (
                <motion.span
                  aria-hidden
                  layoutId="studio-step"
                  transition={glide}
                  className="absolute inset-x-0 -bottom-px h-0.5 bg-accent"
                />
              ) : null}
            </button>
          </li>
        );
      })}
    </ol>
  );
}

const KINDS = [
  { value: "all", label: "Everyone" },
  { value: "employee", label: "Employees" },
  { value: "contractor", label: "Contractors" },
] as const;

function ChoosePeople({
  payees,
  selected,
  onChange,
}: {
  payees: readonly Payee[];
  selected: ReadonlySet<string>;
  onChange: (selected: ReadonlySet<string>) => void;
}) {
  const [kind, setKind] = useState<(typeof KINDS)[number]["value"]>("all");
  const [query, setQuery] = useState("");
  const wanted = query.trim().toLowerCase();
  const shown = payees.filter(
    (payee) =>
      (kind === "all" || payee.kind === kind) &&
      `${payee.name} ${payee.detail}`.toLowerCase().includes(wanted),
  );
  const payable = shown.filter(({ blocker }) => blocker === null);
  const allChosen = payable.length > 0 && payable.every(({ id }) => selected.has(id));
  const toggle = (ids: readonly string[], add: boolean) => {
    const next = new Set(selected);
    for (const id of ids) {
      if (add) next.add(id);
      else next.delete(id);
    }
    onChange(next);
  };

  return (
    <div className="p-4 sm:p-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
        <Tabs label="Who to show" tabs={KINDS} value={kind} onValueChange={setKind} />
        <SearchField
          label="Search people"
          placeholder="Name or role"
          value={query}
          onValueChange={setQuery}
          className="flex-1 sm:min-w-44"
        />
      </div>
      <div className="mt-4 flex min-h-9 items-center justify-between gap-3 text-sm text-muted-foreground">
        <span>
          {selected.size} of {payees.length} chosen
        </span>
        <Button
          variant="ghost"
          size="sm"
          disabled={payable.length === 0}
          onClick={() =>
            toggle(
              payable.map(({ id }) => id),
              !allChosen,
            )
          }
        >
          {allChosen ? "Clear these" : "Choose all shown"}
        </Button>
      </div>
      <ul className="mt-2 grid gap-2 sm:grid-cols-2">
        <AnimatePresence initial={false} mode="popLayout">
          {shown.map((payee) => {
            const checked = selected.has(payee.id);
            return (
              <motion.li
                key={payee.id}
                layout
                initial={{ opacity: 0, scale: 0.96 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.96 }}
                transition={glide}
              >
                <label
                  className={cn(
                    "flex min-h-17 cursor-pointer items-center gap-3 rounded-md border bg-surface px-3.5 py-3 text-sm transition-[border-color,background-color,box-shadow] duration-200 hover:border-input has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ring",
                    checked && "border-accent bg-accent-soft hover:border-accent",
                    payee.blocker && "cursor-not-allowed opacity-75",
                  )}
                >
                  <input
                    type="checkbox"
                    className="sr-only"
                    checked={checked}
                    disabled={payee.blocker !== null}
                    onChange={(event) => toggle([payee.id], event.target.checked)}
                  />
                  <Avatar name={payee.name} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">{payee.name}</span>
                    <span className="block truncate text-xs text-muted-foreground">
                      {payee.blocker
                        ? payee.blocker[0]!.toUpperCase() + payee.blocker.slice(1)
                        : payee.detail}
                    </span>
                  </span>
                  <span
                    aria-hidden
                    className={cn(
                      "flex size-5 shrink-0 items-center justify-center rounded-xs border border-input transition-colors",
                      checked && "border-accent bg-accent text-accent-foreground",
                    )}
                  >
                    {checked ? <Check className="size-3.5" strokeWidth={3} /> : null}
                  </span>
                </label>
              </motion.li>
            );
          })}
        </AnimatePresence>
      </ul>
      {shown.length === 0 ? (
        <EmptyState compact icon={UsersRound} title="Nobody here">
          <p>Nobody matches this search.</p>
        </EmptyState>
      ) : null}
    </div>
  );
}

function SetAmounts({
  review,
  amounts,
  symbol,
  onChange,
}: {
  review: DraftReview;
  amounts: Readonly<Record<string, string>>;
  symbol: string;
  onChange: (id: string, amount: string) => void;
}) {
  return (
    <ul className="divide-y">
      {review.lines.map(({ payee, amount }) => {
        const typed = amounts[payee.id] ?? "";
        const wrong = amount === null && typed.trim() !== "";
        return (
          <li
            key={payee.id}
            className="flex flex-col gap-3 px-4 py-4 text-sm sm:flex-row sm:items-center sm:justify-between sm:px-5"
          >
            <Person name={payee.name} detail={payee.detail} />
            <div className="sm:w-52">
              <div className="relative">
                <input
                  aria-label={`Amount for ${payee.name}, in ${symbol}`}
                  inputMode="decimal"
                  autoComplete="off"
                  placeholder="0.00"
                  value={typed}
                  aria-invalid={wrong || undefined}
                  aria-describedby={wrong ? `${payee.id}-problem` : undefined}
                  onChange={(event) => onChange(payee.id, event.target.value)}
                  className={cn(controlStyles, "pr-20 text-right tabular-nums")}
                />
                <span
                  aria-hidden
                  className="pointer-events-none absolute inset-y-0 right-3.5 flex items-center text-xs text-muted-foreground"
                >
                  {symbol}
                </span>
              </div>
              {wrong ? (
                <p
                  id={`${payee.id}-problem`}
                  className="mt-1.5 animate-fade-in text-xs text-danger"
                >
                  Enter an amount such as 1,250.00
                </p>
              ) : null}
            </div>
          </li>
        );
      })}
    </ul>
  );
}

function Review({
  review: { lines, issues },
  symbol,
  decimals,
  children,
}: {
  review: DraftReview;
  symbol: string;
  decimals: number;
  children: ReactNode;
}) {
  return (
    <div>
      {issues.length > 0 ? (
        <ul className="space-y-2 border-b p-4 text-sm sm:p-5">
          {issues.map(({ payeeId, level, message }) => (
            <li
              key={`${payeeId}${message}`}
              className={cn(
                "flex gap-2.5 rounded-md px-4 py-3",
                level === "blocker" ? "bg-danger-soft text-danger" : "bg-warning-soft text-warning",
              )}
            >
              {level === "blocker" ? (
                <CircleAlert aria-hidden className="mt-0.5 size-4 shrink-0" />
              ) : (
                <TriangleAlert aria-hidden className="mt-0.5 size-4 shrink-0" />
              )}
              {message}
            </li>
          ))}
        </ul>
      ) : null}
      <ul className="divide-y">
        {lines.map(({ payee, amount }) => (
          <li
            key={payee.id}
            className="flex items-center justify-between gap-3 px-4 py-3.5 text-sm sm:px-5"
          >
            <Person name={payee.name} detail={payee.detail} />
            {amount === null ? (
              <StatusBadge tone="danger">No amount</StatusBadge>
            ) : (
              <ConfidentialAmount
                symbol={symbol}
                decimals={decimals}
                value={{ status: "revealed", amount }}
                className="font-medium"
              />
            )}
          </li>
        ))}
      </ul>
      {children ? <div className="border-t p-4 sm:p-5">{children}</div> : null}
    </div>
  );
}

function Summary({
  review: { lines, total, issues },
  readiness,
  symbol,
  decimals,
  children,
}: {
  review: DraftReview;
  readiness: readonly Readiness[];
  symbol: string;
  decimals: number;
  children: ReactNode;
}) {
  const checks: Readiness[] = [
    {
      label: "People and amounts",
      ok: lines.length > 0 && issues.length === 0,
      detail:
        lines.length === 0
          ? "Nobody chosen yet"
          : issues.length === 0
            ? "Nothing to fix"
            : `${issues.length} to fix`,
    },
    ...readiness,
  ];
  return (
    <aside
      aria-label="Run summary"
      className="flex flex-col gap-6 border-t bg-subtle p-5 lg:border-t-0"
    >
      <div>
        <p className="text-sm text-muted-foreground">Total to pay</p>
        <ConfidentialAmount
          symbol={symbol}
          decimals={decimals}
          value={{ status: "revealed", amount: total }}
          className="mt-1 font-display text-2xl font-semibold tracking-tight"
        />
        <p className="mt-1 text-xs text-muted-foreground">
          {lines.length} {lines.length === 1 ? "person" : "people"}. Only the payroll team sees this
          total.
        </p>
      </div>
      <div className="border-t pt-5">
        <h2 className="font-sans text-sm font-semibold">Ready to send?</h2>
        <ul className="mt-3 space-y-3 text-sm">
          {checks.map(({ label, ok, detail, href }) => {
            const Icon = ok ? CircleCheck : CircleDashed;
            return (
              <li key={label} className="flex gap-2.5">
                <Icon
                  aria-hidden
                  className={cn(
                    "mt-0.5 size-4 shrink-0 text-muted-foreground",
                    ok && "text-success",
                  )}
                />
                <span>
                  <span className="block font-medium">
                    {label}
                    <span className="sr-only">{ok ? ", ready" : ", not ready"}</span>
                  </span>
                  <span className="block text-xs text-muted-foreground">
                    {href && !ok ? (
                      <Link href={href} className="text-accent-text underline underline-offset-4">
                        {detail}
                      </Link>
                    ) : (
                      detail
                    )}
                  </span>
                </span>
              </li>
            );
          })}
        </ul>
      </div>
      <div className="mt-auto">{children}</div>
    </aside>
  );
}
