"use client";

import {
  ArrowRight,
  ChevronDown,
  CircleCheck,
  CircleHelp,
  OctagonAlert,
  SearchCheck,
  TriangleAlert,
} from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { type ReactNode, useState } from "react";
import { CopilotActionCard } from "@/components/product/copilot-action-card";
import { PaymentStatusBadge } from "@/components/product/payment-status";
import { Person } from "@/components/product/person";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/ui/status-badge";
import { RunStatusBadge } from "@/features/payroll/run-list";
import { PAY_STATES } from "@/features/workforce/pay-state";
import { formatDate } from "@/lib/format-date";
import { cn } from "@/lib/utils";
import type { Card, ChangeRow, Finding, Option } from "./cards";
import { DraftView } from "./draft-view";
import { MessageView } from "./message-view";

type Of<Kind extends Card["kind"]> = Extract<Card, { kind: Kind }>;

export function CardView({
  card,
  organisationId,
  past,
  onOption,
}: {
  card: Card;
  organisationId: string;
  /** Whether something was asked since, which makes an open question old. */
  past: boolean;
  onOption: (option: Option) => void;
}) {
  switch (card.kind) {
    case "draft":
      return <DraftView card={card} organisationId={organisationId} />;
    case "message":
      return <MessageView card={card} organisationId={organisationId} />;
    case "facts":
      return <Facts {...card} />;
    case "people":
      return <People {...card} />;
    case "findings":
      return (
        <CopilotActionCard source="verified" title={card.title}>
          <FindingsBody {...card} clear={card.checked} />
        </CopilotActionCard>
      );
    case "runs":
      return <Runs {...card} />;
    case "paydays":
      return <Paydays {...card} />;
    case "comparison":
      return <Comparison {...card} />;
    case "payments":
      return <Payments {...card} />;
    case "report":
      return <Report {...card} />;
    case "file":
      return <FileCheck {...card} />;
    case "question":
      return <Question {...card} past={past} onOption={onOption} />;
  }
}

const rowLink =
  "flex min-h-14 items-center gap-3 px-4 py-2.5 transition-colors hover:bg-muted/60 focus-visible:-outline-offset-2";
const Empty = ({ children }: { children: ReactNode }) => (
  <p className="flex items-center gap-2.5 px-4 py-4 text-muted-foreground">
    <CircleCheck aria-hidden className="size-4 shrink-0 text-success" />
    {children}
  </p>
);
const More = ({ count, what }: { count: number; what: string }) =>
  count > 0 ? (
    <p className="border-t px-4 py-2.5 text-xs text-muted-foreground">
      And {count} more {what}
    </p>
  ) : null;

/** Shows the first few of a long list, and the rest on request. */
export function Some<Row>({
  rows,
  first = 6,
  what,
  children,
}: {
  rows: readonly Row[];
  first?: number;
  what: string;
  children: (row: Row) => ReactNode;
}) {
  const [all, setAll] = useState(false);
  // One hidden row would take as much room as the button that shows it.
  const cut = !all && rows.length > first + 1;
  return (
    <>
      <ul className="divide-y">{(cut ? rows.slice(0, first) : rows).map(children)}</ul>
      {cut ? (
        <button
          type="button"
          onClick={() => setAll(true)}
          className="flex min-h-11 w-full items-center justify-center gap-1.5 border-t text-xs font-medium text-accent-text transition-colors hover:bg-muted/60 focus-visible:-outline-offset-2"
        >
          Show all {rows.length} {what} <ChevronDown aria-hidden className="size-3.5" />
        </button>
      ) : null}
    </>
  );
}

