"use client";

import {
  CircleCheck,
  Clock,
  FileText,
  LockKeyhole,
  Unlock,
  UserCheck,
  Users,
  WalletCards,
} from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useState } from "react";
import { settle } from "@/components/motion/transitions";
import { ApprovalPanel } from "@/components/product/approval-panel";
import { ConfidentialAmount } from "@/components/product/confidential-amount";
import { FinancialMetricCard } from "@/components/product/financial-metric-card";
import { PayCard } from "@/components/product/pay-card";
import { PaymentStatusBadge } from "@/components/product/payment-status";
import { PayrollActivityChart } from "@/components/product/payroll-activity-chart";
import { TransactionCentre } from "@/components/product/transaction-centre";
import { Button } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { ProgressBar } from "@/components/ui/progress-bar";
import { SearchField } from "@/components/ui/search-field";
import { Tabs } from "@/components/ui/tabs";
import { type Line, reviewRun } from "@/features/payroll/allocation";
import { PayrollStudio } from "@/features/payroll/payroll-studio";
import type { Rule } from "@/features/payroll/recurrence";
import { SchedulePlanner } from "@/features/payroll/schedule-planner";
import { WorkforceDirectory } from "@/features/workforce/directory";
import { formatTokenAmount } from "@/lib/token-amount";
import {
  SAMPLE_COMPANY,
  SAMPLE_TOKEN,
  samplePayrollHistory,
  samplePeople,
  sampleTotal,
  sampleTransactions,
} from "./sample-data";

/* The product with an invented company in it. Each scene works; none of them talks to a server. */

const VIEWS = [
  { value: "team", label: "Payroll team" },
  { value: "public", label: "Everyone else" },
] as const;

/** The dashboard as two audiences see it. */
export function DashboardScene() {
  const [view, setView] = useState<(typeof VIEWS)[number]["value"]>("team");
  const sealed = view === "public";
  const [approved, setApproved] = useState(false);

  return (
    <div className="space-y-4 p-4 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="font-display text-page font-semibold">{SAMPLE_COMPANY.name}</p>
          <p className="text-sm text-muted-foreground">
            {sealed
              ? "What someone reading the blockchain could work out"
              : "What the payroll team sees"}
          </p>
        </div>
        <Tabs label="Who is looking" tabs={VIEWS} value={view} onValueChange={setView} />
      </div>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <FinancialMetricCard
          index={0}
          icon={WalletCards}
          label="December payroll"
          note={sealed ? "The amount is encrypted" : "Employees and contractors"}
          value={
            <ConfidentialAmount
              {...SAMPLE_TOKEN}
              className="text-2xl"
              value={sealed ? { status: "sealed" } : { status: "revealed", amount: sampleTotal }}
            />
          }
        />
        <FinancialMetricCard
          index={1}
          icon={Users}
          label="People paid"
          value={samplePeople.length}
          note={sealed ? "Wallets can be counted, not named" : "4 employees, 3 contractors"}
        />
        <div className="sm:col-span-2 xl:col-span-1">
          <FinancialMetricCard
            index={2}
            icon={UserCheck}
            label="Waiting for approval"
            value={sealed ? "Not on-chain" : approved ? 0 : 1}
            note={sealed ? "Drafts and approvals stay in CONFPAY" : "January salaries"}
            attention={!sealed && !approved}
          />
        </div>
      </div>
      <div className="grid gap-4 xl:grid-cols-[1.6fr_1fr]">
        <Card className="min-h-80 p-5">
          <PayrollActivityChart
            {...samplePayrollHistory}
            symbol={SAMPLE_TOKEN.symbol}
            sealed={sealed}
          />
        </Card>
        <Card>
          <CardHeader title="Approvals" />
          <ApprovalPanel
            approvals={
              sealed
                ? []
                : [
                    {
                      id: "january",
                      reference: "January salaries",
                      payees: 4,
                      given: approved ? 2 : 1,
                      required: 2,
                      detail: "prepared today",
                    },
                  ]
            }
            empty={
              <p className="flex items-center gap-2 px-5 py-10 text-sm text-muted-foreground">
                <LockKeyhole aria-hidden className="size-4" /> Not visible outside the team.
              </p>
            }
            action={() =>
              approved ? (
                <Button size="sm" variant="ghost" onClick={() => setApproved(false)}>
                  Undo
                </Button>
              ) : (
                <Button size="sm" variant="accent" onClick={() => setApproved(true)}>
                  Approve
                </Button>
              )
            }
          />
        </Card>
      </div>
    </div>
  );
}

