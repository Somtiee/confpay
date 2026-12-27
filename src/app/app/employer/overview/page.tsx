import {
  ArrowRight,
  ArrowUpRight,
  CalendarClock,
  Check,
  CircleCheck,
  Landmark,
  Network,
  SearchCheck,
  TriangleAlert,
  UserCheck,
  Users,
  WalletCards,
} from "lucide-react";
import type { Metadata, Route } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { payrollToken } from "@/blockchain/network";
import { AnimatedCard } from "@/components/motion/animated-card";
import { ApprovalPanel } from "@/components/product/approval-panel";
import { CopilotMark } from "@/components/product/copilot-mark";
import { DashboardHeader } from "@/components/product/dashboard-header";
import { FinancialMetricCard } from "@/components/product/financial-metric-card";
import { PayrollActivityChart } from "@/components/product/payroll-activity-chart";
import { PaymentStatusBadge } from "@/components/product/payment-status";
import { Avatar, Person } from "@/components/product/person";
import { Button } from "@/components/ui/button";
import { CardHeader } from "@/components/ui/card";
import { ProgressBar } from "@/components/ui/progress-bar";
import { StatusBadge } from "@/components/ui/status-badge";
import { employerModules } from "@/config/modules";
import {
  managesOrganisation,
  readsAuditLog,
  ROLE_DETAILS,
  workspaceOf,
} from "@/features/access/roles";
import { getActivity } from "@/features/activity/activity";
import { ActivityList } from "@/features/activity/activity-list";
import { copilotLink, TASKS } from "@/features/copilot/tasks";
import { progressOf } from "@/features/payments/progress";
import { getOpenPayments, getPayments } from "@/features/payments/queries";
import {
  countRuns,
  getPaidRuns,
  getPayCalendar,
  getPlans,
  getRuns,
  getUpcoming,
} from "@/features/payroll/queries";
import { getPayrollReadiness } from "@/features/payroll/readiness";
import { byMonth, forChart } from "@/features/payroll/report";
import { RunList, RunStatusBadge } from "@/features/payroll/run-list";
import { InvitationBanner } from "@/features/invitations/invitation-banner";
import { getOpenInvitations } from "@/features/people/queries";
import { PAY_STATES } from "@/features/workforce/pay-state";
import { shortAddress } from "@/lib/address";
import { formatDate, formatMoment } from "@/lib/format-date";
import { requireWorkspace } from "@/server/auth/session";

export const metadata: Metadata = { title: employerModules.overview.label };

const { workforce, payroll, schedules, copilot, transactions } = employerModules;
const COPILOT_TASKS = ["prepare", "changes", "profiles", "payment", "report"] as const;