function Facts({ title, facts }: Of<"facts">) {
  return (
    <CopilotActionCard source="verified" title={title}>
      <dl className="grid grid-cols-2 gap-px bg-border sm:grid-cols-3">
        {facts.map(({ label, value, attention, href }) => (
          <div key={label} className="relative bg-surface px-4 py-3.5 last:odd:max-sm:col-span-2">
            <dt className="text-xs text-muted-foreground">
              {href ? (
                <Link href={href} className="after:absolute after:inset-0 hover:text-foreground">
                  {label}
                </Link>
              ) : (
                label
              )}
            </dt>
            <dd
              className={cn(
                "mt-1 flex items-center gap-1.5 font-display text-lg font-semibold tabular-nums",
                attention && "text-warning",
              )}
            >
              {attention ? <TriangleAlert aria-hidden className="size-4 shrink-0" /> : null}
              {value}
            </dd>
          </div>
        ))}
      </dl>
    </CopilotActionCard>
  );
}

function People({ title, people, more, empty }: Of<"people">) {
  return (
    <CopilotActionCard source="verified" title={title}>
      {people.length === 0 ? <Empty>{empty}</Empty> : null}
      <Some rows={people} what="people">
        {({ id, name, detail, state, note, href }) => (
          <li key={id}>
            <Link href={href} className={cn(rowLink, "justify-between")}>
              <Person name={name} detail={note ?? detail} />
              <StatusBadge tone={PAY_STATES[state].tone} icon={PAY_STATES[state].icon}>
                {PAY_STATES[state].label}
              </StatusBadge>
            </Link>
          </li>
        )}
      </Some>
      <More count={more} what="in your workforce" />
    </CopilotActionCard>
  );
}

const LEVELS = {
  error: {
    title: "Confirmed problems",
    hint: "Checked against your records",
    icon: OctagonAlert,
    tone: "text-danger",
  },
  look: {
    title: "Worth a look",
    hint: "Unusual, and possibly right. You decide",
    icon: SearchCheck,
    tone: "text-warning",
  },
} as const;

/** What was found, facts first and kept apart from what may well be fine. */
export function FindingsBody({
  findings,
  more = 0,
  clear,
}: {
  findings: readonly Finding[];
  more?: number;
  clear: string;
}) {
  if (findings.length === 0) return <Empty>Nothing found. {clear}</Empty>;
  return (
    <div className="divide-y">
      {(["error", "look"] as const).map((level) => {
        const found = findings.filter((finding) => finding.level === level);
        const { title, hint, icon: Icon, tone } = LEVELS[level];
        return found.length === 0 ? null : (
          <section key={level} aria-label={title}>
            <h4 className="flex flex-wrap items-center gap-x-2 px-4 pt-3.5 pb-1 font-sans text-xs font-semibold">
              <Icon aria-hidden className={cn("size-4", tone)} />
              <span className={tone}>
                {title}, {found.length}
              </span>
              <span className="font-normal text-muted-foreground">{hint}</span>
            </h4>
            <Some rows={found} first={4} what="of them">
              {(finding) => (
                <Found key={`${finding.code}${finding.who}${finding.what}`} {...finding} />
              )}
            </Some>
          </section>
        );
      })}
      <More count={more} what="like these" />
    </div>
  );
}

function Found({ who, href, what, why, fix }: Finding) {
  return (
    <li>
      <details className="group">
        <summary className="flex min-h-12 cursor-pointer list-none items-center gap-3 px-4 py-2.5 transition-colors hover:bg-muted/60 focus-visible:-outline-offset-2 [&::-webkit-details-marker]:hidden">
          <span className="min-w-0 flex-1">
            {who ? <span className="block font-medium">{who}</span> : null}
            <span className={cn("block", who && "text-muted-foreground")}>{what}</span>
          </span>
          <ChevronDown
            aria-hidden
            className="size-4 shrink-0 text-muted-foreground transition-transform duration-200 group-open:rotate-180"
          />
        </summary>
        <dl className="mx-4 mb-3.5 grid gap-x-4 gap-y-2 rounded-md bg-subtle p-3.5 sm:grid-cols-[auto_1fr]">
          <dt className="text-muted-foreground">Why it matters</dt>
          <dd>{why}</dd>
          <dt className="text-muted-foreground">What to do</dt>
          <dd>
            {fix}
            {href ? (
              <Link
                href={href}
                className="mt-1.5 flex w-fit items-center gap-1 font-medium text-accent-text underline-offset-4 hover:underline"
              >
                Open {who ? "the record" : "it"} <ArrowRight aria-hidden className="size-3.5" />
              </Link>
            ) : null}
          </dd>
        </dl>
      </details>
    </li>
  );
}

