import {
  ArrowRight,
  ArrowUpRight,
  CalendarClock,
  Check,
  FileSignature,
  Landmark,
  Network,
  UserCheck,
  UserRoundCheck,
  Users,
  WalletCards,
} from "lucide-react";
import type { Metadata, Route } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { AnimatedCard } from "@/components/motion/animated-card";
import { ApprovalPanel } from "@/components/product/approval-panel";
import { CopilotMark } from "@/components/product/copilot-mark";
import { DashboardHeader } from "@/components/product/dashboard-header";
import { FinancialMetricCard } from "@/components/product/financial-metric-card";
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
import { progressOf } from "@/features/payments/progress";
import { getOpenPayments, getPayments } from "@/features/payments/queries";
import { getPayrollReadiness } from "@/features/payroll/readiness";
import { getMembers, getOpenInvitations } from "@/features/people/queries";
import { PAY_STATES } from "@/features/workforce/pay-state";
import { shortAddress } from "@/lib/address";
import { formatDate } from "@/lib/format-date";
import { requireWorkspace } from "@/server/auth/session";

export const metadata: Metadata = { title: employerModules.overview.label };

const { workforce, payroll, schedules, copilot, transactions } = employerModules;

export default async function EmployerOverviewPage() {
  const { membership } = await requireWorkspace("employer");
  const { organisationId, organisationName, role } = membership;
  const [{ organisation, workers, frequency }, team, invitations, open, activity, payments] =
    await Promise.all([
      getPayrollReadiness(organisationId),
      getMembers(organisationId, "employer"),
      getOpenInvitations(organisationId),
      getOpenPayments(organisationId),
      readsAuditLog(role) ? getActivity(organisationId, 6) : null,
      getPayments(organisationId, 5),
    ]);
  const manages = managesOrganisation(role);
  const treasury = organisation.treasury?.verifiedAt ? organisation.treasury.address : null;
  const contractors = workers.filter(
    ({ classification }) => classification === "contractor",
  ).length;
  const ready = workers.filter(({ payState }) => payState === "ready").length;
  const invited = invitations.filter(({ role: as }) => workspaceOf(as) === "employee").length;
  const pending = open.filter(({ status }) => status === "pending");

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
                <WalletCards aria-hidden /> Draft a run
              </Link>
            </Button>
          </>
        }
      >
        You are signed in as {ROLE_DETAILS[role].label.toLowerCase()}
      </DashboardHeader>

      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <FinancialMetricCard
          index={0}
          icon={Users}
          label="Workforce"
          value={workers.length}
          note={`${workers.length - contractors} employed, ${contractors} contracted`}
          href={workforce.href}
        />
        <FinancialMetricCard
          index={1}
          icon={UserRoundCheck}
          label="Ready to pay"
          value={ready}
          note={workers.length === 0 ? "Nobody to pay yet" : `of ${workers.length} can be paid now`}
          share={workers.length === 0 ? 0 : ready / workers.length}
          href={workforce.href}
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
          icon={FileSignature}
          label="Payroll team"
          value={team.length}
          note="Can open this workspace"
          href="/app/employer/settings/team"
        />
      </div>

      {manages && done < tasks.length ? (
        <AnimatedCard className="grid overflow-hidden md:grid-cols-[1fr_1.7fr]">
          <div className="p-5 sm:p-7">
            <h2 className="text-heading">Get ready to pay</h2>
            <p className="mt-1.5 text-sm text-muted-foreground">
              {done} of {tasks.length} done. These can all be in place before pay runs open.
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

      <div className="grid gap-4 xl:grid-cols-[1.65fr_1fr]">
        <AnimatedCard index={0} className="flex flex-col">
          <CardHeader
            title="Payroll activity"
            hint="Cost of each cycle, employees and contractors"
          />
          <QuietChart>
            <p className="font-semibold">Your first pay run starts this chart</p>
            <p className="mt-1 text-sm text-muted-foreground">
              No runs yet. You can already pay one person at a time.
            </p>
            <Button asChild variant="outline" size="sm" className="mt-4">
              <Link href={employerModules.reports.href}>See it with sample data</Link>
            </Button>
          </QuietChart>
        </AnimatedCard>
        <AnimatedCard index={1} className="flex flex-col">
          <CardHeader title="Upcoming pay runs" />
          <div className="flex flex-1 flex-col items-start px-5 pt-3 pb-5">
            <p className="font-display text-2xl font-semibold">
              {frequency ?? "No pay cycle chosen"}
            </p>
            <p className="mt-1.5 text-sm text-muted-foreground">
              {frequency
                ? "Your cycle is set. No run is scheduled, because schedules cannot be saved yet."
                : "Choose how often people are paid to start planning."}
            </p>
            <div className="mt-auto w-full pt-6">
              <Button asChild variant="outline" className="w-full">
                <Link href={frequency ? schedules.href : "/app/employer/settings"}>
                  <CalendarClock aria-hidden />
                  {frequency ? "Plan your pay dates" : "Choose a pay cycle"}
                </Link>
              </Button>
            </div>
          </div>
        </AnimatedCard>
      </div>

      <div className="grid gap-4 lg:grid-cols-2 xl:grid-cols-3">
        <AnimatedCard index={0}>
          <CardHeader title="Pending approvals" />
          <ApprovalPanel
            approvals={pending.map((request) => ({
              ...request,
              detail: formatDate(request.createdAt),
            }))}
            action={({ id }) => (
              <Button asChild size="sm" variant="outline">
                <Link href={`${employerModules.payments.href}/${id}` as Route}>Open</Link>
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
          <Link href={copilot.href} className="group block h-full rounded-lg">
            <span
              data-theme="dark"
              className="relative flex h-full min-h-56 flex-col stage p-6 text-foreground transition-[transform,box-shadow] duration-300 ease-out-soft group-hover:-translate-y-1 group-hover:shadow-overlay"
            >
              <CopilotMark working />
              <span className="mt-auto block pt-8 font-display text-heading font-semibold">
                Tell the copilot who to pay
              </span>
              <span className="mt-1.5 flex items-end justify-between gap-4 text-sm text-muted-foreground">
                It drafts and compares. You approve and sign.
                <ArrowUpRight
                  aria-hidden
                  className="size-5 shrink-0 text-accent-text transition-transform duration-300 group-hover:translate-x-1 group-hover:-translate-y-1"
                />
              </span>
            </span>
          </Link>
        </div>
      </div>

      <div className="grid gap-4 xl:grid-cols-[1fr_1.65fr]">
        <AnimatedCard index={0}>
          <CardHeader
            title="Recent transactions"
            action={<MoreLink href={transactions.href}>Open</MoreLink>}
          />
          {payments.length > 0 ? (
            <ul className="divide-y">
              {payments.flatMap((payment) =>
                payment.items.map((item) => (
                  <li key={item.id}>
                    <Link
                      href={`${employerModules.payments.href}/${payment.id}` as Route}
                      className="flex items-center justify-between gap-3 px-5 py-3 text-sm transition-colors hover:bg-muted/60"
                    >
                      <Person name={item.name} detail={payment.reference} />
                      <PaymentStatusBadge status={progressOf(payment, item.transfer).status} />
                    </Link>
                  </li>
                )),
              )}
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
