"use client";

import {
  ArrowLeft,
  ArrowRight,
  Check,
  CircleAlert,
  CircleCheck,
  CircleDashed,
  Plus,
  TriangleAlert,
  Undo2,
  UsersRound,
} from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import type { Route } from "next";
import Link from "next/link";
import { type ReactNode, useId, useState } from "react";
import { glide, settle } from "@/components/motion/transitions";
import { ConfidentialAmount } from "@/components/product/confidential-amount";
import { Avatar, Person } from "@/components/product/person";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { controlStyles, Field } from "@/components/ui/field";
import { PageButtons, PagedList, usePages } from "@/components/ui/paged-list";
import { SearchField } from "@/components/ui/search-field";
import { StatusBadge } from "@/components/ui/status-badge";
import { Tabs } from "@/components/ui/tabs";
import { PAY_STATES } from "@/features/workforce/pay-state";
import { formatTokenAmount } from "@/lib/token-amount";
import { cn } from "@/lib/utils";
import { type Line, readAllocation, type RunReview, totalOf } from "./allocation";
import type { CycleChange } from "./compare";

const STEPS = ["People", "Amounts", "Review"] as const;

/** Something about the organisation that has to be true before a run could be paid. */
export type Readiness = { label: string; ok: boolean; detail: string; href?: Route };
export type StudioPerson = Pick<
  Line,
  "workerId" | "name" | "detail" | "classification" | "payState"
>;
const NOBODY: ReadonlySet<string> = new Set();

/**
 * Prepares a pay run: who, how much, and what still stands in the way. It holds no data of its own:
 * the page around it keeps the lines and decides what `finish` offers. It cannot approve or pay.
 */
export function PayrollStudio({
  people,
  lines,
  onChange,
  review,
  expected = NOBODY,
  symbol,
  decimals,
  readiness,
  tools,
  comparison,
  summary,
  finish,
  initialStep = 0,
}: {
  people: readonly StudioPerson[];
  lines: readonly Line[];
  onChange: (lines: Line[]) => void;
  review: RunReview;
  /** People a plan put here. They are left out with a reason, never quietly dropped. */
  expected?: ReadonlySet<string>;
  symbol: string;
  decimals: number;
  readiness: readonly Readiness[];
  /** Ways to fill in amounts, above the list of them. */
  tools?: ReactNode;
  /** How this run differs from the last one, on the review step. */
  comparison?: ReactNode;
  /** More for the column beside every step. */
  summary?: ReactNode;
  /** What the review step offers once nothing is in the way. */
  finish: ReactNode;
  initialStep?: number;
}) {
  const [step, setStep] = useState(initialStep);
  const change = (workerId: string, changes: Partial<Line>) =>
    onChange(lines.map((line) => (line.workerId === workerId ? { ...line, ...changes } : line)));
  const included = lines.filter(({ excluded }) => excluded === null);

  return (
    <div>
      <StepRail
        step={step}
        done={[included.length > 0, review.ready, false]}
        reachable={lines.length > 0 ? 2 : 0}
        onSelect={setStep}
      />
      <div className="grid lg:grid-cols-[1fr_20rem]">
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
                <ChoosePeople
                  people={people}
                  lines={lines}
                  expected={expected}
                  onChange={onChange}
                  onReason={(id, excluded) => change(id, { excluded })}
                />
              ) : step === 1 ? (
                <>
                  {tools ? <div className="border-b p-4 sm:px-5">{tools}</div> : null}
                  <SetAmounts
                    lines={included}
                    changes={review.changes}
                    symbol={symbol}
                    decimals={decimals}
                    onChange={change}
                  />
                </>
              ) : (
                <Review
                  lines={lines}
                  review={review}
                  comparison={comparison}
                  symbol={symbol}
                  decimals={decimals}
                >
                  {finish}
                </Review>
              )}
            </motion.div>
          </AnimatePresence>
        </div>
        <Summary
          review={review}
          readiness={readiness}
          symbol={symbol}
          decimals={decimals}
          extra={summary}
        >
          <div className="flex gap-2">
            {step > 0 ? (
              <Button variant="outline" onClick={() => setStep(step - 1)}>
                <ArrowLeft aria-hidden /> Back
              </Button>
            ) : null}
            {step < 2 ? (
              <Button
                className="flex-1"
                disabled={lines.length === 0}
                onClick={() => setStep(step + 1)}
              >
                {step === 0 ? "Set amounts" : "Review run"} <ArrowRight aria-hidden />
              </Button>
            ) : null}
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