function Runs({ title, runs, empty }: Of<"runs">) {
  return (
    <CopilotActionCard source="verified" title={title}>
      {runs.length === 0 ? <Empty>{empty}</Empty> : null}
      <Some rows={runs} what="runs">
        {(run) => (
          <li key={run.id}>
            <Link
              href={`/app/employer/payroll/${run.id}` as Route}
              className={cn(rowLink, "justify-between")}
            >
              <span className="min-w-0">
                <span className="block truncate font-medium">{run.name}</span>
                <span className="block text-xs text-muted-foreground">
                  {formatDate(run.payDate)}, {run.people} {run.people === 1 ? "person" : "people"}
                </span>
              </span>
              <RunStatusBadge run={run} />
            </Link>
          </li>
        )}
      </Some>
    </CopilotActionCard>
  );
}

function Paydays({ title, days, empty }: Of<"paydays">) {
  return (
    <CopilotActionCard source="verified" title={title}>
      {days.length === 0 ? <Empty>{empty}</Empty> : null}
      <Some rows={days} what="pay dates">
        {({ id, name, payDate, note, href }) => (
          <li key={id}>
            <Link href={href} className={cn(rowLink, "justify-between")}>
              <span className="min-w-0">
                <span className="block truncate font-medium">{name}</span>
                <span className="block text-xs text-muted-foreground">{note}</span>
              </span>
              <span className="shrink-0 font-display font-semibold">{formatDate(payDate)}</span>
            </Link>
          </li>
        )}
      </Some>
    </CopilotActionCard>
  );
}

const CHANGES: Record<ChangeRow["change"], string> = {
  new: "New this time",
  missing: "Not in it this time",
  changed: "Changed",
};

const inPercent = (percent: number | null) =>
  !percent ? "Changed" : `${percent > 0 ? "+" : "−"}${Math.abs(percent)}%`;

function Comparison({ title, now, before, changes, more }: Of<"comparison">) {
  return (
    <CopilotActionCard source="verified" title={title}>
      <div className="grid grid-cols-2 divide-x border-b">
        {[
          { when: "Before", ...before },
          { when: "Now", ...now },
        ].map(({ when, name, people, total }) => (
          <div key={when} className="min-w-0 px-4 py-3.5">
            <p className="text-xs text-muted-foreground">{when}</p>
            <p className="mt-0.5 truncate font-medium">{name}</p>
            {total ? (
              <p className="mt-1.5 font-display text-lg font-semibold break-words tabular-nums">
                {total}
              </p>
            ) : null}
            <p className="mt-0.5 text-xs text-muted-foreground">
              {people} {people === 1 ? "person" : "people"}
            </p>
          </div>
        ))}
      </div>
      {changes.length === 0 ? (
        <Empty>The same people and the same amounts as before.</Empty>
      ) : (
        <Some rows={changes} what="changes">
          {({ id, name, change, before: was, now: is, percent, unusual }) => (
            <li key={id} className="flex items-center justify-between gap-3 px-4 py-2.5">
              <span className="min-w-0">
                <span className="block truncate font-medium">{name}</span>
                <span className="block text-xs text-muted-foreground tabular-nums">
                  {change === "changed" && was && is ? `${was} before, ${is} now` : CHANGES[change]}
                </span>
              </span>
              {change === "changed" ? (
                unusual ? (
                  <StatusBadge tone="warning">{inPercent(percent)}</StatusBadge>
                ) : (
                  <Badge className="tabular-nums">{inPercent(percent)}</Badge>
                )
              ) : (
                <span className="shrink-0 text-xs font-medium tabular-nums">{is ?? was}</span>
              )}
            </li>
          )}
        </Some>
      )}
      <More count={more} what="changes" />
    </CopilotActionCard>
  );
}