const KINDS = [
  { value: "all", label: "Everyone" },
  { value: "employee", label: "Employees" },
  { value: "contractor", label: "Contractors" },
] as const;

export function WorkforceScene() {
  const [kind, setKind] = useState<(typeof KINDS)[number]["value"]>("all");
  const [query, setQuery] = useState("");
  return (
    <WorkforceDirectory
      filters={
        <div className="flex flex-col gap-3 xl:flex-row xl:items-center">
          <Tabs label="Show people" value={kind} onValueChange={setKind} tabs={KINDS} />
          <SearchField
            label="Search people"
            placeholder="Name or role"
            value={query}
            onValueChange={setQuery}
            className="xl:ml-auto xl:w-60"
          />
        </div>
      }
      entries={samplePeople
        .filter(
          (person) =>
            (kind === "all" || person.kind === kind) &&
            `${person.name} ${person.detail}`.toLowerCase().includes(query.trim().toLowerCase()),
        )
        .map(({ id, name, detail, kind: type, address }) => ({
          id,
          name,
          detail,
          kind: type,
          wallet: address,
          email: null,
          // One person still has something to do, so both states can be seen.
          state: id === "kofi" ? "no_wallet" : "ready",
        }))}
    />
  );
}

const plain = (amount: bigint) =>
  formatTokenAmount(amount, SAMPLE_TOKEN.decimals).replaceAll(",", "");

const sampleLines: readonly Line[] = samplePeople.map(({ id, name, detail, kind, amount }) => ({
  workerId: id,
  name,
  detail,
  classification: kind,
  payState: "ready",
  base: plain(amount),
  bonus: "",
  adjustment: "",
  note: "",
  excluded: null,
}));
const lastTime = new Map(
  samplePeople.flatMap(({ id, previous }) => (previous === null ? [] : [[id, previous]])),
);

export function StudioScene() {
  const [round, setRound] = useState(0);
  return <Studio key={round} onRestart={() => setRound(round + 1)} />;
}

function Studio({ onRestart }: { onRestart: () => void }) {
  const [lines, setLines] = useState<readonly Line[]>(sampleLines);
  const review = reviewRun(lines, { decimals: SAMPLE_TOKEN.decimals, previous: lastTime });
  return (
    <PayrollStudio
      people={sampleLines}
      lines={lines}
      onChange={setLines}
      review={review}
      {...SAMPLE_TOKEN}
      readiness={[
        { label: "Treasury", ok: true, detail: "Registered and signed" },
        { label: "Approvals", ok: true, detail: "1 needed: yours" },
      ]}
      finish={
        review.ready ? (
          <SimulatedRun
            lines={lines.filter(({ excluded }) => excluded === null)}
            onRestart={onRestart}
          />
        ) : null
      }
    />
  );
}

const sampleRule: Rule = {
  frequency: "monthly",
  startsOn: "2026-12-01",
  every: 10,
  everyUnit: "day",
  firstDay: 15,
  secondDay: 31,
  monthRule: "last_working_day",
  monthDay: 28,
  monthWeek: 5,
  monthWeekday: 5,
  rolls: "before",
  cutoffDays: 3,
};
const sampleCalendar = {
  workingDays: [1, 2, 3, 4, 5],
  holidays: new Set(["2026-12-25", "2027-01-01"]),
};

export function ScheduleScene() {
  const [rule, setRule] = useState(sampleRule);
  return (
    <SchedulePlanner
      today="2026-12-14"
      calendar={sampleCalendar}
      timeZone="UTC"
      rule={rule}
      onChange={setRule}
    />
  );
}

const RUN_STATES = ["encrypting", "confirming", "paid"] as const;