/** Someone who can be picked. Ticked or not, the card says when they cannot be paid yet. */
export function PersonOption({
  person: { name, detail, payState },
  checked,
  onChange,
}: {
  person: StudioPerson;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  const { reason } = PAY_STATES[payState];
  return (
    <label
      className={cn(
        "flex min-h-17 cursor-pointer items-center gap-3 rounded-md border bg-surface px-3.5 py-3 text-sm transition-[border-color,background-color,box-shadow] duration-200 hover:border-input has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ring",
        checked && "border-accent bg-accent-soft hover:border-accent",
      )}
    >
      <input
        type="checkbox"
        className="sr-only"
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
      />
      <Avatar name={name} />
      <span className="min-w-0 flex-1">
        <span className="block truncate font-medium">{name}</span>
        <span
          className={cn("block truncate text-xs text-muted-foreground", reason && "text-warning")}
        >
          {reason ? reason[0]!.toUpperCase() + reason.slice(1) : detail}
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
  );
}

/** A searchable grid of people, by whether they are employed or contracted. */
export function PeoplePicker({
  people,
  selected,
  onToggle,
}: {
  people: readonly StudioPerson[];
  selected: ReadonlySet<string>;
  onToggle: (people: StudioPerson[], add: boolean) => void;
}) {
  const [kind, setKind] = useState<(typeof KINDS)[number]["value"]>("all");
  const [query, setQuery] = useState("");
  const wanted = query.trim().toLowerCase();
  const shown = people.filter(
    (person) =>
      (kind === "all" || person.classification === kind) &&
      `${person.name} ${person.detail}`.toLowerCase().includes(wanted),
  );
  const { shown: visible, setPage, bar } = usePages(shown, 12);
  const payable = shown.filter(({ payState }) => PAY_STATES[payState].reason === null);
  const allChosen = payable.length > 0 && payable.every(({ workerId }) => selected.has(workerId));
  return (
    <>
      <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
        <Tabs
          label="Who to show"
          tabs={KINDS}
          value={kind}
          onValueChange={(next) => {
            setKind(next);
            setPage(1);
          }}
        />
        <SearchField
          label="Search people"
          placeholder="Name or role"
          value={query}
          onValueChange={(next) => {
            setQuery(next);
            setPage(1);
          }}
          className="flex-1 sm:min-w-44"
        />
      </div>
      <div className="mt-4 flex min-h-9 items-center justify-between gap-3 text-sm text-muted-foreground">
        <span>
          {selected.size} of {people.length} chosen
        </span>
        <Button
          variant="ghost"
          size="sm"
          disabled={payable.length === 0}
          onClick={() => onToggle(payable, !allChosen)}
        >
          {allChosen ? `Clear these ${payable.length}` : "Choose all who can be paid"}
        </Button>
      </div>
      <div data-paged>
        <ul className="mt-2 grid gap-2 sm:grid-cols-2">
          <AnimatePresence initial={false} mode="popLayout">
            {visible.map((person) => (
              <motion.li
                key={person.workerId}
                layout
                initial={{ opacity: 0, scale: 0.96 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.96 }}
                transition={glide}
              >
                <PersonOption
                  person={person}
                  checked={selected.has(person.workerId)}
                  onChange={(add) => onToggle([person], add)}
                />
              </motion.li>
            ))}
          </AnimatePresence>
        </ul>
        <PageButtons {...bar} label="Pages of people" className="mt-3 px-0 sm:px-0" />
      </div>
      {shown.length === 0 ? (
        <EmptyState compact icon={UsersRound} title="Nobody here">
          <p>Nobody matches this search.</p>
        </EmptyState>
      ) : null}
    </>
  );
}

function ChoosePeople({
  people,
  lines,
  expected,
  onChange,
  onReason,
}: {
  people: readonly StudioPerson[];
  lines: readonly Line[];
  expected: ReadonlySet<string>;
  onChange: (lines: Line[]) => void;
  onReason: (workerId: string, reason: string | null) => void;
}) {
  const known = new Map(lines.map((line) => [line.workerId, line]));
  const selected = new Set(
    lines.filter(({ excluded }) => excluded === null).map(({ workerId }) => workerId),
  );
  const leftOut = lines.filter(({ excluded }) => excluded !== null);
  const toggle = (chosen: StudioPerson[], add: boolean) => {
    const ids = new Set(chosen.map(({ workerId }) => workerId));
    if (!add) {
      return onChange(
        lines.flatMap((line) =>
          !ids.has(line.workerId)
            ? [line]
            : expected.has(line.workerId)
              ? [{ ...line, excluded: "" }]
              : [],
        ),
      );
    }
    onChange([
      ...lines.map((line) => (ids.has(line.workerId) ? { ...line, excluded: null } : line)),
      ...chosen
        .filter(({ workerId }) => !known.has(workerId))
        .map(({ workerId, name, detail, classification, payState }) => ({
          ...{ workerId, name, detail, classification, payState },
          ...{ base: "", bonus: "", adjustment: "", note: "", excluded: null },
        })),
    ]);
  };

  return (
    <div className="p-4 sm:p-5">
      <PeoplePicker people={people} selected={selected} onToggle={toggle} />
      <AnimatePresence initial={false}>
        {leftOut.length > 0 ? (
          <motion.section
            aria-labelledby="left-out"
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={settle}
            className="-mx-1.5 overflow-hidden px-1.5 pb-1.5"
          >
            <h2 id="left-out" className="mt-7 font-sans text-sm font-semibold">
              Left out of this run
            </h2>
            <p className="mt-0.5 text-sm text-muted-foreground">
              They expect to be paid, so the reason stays on record.
            </p>
            <PagedList className="mt-3 divide-y rounded-md border">
              {leftOut.map((line) => (
                <li
                  key={line.workerId}
                  className="flex flex-col gap-3 p-3.5 text-sm sm:flex-row sm:items-center"
                >
                  <span className="min-w-0 sm:w-52">
                    <Person name={line.name} detail={line.detail} />
                  </span>
                  <input
                    aria-label={`Why ${line.name} is left out`}
                    placeholder="Reason, such as unpaid leave"
                    maxLength={200}
                    value={line.excluded ?? ""}
                    aria-invalid={line.excluded?.trim() === "" || undefined}
                    onChange={(event) => onReason(line.workerId, event.target.value)}
                    className={cn(controlStyles, "flex-1")}
                  />
                  <Button variant="ghost" size="sm" onClick={() => onReason(line.workerId, null)}>
                    <Undo2 aria-hidden /> Put back
                  </Button>
                </li>
              ))}
            </PagedList>
          </motion.section>
        ) : null}
      </AnimatePresence>
    </div>
  );
}

function ChangeBadge({ change }: { change: CycleChange | undefined }) {
  if (!change || change.kind === "missing") return null;
  if (change.kind === "new") return <StatusBadge tone="neutral">New</StatusBadge>;
  const { percent, unusual } = change;
  return (
    <StatusBadge tone={unusual ? "warning" : "neutral"}>
      {percent === 0 ? "Slightly different" : `${percent > 0 ? "+" : "−"}${Math.abs(percent)}%`}
    </StatusBadge>
  );
}

/** An amount in the token, typed. */
export function AmountInput({
  label,
  symbol,
  value,
  invalid = false,
  describedBy,
  onChange,
}: {
  label: string;
  symbol: string;
  value: string;
  invalid?: boolean;
  describedBy?: string;
  onChange: (value: string) => void;
}) {
  return (
    <div className="relative">
      <input
        aria-label={`${label}, in ${symbol}`}
        inputMode="decimal"
        autoComplete="off"
        placeholder="0.00"
        value={value}
        aria-invalid={invalid || undefined}
        aria-describedby={describedBy}
        onChange={(event) => onChange(event.target.value)}
        className={cn(controlStyles, "pr-25 text-right tabular-nums")}
      />
      <span
        aria-hidden
        className="pointer-events-none absolute inset-y-0 right-3.5 flex items-center text-xs text-muted-foreground"
      >
        {symbol}
      </span>
    </div>
  );
}

function SetAmounts({
  lines,
  changes,
  symbol,
  decimals,
  onChange,
}: {
  lines: readonly Line[];
  changes: readonly CycleChange[];
  symbol: string;
  decimals: number;
  onChange: (workerId: string, changes: Partial<Line>) => void;
}) {
  const changeOf = new Map(changes.map((change) => [change.workerId, change]));
  if (lines.length === 0) {
    return (
      <EmptyState icon={UsersRound} title="Nobody to pay yet">
        <p>Go back a step and choose at least one person.</p>
      </EmptyState>
    );
  }
  return (
    <PagedList size={20} className="divide-y">
      {lines.map((line) => (
        <AmountRow
          key={line.workerId}
          line={line}
          change={changeOf.get(line.workerId)}
          symbol={symbol}
          decimals={decimals}
          onChange={(changed) => onChange(line.workerId, changed)}
        />
      ))}
    </PagedList>
  );
}

function AmountRow({
  line,
  change,
  symbol,
  decimals,
  onChange,
}: {
  line: Line;
  change: CycleChange | undefined;
  symbol: string;
  decimals: number;
  onChange: (changes: Partial<Line>) => void;
}) {
  const id = useId();
  const extras = line.bonus !== "" || line.adjustment !== "" || line.note !== "";
  const [open, setOpen] = useState(extras);
  const read = readAllocation(line, decimals);
  const untouched = line.base.trim() === "" && !extras;
  const problem = read.ok || untouched ? null : read.problem;
  return (
    <li className="px-4 py-4 text-sm sm:px-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <span className="flex min-w-0 flex-1 items-center justify-between gap-3">
          <Person name={line.name} detail={line.detail} />
          <span className="flex shrink-0 items-center gap-2">
            {line.imported ? <StatusBadge tone="neutral">From file</StatusBadge> : null}
            <ChangeBadge change={change} />
          </span>
        </span>
        <div className="flex items-center gap-2 sm:w-68">
          <div className="min-w-0 flex-1">
            <AmountInput
              label={`Regular pay for ${line.name}`}
              symbol={symbol}
              value={line.base}
              invalid={problem !== null}
              describedBy={problem ? `${id}-problem` : undefined}
              onChange={(base) => onChange({ base, imported: false })}
            />
          </div>
          <Button
            variant="ghost"
            size="icon"
            aria-expanded={open}
            aria-controls={`${id}-extras`}
            aria-label={`Bonus or adjustment for ${line.name}`}
            title="Bonus or adjustment"
            onClick={() => setOpen(!open)}
          >
            <Plus aria-hidden className={cn("transition-transform", open && "rotate-45")} />
          </Button>
        </div>
      </div>
      <AnimatePresence initial={false}>
        {open ? (
          <motion.div
            id={`${id}-extras`}
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ ...settle, duration: 0.3 }}
            className="-mx-1.5 overflow-hidden px-1.5 pb-1.5"
          >
            <div className="mt-3 grid gap-3 rounded-md border bg-subtle p-3.5 sm:grid-cols-2">
              <div className="space-y-1.5">
                <span aria-hidden className="block font-medium">
                  Bonus
                </span>
                <AmountInput
                  label={`Bonus for ${line.name}`}
                  symbol={symbol}
                  value={line.bonus}
                  onChange={(bonus) => onChange({ bonus, imported: false })}
                />
              </div>
              <div className="space-y-1.5">
                <span aria-hidden className="block font-medium">
                  Adjustment <span className="text-muted-foreground">(− takes off)</span>
                </span>
                <AmountInput
                  label={`Adjustment for ${line.name}, with a minus to take off`}
                  symbol={symbol}
                  value={line.adjustment}
                  onChange={(adjustment) => onChange({ adjustment, imported: false })}
                />
              </div>
              <div className="sm:col-span-2">
                <Field
                  label="What it is for"
                  aria-label={`What the bonus or adjustment for ${line.name} is for`}
                  placeholder="Such as year-end bonus, or two days of overtime"
                  maxLength={200}
                  value={line.note}
                  onChange={(event) => onChange({ note: event.target.value })}
                />
              </div>
              {read.ok ? (
                <p className="flex justify-between border-t pt-3 sm:col-span-2">
                  <span className="text-muted-foreground">Together</span>
                  <span className="font-semibold tabular-nums">
                    {formatTokenAmount(totalOf(read.allocation), decimals)} {symbol}
                  </span>
                </p>
              ) : null}
            </div>
          </motion.div>
        ) : null}
      </AnimatePresence>
      {problem ? (
        <p id={`${id}-problem`} className="mt-2 animate-fade-in text-xs text-danger sm:text-right">
          {line.name} {problem}.
        </p>
      ) : null}
    </li>
  );
}