function Payments({ title, href, people }: Of<"payments">) {
  return (
    <CopilotActionCard
      source="verified"
      title={title}
      footer={
        <Button asChild size="sm" variant="outline">
          <Link href={href}>
            Open the run <ArrowRight aria-hidden />
          </Link>
        </Button>
      }
    >
      <Some rows={people} what="payments">
        {({ id, name, status, why, fix }) => (
          <li key={id} className="px-4 py-3">
            <span className="flex items-center justify-between gap-3">
              <Person name={name} />
              <PaymentStatusBadge status={status} />
            </span>
            <p className="mt-2 text-muted-foreground">{why}</p>
            {fix ? <p className="mt-0.5 font-medium">{fix}</p> : null}
          </li>
        )}
      </Some>
    </CopilotActionCard>
  );
}

function Report({ title, period, runs, payments, total, parts }: Of<"report">) {
  return (
    <CopilotActionCard
      source="verified"
      title={title}
      footer={
        <Button asChild size="sm" variant="outline">
          <Link href="/app/employer/reports">
            Open the reports <ArrowRight aria-hidden />
          </Link>
        </Button>
      }
    >
      <div className="px-4 py-4">
        <p className="text-xs text-muted-foreground">{period}</p>
        <p className="mt-1 font-display text-2xl font-semibold break-words tabular-nums">{total}</p>
        <p className="mt-0.5 text-muted-foreground">
          {payments} {payments === 1 ? "payment" : "payments"} in {runs}{" "}
          {runs === 1 ? "run" : "runs"}
        </p>
      </div>
      {parts.length > 0 ? (
        <ul className="space-y-3 border-t px-4 py-4">
          {parts.map(({ label, amount, share }) => (
            <li key={label}>
              <span className="flex justify-between gap-3">
                <span>{label}</span>
                <span className="font-medium tabular-nums">{amount}</span>
              </span>
              <span aria-hidden className="mt-1.5 block h-1.5 rounded-xs bg-muted">
                <span
                  className="block h-full rounded-xs bg-chart-1"
                  style={{ width: `${Math.max(share * 100, 1)}%` }}
                />
              </span>
            </li>
          ))}
        </ul>
      ) : null}
    </CopilotActionCard>
  );
}

function FileCheck({ title, rows, usable, findings, more, href, action }: Of<"file">) {
  return (
    <CopilotActionCard
      source="verified"
      title={title}
      footer={
        <Button asChild size="sm" variant="outline">
          <Link href={href}>
            {action} <ArrowRight aria-hidden />
          </Link>
        </Button>
      }
    >
      <p className="border-b px-4 py-3">
        <span className="font-display text-lg font-semibold tabular-nums">
          {usable} of {rows}
        </span>{" "}
        <span className="text-muted-foreground">
          {rows === 1 ? "row" : "rows"} can be used as they are
        </span>
      </p>
      <FindingsBody findings={findings} more={more} clear="Every row matches your records." />
    </CopilotActionCard>
  );
}

function Question({
  question,
  options,
  past,
  onOption,
}: Of<"question"> & { past: boolean; onOption: (option: Option) => void }) {
  return (
    <section className="animate-enter rounded-md border border-accent/60 bg-accent-soft/60 p-4 text-sm">
      <h3 className="flex items-start gap-2.5 font-sans text-base font-semibold">
        <CircleHelp aria-hidden className="mt-0.5 size-5 shrink-0 text-accent-text" />
        {question}
      </h3>
      {options.length > 0 ? (
        <div className="mt-3 flex flex-wrap gap-2 sm:pl-7.5">
          {options.map((option) => (
            <Button
              key={option.label}
              size="sm"
              variant="outline"
              disabled={past}
              onClick={() => onOption(option)}
              className="h-auto min-h-10 max-w-full py-1.5 whitespace-normal"
            >
              {option.label}
            </Button>
          ))}
        </div>
      ) : null}
    </section>
  );
}