export default async function EmployerOverviewPage() {
  const { membership } = await requireWorkspace("employer");
  const { organisationId, organisationName, role } = membership;
  const [
    { organisation, workers, frequency },
    invitations,
    open,
    activity,
    payments,
    counts,
    runs,
    plans,
    planned,
    paidRuns,
    { timeZone },
  ] = await Promise.all([
    getPayrollReadiness(organisationId),
    getOpenInvitations(organisationId),
    getOpenPayments(organisationId),
    readsAuditLog(role) ? getActivity(organisationId, 6) : null,
    getPayments(organisationId, 30),
    countRuns(organisationId),
    getRuns(organisationId, { limit: 100 }),
    getPlans(organisationId),
    getUpcoming(organisationId, 3),
    getPaidRuns(organisationId, 12),
    getPayCalendar(organisationId),
  ]);
  const manages = managesOrganisation(role);
  const treasury = organisation.treasury?.verifiedAt ? organisation.treasury.address : null;
  const contractors = workers.filter(
    ({ classification }) => classification === "contractor",
  ).length;
  const ready = workers.filter(({ payState }) => payState === "ready").length;
  const invited = invitations.filter(({ role: as }) => workspaceOf(as) === "employee").length;
  const pending = open.filter(({ status }) => status === "pending");

  const stuck = payments.flatMap((payment) =>
    payment.items.filter(({ transfer }) =>
      ["failed", "underfunded", "unchecked"].includes(progressOf(payment, transfer).status),
    ),
  ).length;
  const sent = payments
    .flatMap((payment) => payment.items.map((item) => ({ payment, item })))
    .slice(0, 5);
  const planNames = new Map(plans.map(({ id, name }) => [id, name]));
  const active = plans.filter(({ status }) => status === "active").length;
  const upcoming = [
    ...runs
      .filter(({ status }) => status !== "completed" && status !== "cancelled")
      .map((run) => ({
        id: run.id,
        name: run.name,
        payDate: run.payDate,
        href: `${payroll.href}/${run.id}` as Route,
        badge: <RunStatusBadge run={run} />,
      })),
    ...planned.map(({ planId, payDate, runAt }) => ({
      id: `${planId}${payDate}`,
      name: planNames.get(planId) ?? "Schedule",
      payDate,
      href: `${schedules.href}/${planId}` as Route,
      badge: (
        <span className="text-xs text-muted-foreground">
          Prepared {formatMoment(runAt, timeZone)}
        </span>
      ),
    })),
  ]
    .sort((a, b) => a.payDate.localeCompare(b.payDate))
    .slice(0, 4);

  const tasks: { label: string; done: boolean; href: Route }[] = [
    {
      label: "Choose how often you pay people",
      done: frequency !== null,
      href: "/app/employer/settings",
    },
    {
      label: "Register your treasury wallet",
      done: treasury !== null,
      href: "/app/employer/settings/payments",
    },
    {
      label: "Invite the people you pay",
      done: workers.length + invited > 0,
      href: workforce.href,
    },
    {
      label: "Set up a recurring schedule",
      done: plans.length > 0,
      href: "/app/employer/schedules/new",
    },
  ];
  const done = tasks.filter((task) => task.done).length;

  return (
    <div className="space-y-4">
      <DashboardHeader
        name={organisationName}
        facts={[
          {
            icon: Landmark,
            label: "Treasury",
            value: treasury ? `${shortAddress(treasury)}, registered` : "Not registered yet",
            attention: treasury === null,
          },
          { icon: CalendarClock, label: "Pay cycle", value: frequency ?? "Not chosen yet" },
          { icon: Network, label: "Network", value: "BNB Smart Chain testnet" },
        ]}
        actions={
          <>
            <Button asChild variant="outline" className="max-sm:flex-1">
              <Link href={workforce.href}>
                <Users aria-hidden /> Workforce
              </Link>
            </Button>
            <Button asChild variant="accent" className="max-sm:flex-1">
              <Link href={payroll.href}>
                <WalletCards aria-hidden /> Payroll
              </Link>
            </Button>
          </>
        }
      >
        You are signed in as {ROLE_DETAILS[role].label.toLowerCase()}
      </DashboardHeader>
      <InvitationBanner />

      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <FinancialMetricCard
          index={0}
          icon={Users}
          label="Workforce"
          value={workers.length}
          note={
            workers.length === 0
              ? "Nobody to pay yet"
              : `${ready} can be paid now, ${contractors} contracted`
          }
          share={workers.length === 0 ? 0 : ready / workers.length}
          href={workforce.href}
        />
        <FinancialMetricCard
          index={1}
          icon={SearchCheck}
          label="Runs to review"
          value={counts.toReview}
          note={
            active === 0
              ? "No schedule is running"
              : `${active} ${active === 1 ? "schedule" : "schedules"} running`
          }
          attention={counts.toReview > 0}
          href={payroll.href}
        />
        <FinancialMetricCard
          index={2}
          icon={UserCheck}
          label="Approvals"
          value={pending.length}
          note={pending.length === 0 ? "Nothing is waiting" : "Waiting for a decision"}
          attention={pending.length > 0}
        />
        <FinancialMetricCard
          index={3}
          icon={stuck > 0 ? TriangleAlert : CircleCheck}
          label="Open issues"
          value={stuck}
          note={
            stuck > 0
              ? "Failed, short or not checked"
              : `${counts.completed} ${counts.completed === 1 ? "run" : "runs"} completed`
          }
          attention={stuck > 0}
          href={transactions.href}
        />
      </div>

      {manages && done < tasks.length ? (
        <AnimatedCard className="grid overflow-hidden md:grid-cols-[1fr_1.7fr]">
          <div className="p-5 sm:p-7">
            <h2 className="text-heading">Get ready to pay</h2>
            <p className="mt-1.5 text-sm text-muted-foreground">
              {done} of {tasks.length} done. After that, runs prepare themselves.
            </p>
            <ProgressBar label="Set-up" value={done} max={tasks.length} className="mt-5" />
          </div>
          <ul className="divide-y border-t text-sm md:border-t-0 md:border-l">
            {tasks.map(({ label, done: finished, href }) => (
              <li key={label}>
                {finished ? (
                  <p className="flex min-h-14 items-center gap-3 px-5 text-muted-foreground">
                    <span className="flex size-6 items-center justify-center rounded-full bg-success-soft text-success">
                      <Check aria-hidden className="size-3.5" strokeWidth={2.5} />
                    </span>
                    {label}
                    <span className="sr-only">, done</span>
                  </p>
                ) : (
                  <Link
                    href={href}
                    className="group flex min-h-14 items-center gap-3 px-5 font-medium transition-colors hover:bg-muted/60"
                  >
                    <span className="size-6 rounded-full border border-dashed border-input" />
                    <span className="flex-1">{label}</span>
                    <ArrowRight
                      aria-hidden
                      className="size-4 text-accent-text transition-transform group-hover:translate-x-1"
                    />
                  </Link>
                )}
              </li>
            ))}
          </ul>
        </AnimatedCard>
      ) : null}

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[1.65fr_1fr]">
        <AnimatedCard index={0} className="flex flex-col">
          <CardHeader
            title="Payroll activity"
            hint="What runs have cost, by month of the pay date"
          />
          {paidRuns.length > 0 ? (
            <div className="flex-1 p-5">
              <PayrollActivityChart
                {...forChart(byMonth(paidRuns), payrollToken.decimals)}
                symbol={payrollToken.symbol}
              />
            </div>
          ) : (
            <QuietChart>
              <p className="font-semibold">Your first pay run starts this chart</p>
              <p className="mt-1 text-sm text-muted-foreground">
                It is drawn from runs that have been paid, and there are none yet.
              </p>
              <Button asChild variant="outline" size="sm" className="mt-4">
                <Link href={employerModules.reports.href}>See it with sample data</Link>
              </Button>
            </QuietChart>
          )}
        </AnimatedCard>
        <AnimatedCard index={1} className="flex flex-col">
          <CardHeader
            title="Coming up"
            action={<MoreLink href={schedules.href}>Calendar</MoreLink>}
          />
          {upcoming.length > 0 ? (
            <ul className="mt-1 divide-y">
              {upcoming.map(({ id, name, payDate, href, badge }) => (
                <li key={id}>
                  <Link
                    href={href}
                    className="flex min-h-16 items-center gap-4 px-5 py-3 text-sm transition-colors hover:bg-muted/60"
                  >
                    <DateTile date={payDate} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium">{name}</span>
                      <span className="mt-1 block">{badge}</span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <div className="flex flex-1 flex-col items-start px-5 pt-3 pb-5">
              <p className="font-display text-2xl font-semibold">No payday planned</p>
              <p className="mt-1.5 text-sm text-muted-foreground">
                A schedule prepares a run for every payday, and waits for your approval.
              </p>
              <div className="mt-auto w-full pt-6">
                <Button asChild variant="outline" className="w-full">
                  <Link href={plans.length > 0 ? schedules.href : "/app/employer/schedules/new"}>
                    <CalendarClock aria-hidden />
                    {plans.length > 0 ? "Open your schedules" : "Set up a schedule"}
                  </Link>
                </Button>
              </div>
            </div>
          )}
        </AnimatedCard>
      </div>

      {runs.length > 0 ? (
        <AnimatedCard index={0} className="overflow-hidden">
          <CardHeader
            title="Recent pay runs"
            action={<MoreLink href={payroll.href}>See all</MoreLink>}
          />
          <div className="mt-1 border-t">
            <RunList runs={runs.slice(0, 5)} caption="Recent pay runs" />
          </div>
        </AnimatedCard>
      ) : null}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2 xl:grid-cols-3">
        <AnimatedCard index={0}>
          <CardHeader title="Pending approvals" />
          <ApprovalPanel
            approvals={pending.map((request) => ({
              ...request,
              detail: formatDate(request.createdAt),
            }))}
            action={({ id }) => (
              <Button asChild size="sm" variant="outline">
                <Link href={pending.find((request) => request.id === id)!.href}>Open</Link>
              </Button>
            )}
            empty={
              <Quiet icon={<UserCheck aria-hidden className="size-4" />}>
                Nothing to approve. Payments wait here until your approval policy is met.
              </Quiet>
            }
          />
        </AnimatedCard>
        <AnimatedCard index={1}>
          <CardHeader
            title="Workforce"
            hint={invited > 0 ? `${invited} invited and not here yet` : undefined}
            action={<MoreLink href={workforce.href}>See all</MoreLink>}
          />
          {workers.length === 0 ? (
            <Quiet icon={<Users aria-hidden className="size-4" />}>
              Nobody has joined yet. People appear here once they accept an invitation.
            </Quiet>
          ) : (
            <ul className="divide-y">
              {workers.slice(0, 4).map(({ id, name, detail, payState }) => (
                <li key={id}>
                  <Link
                    href={`/app/employer/workforce/${id}` as Route}
                    className="flex items-center gap-3 px-5 py-3 text-sm transition-colors hover:bg-muted/60"
                  >
                    <Avatar name={name} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium">{name}</span>
                      <span className="block truncate text-xs text-muted-foreground">{detail}</span>
                    </span>
                    <StatusBadge tone={PAY_STATES[payState].tone} icon={PAY_STATES[payState].icon}>
                      {PAY_STATES[payState].label}
                    </StatusBadge>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </AnimatedCard>
        <div className="lg:col-span-2 xl:col-span-1">
          <section
            data-theme="dark"
            aria-labelledby="overview-copilot"
            className="flex h-full min-h-56 flex-col stage p-6 text-foreground"
          >
            <Link
              href={copilot.href}
              className="group flex items-start justify-between gap-4 rounded-md"
            >
              <span className="flex items-center gap-3.5">
                <CopilotMark working />
                <span>
                  <span
                    id="overview-copilot"
                    className="block font-display text-heading font-semibold"
                  >
                    Copilot
                  </span>
                  <span className="block text-sm text-muted-foreground">
                    It drafts and checks. You approve.
                  </span>
                </span>
              </span>
              <ArrowUpRight
                aria-hidden
                className="size-5 shrink-0 text-accent-text transition-transform duration-300 group-hover:translate-x-1 group-hover:-translate-y-1"
              />
            </Link>
            <ul className="-mx-2 mt-auto pt-5 text-sm">
              {COPILOT_TASKS.map((task) => (
                <li key={task}>
                  <Link
                    href={copilotLink(task)}
                    prefetch={false}
                    className="group flex min-h-10 items-center justify-between gap-3 rounded-sm px-2 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                  >
                    {TASKS[task].title}
                    <ArrowRight
                      aria-hidden
                      className="size-4 shrink-0 transition-transform duration-300 group-hover:translate-x-0.5"
                    />
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[1fr_1.65fr]">
        <AnimatedCard index={0}>
          <CardHeader
            title="Recent transactions"
            action={<MoreLink href={transactions.href}>Open</MoreLink>}
          />
          {payments.length > 0 ? (
            <ul className="divide-y">
              {sent.map(({ payment, item }) => (
                <li key={item.id}>
                  <Link
                    href={`${employerModules.payments.href}/${payment.id}` as Route}
                    className="flex items-center justify-between gap-3 px-5 py-3 text-sm transition-colors hover:bg-muted/60"
                  >
                    <Person name={item.name} detail={payment.reference} />
                    <PaymentStatusBadge status={progressOf(payment, item.transfer).status} />
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <Quiet icon={<WalletCards aria-hidden className="size-4" />}>
              Nothing has been paid. Each payment will show its status and a link to the block
              explorer.
            </Quiet>
          )}
        </AnimatedCard>
        {activity ? (
          <AnimatedCard index={1}>
            <CardHeader
              title="Recent changes"
              action={<MoreLink href="/app/employer/settings/activity">See all</MoreLink>}
            />
            {activity.length > 0 ? (
              <ActivityList entries={activity} />
            ) : (
              <Quiet icon={<Check aria-hidden className="size-4" />}>No changes yet.</Quiet>
            )}
          </AnimatedCard>
        ) : null}
      </div>
    </div>
  );
}

const tileMonth = new Intl.DateTimeFormat("en-GB", { month: "short", timeZone: "UTC" });

/** A date as a leaf of a calendar. */
const DateTile = ({ date }: { date: string }) => (
  <span className="flex size-11 shrink-0 flex-col items-center justify-center rounded-md border bg-subtle leading-none">
    <span className="sr-only">{formatDate(date)}</span>
    <span aria-hidden className="text-[0.65rem] font-medium text-accent-text uppercase">
      {tileMonth.format(new Date(date))}
    </span>
    <span aria-hidden className="mt-1 font-display text-base font-semibold tabular-nums">
      {Number(date.slice(8))}
    </span>
  </span>
);

function MoreLink({ href, children }: { href: Route; children: string }) {
  return (
    <Link
      href={href}
      className="-mr-3 flex h-10 items-center rounded-sm px-3 text-sm text-muted-foreground transition-colors hover:text-foreground"
    >
      {children}
    </Link>
  );
}

function Quiet({ icon, children }: { icon: ReactNode; children: ReactNode }) {
  return (
    <p className="flex items-start gap-3 px-5 pt-3 pb-6 text-sm text-muted-foreground">
      <span className="flex size-8 shrink-0 items-center justify-center rounded-sm bg-muted">
        {icon}
      </span>
      <span className="pt-1">{children}</span>
    </p>
  );
}

/** An empty plot: axes with nothing on them, never columns that could be taken for figures. */
function QuietChart({ children }: { children: ReactNode }) {
  return (
    <div className="relative m-5 mt-3 flex min-h-56 flex-1 items-center justify-center overflow-hidden rounded-md">
      <div aria-hidden className="absolute inset-0 flex flex-col justify-between py-2">
        {[0, 1, 2, 3, 4].map((line) => (
          <span key={line} className="border-t border-dashed" />
        ))}
      </div>
      <div className="relative flex flex-col items-center rounded-lg bg-surface/92 px-6 py-5 text-center">
        {children}
      </div>
    </div>
  );
}