function Review({
  lines,
  review: { issues },
  comparison,
  symbol,
  decimals,
  children,
}: {
  lines: readonly Line[];
  review: RunReview;
  comparison?: ReactNode;
  symbol: string;
  decimals: number;
  children: ReactNode;
}) {
  return (
    <div>
      {issues.length > 0 ? <IssueList issues={issues} /> : null}
      {comparison ? <div className="border-b p-4 sm:p-5">{comparison}</div> : null}
      <PagedList size={20} className="divide-y">
        {lines.map((line) => {
          const read = readAllocation(line, decimals);
          const parts = [
            line.bonus && `bonus ${line.bonus}`,
            line.adjustment && `adjustment ${line.adjustment}`,
          ].filter(Boolean);
          return (
            <li
              key={line.workerId}
              className="flex items-center justify-between gap-3 px-4 py-3.5 text-sm sm:px-5"
            >
              <span className={cn("min-w-0", line.excluded !== null && "opacity-65")}>
                <Person
                  name={line.name}
                  detail={
                    line.excluded !== null
                      ? line.excluded || "No reason yet"
                      : parts.length > 0
                        ? `Regular ${line.base || "0"}, ${parts.join(", ")}: ${line.note}`
                        : line.detail
                  }
                />
              </span>
              {line.excluded !== null ? (
                <StatusBadge tone="neutral">Left out</StatusBadge>
              ) : read.ok ? (
                <ConfidentialAmount
                  symbol={symbol}
                  decimals={decimals}
                  value={{ status: "revealed", amount: totalOf(read.allocation) }}
                  className="shrink-0 font-medium"
                />
              ) : (
                <StatusBadge tone="danger">No amount</StatusBadge>
              )}
            </li>
          );
        })}
      </PagedList>
      {children ? <div className="border-t p-4 sm:p-5">{children}</div> : null}
    </div>
  );
}