/** Plays the states a real run goes through. Payments start one after another down the list. */
function SimulatedRun({ lines, onRestart }: { lines: readonly Line[]; onRestart: () => void }) {
  const [tick, setTick] = useState(0);
  const last = lines.length + RUN_STATES.length - 1;
  const finished = tick >= last;

  useEffect(() => {
    if (tick === 0 || finished) return;
    const timer = setTimeout(() => setTick(tick + 1), 700);
    return () => clearTimeout(timer);
  }, [tick, finished]);

  if (tick === 0) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">
          Approving plays a simulation. Nothing is sent.
        </p>
        <Button variant="accent" onClick={() => setTick(1)}>
          <UserCheck aria-hidden /> Approve and simulate
        </Button>
      </div>
    );
  }
  const paid = Math.min(Math.max(tick - RUN_STATES.length + 1, 0), lines.length);
  return (
    <div>
      <div className="flex items-center justify-between gap-3">
        <p role="status" className="flex items-center gap-2 text-sm font-semibold">
          {finished ? (
            <CircleCheck aria-hidden className="size-4 text-success" />
          ) : (
            <Clock aria-hidden className="size-4 text-accent-text" />
          )}
          {finished ? "Simulation finished" : `Simulating: ${paid} of ${lines.length} paid`}
        </p>
        {finished ? (
          <Button size="sm" variant="outline" onClick={onRestart}>
            Prepare another
          </Button>
        ) : (
          <ProgressBar
            label="Simulated progress"
            value={paid}
            max={lines.length}
            className="w-28"
          />
        )}
      </div>
      <ul className="mt-4 divide-y rounded-md border text-sm">
        {lines.map(({ workerId, name }, index) => {
          const state = RUN_STATES[Math.min(tick - 1 - index, RUN_STATES.length - 1)];
          return (
            <li key={workerId} className="flex items-center justify-between gap-3 px-3.5 py-2.5">
              <span className="truncate">{name}</span>
              {state ? (
                <PaymentStatusBadge status={state} />
              ) : (
                <span className="text-xs text-muted-foreground">Next</span>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export function TransactionsScene() {
  return (
    <TransactionCentre simulated transactions={sampleTransactions} explorer="" {...SAMPLE_TOKEN} />
  );
}

const { name, amount } = samplePeople[0];
const EARLIER = [
  { period: "November 2026", on: "30 Nov 2026" },
  { period: "October 2026", on: "31 Oct 2026" },
];

/** What a recipient opens. The wallet and the decryption are played, not performed. */
export function PortalScene() {
  const [status, setStatus] = useState<"sealed" | "decrypting" | "revealed">("sealed");
  useEffect(() => {
    if (status !== "decrypting") return;
    const timer = setTimeout(() => setStatus("revealed"), 1300);
    return () => clearTimeout(timer);
  }, [status]);
  const value = status === "revealed" ? ({ status, amount } as const) : ({ status } as const);

  return (
    <div className="mx-auto max-w-2xl p-4 sm:p-8">
      <p className="font-display text-page font-semibold">Hello, {name.split(" ")[0]}</p>
      <p className="mt-1 text-sm text-muted-foreground">Employee at {SAMPLE_COMPANY.name}</p>
      <PayCard
        className="mt-6"
        label="December 2026"
        amount={<ConfidentialAmount {...SAMPLE_TOKEN} value={value} />}
        detail="Paid on 31 December by Sample Studio"
        footer={
          <>
            <span className="text-sm text-white/90">
              {status === "revealed" ? "Opened on this device" : "Encrypted on the blockchain"}
            </span>
            <button
              type="button"
              aria-disabled={status === "decrypting"}
              onClick={() =>
                setStatus((current) =>
                  current === "sealed" ? "decrypting" : current === "revealed" ? "sealed" : current,
                )
              }
              className="flex h-11 items-center gap-2 rounded-md bg-white px-5 text-sm font-semibold text-[#0f3dba] transition-transform duration-200 hover:-translate-y-px active:scale-[0.97]"
            >
              {status === "revealed" ? (
                <LockKeyhole aria-hidden className="size-4" />
              ) : (
                <Unlock aria-hidden className="size-4" />
              )}
              {status === "revealed"
                ? "Hide amount"
                : status === "decrypting"
                  ? "Opening…"
                  : "Open with wallet"}
            </button>
          </>
        }
      />
      <Card className="mt-4">
        <CardHeader title="Payslips" />
        <ul className="divide-y">
          {EARLIER.map(({ period, on }) => (
            <li key={period} className="flex items-center gap-3.5 px-5 py-3.5 text-sm">
              <span className="flex size-9 items-center justify-center rounded-sm bg-muted">
                <FileText aria-hidden className="size-4" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block font-medium">{period}</span>
                <span className="block text-xs text-muted-foreground">Paid {on}</span>
              </span>
              <AnimatePresence initial={false}>
                <motion.span transition={settle}>
                  <ConfidentialAmount {...SAMPLE_TOKEN} value={value} className="font-medium" />
                </motion.span>
              </AnimatePresence>
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}