/** What stands in the way first, then what is only worth a look. */
export function IssueList({ issues }: { issues: RunReview["issues"] }) {
  const sorted = [...issues].sort((a, b) => a.level.localeCompare(b.level));
  return (
    <PagedList
      size={6}
      className="space-y-2 border-b p-4 text-sm sm:p-5"
      barClassName="border-t-0 border-b"
    >
      {sorted.map(({ workerId, name, level, message }) => (
        <li
          key={`${workerId}${message}`}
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
          <span>
            {name} {message}.
          </span>
        </li>
      ))}
    </PagedList>
  );
}

export function ReadinessList({ checks }: { checks: readonly Readiness[] }) {
  return (
    <ul className="space-y-3 text-sm">
      {checks.map(({ label, ok, detail, href }) => {
        const Icon = ok ? CircleCheck : CircleDashed;
        return (
          <li key={label} className="flex gap-2.5">
            <Icon
              aria-hidden
              className={cn("mt-0.5 size-4 shrink-0 text-muted-foreground", ok && "text-success")}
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
  );
}

function Summary({
  review: { included, valid, withoutWallet, total, issues },
  readiness,
  symbol,
  decimals,
  extra,
  children,
}: {
  review: RunReview;
  readiness: readonly Readiness[];
  symbol: string;
  decimals: number;
  extra?: ReactNode;
  children: ReactNode;
}) {
  const blockers = issues.filter(({ level }) => level === "blocker").length;
  const flagged = new Set(issues.map(({ workerId }) => workerId)).size;
  const checks: Readiness[] = [
    {
      label: "People and amounts",
      ok: included > 0 && blockers === 0,
      detail:
        included === 0
          ? "Nobody chosen yet"
          : blockers === 0
            ? issues.length === 0
              ? "Nothing to fix"
              : "Nothing in the way, some things to look at"
            : `${blockers} to fix`,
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
        <p className="mt-1 text-xs text-muted-foreground">Only the payroll team sees this total.</p>
      </div>
      <dl className="grid grid-cols-2 gap-x-4 gap-y-3 border-t pt-5 text-sm">
        <Count term="In this run" value={included} />
        <Count term="Can be paid" value={valid} />
        <Count term="Flagged" value={flagged} attention />
        <Count term="Without a wallet" value={withoutWallet} attention />
      </dl>
      {extra ? <div className="border-t pt-5">{extra}</div> : null}
      <div className="border-t pt-5">
        <h2 className="mb-3 font-sans text-sm font-semibold">Ready to be paid?</h2>
        <ReadinessList checks={checks} />
      </div>
      <div className="mt-auto">{children}</div>
    </aside>
  );
}

const Count = ({
  term,
  value,
  attention = false,
}: {
  term: string;
  value: number;
  attention?: boolean;
}) => (
  <div>
    <dt className="text-xs text-muted-foreground">{term}</dt>
    <dd
      className={cn(
        "mt-0.5 font-display text-xl font-semibold tabular-nums",
        attention && value > 0 && "text-warning",
      )}
    >
      {value}
    </dd>
  </div>
);
