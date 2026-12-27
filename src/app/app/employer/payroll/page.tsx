import {
  CalendarClock,
  CircleCheck,
  Plus,
  SearchCheck,
  UserCheck,
  WalletCards,
} from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { PageHeading } from "@/components/page-heading";
import { FinancialMetricCard } from "@/components/product/financial-metric-card";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { pageHref, PageLinks } from "@/components/ui/page-bar";
import { employerModules } from "@/config/modules";
import { preparesPayroll } from "@/features/access/roles";
import { CopilotHints } from "@/features/copilot/copilot-hints";
import {
  countRuns,
  getPlans,
  getRunPage,
  RUN_FILTERS,
  type RunFilter,
} from "@/features/payroll/queries";
import { RunList } from "@/features/payroll/run-list";
import { getOrganisationSettings } from "@/features/workforce/queries";
import { formatDate } from "@/lib/format-date";
import { pageFrom } from "@/lib/pages";
import { cn } from "@/lib/utils";
import { requireWorkspace } from "@/server/auth/session";

const { payroll, schedules } = employerModules;

export const metadata: Metadata = { title: payroll.label };

const SIZE = 10;
const TABS = [
  { value: "all", label: "All" },
  { value: "open", label: "In preparation" },
  { value: "payment", label: "To pay" },
  { value: "completed", label: "Completed" },
  { value: "cancelled", label: "Cancelled" },
] as const;

export default async function PayrollPage({ searchParams }: PageProps<"/app/employer/payroll">) {
  const { membership } = await requireWorkspace("employer");
  const { organisationId, role } = membership;
  const { show, page } = await searchParams;
  const filter = typeof show === "string" && show in RUN_FILTERS ? (show as RunFilter) : undefined;
  const [runs, counts, plans, settings] = await Promise.all([
    getRunPage(organisationId, { page: pageFrom(page), size: SIZE, ...(filter && { filter }) }),
    countRuns(organisationId),
    getPlans(organisationId),
    getOrganisationSettings(organisationId),
  ]);
  const prepares = preparesPayroll(role, settings);
  const active = plans.filter(({ status }) => status === "active");
  const next = active.find(({ nextPayDate }) => nextPayDate !== null);

  return (
    <>
      <PageHeading
        title={payroll.label}
        action={
          prepares ? (
            <Button asChild variant="accent">
              <Link href="/app/employer/payroll/new">
                <Plus aria-hidden /> New run
              </Link>
            </Button>
          ) : null
        }
      >
        Every pay run, from the first draft to the last payment.
      </PageHeading>
      <CopilotHints tasks={prepares ? ["prepare", "changes", "payment"] : ["changes", "payment"]} />

      <div className="mb-6 grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <FinancialMetricCard
          index={0}
          icon={SearchCheck}
          label="To review"
          value={counts.toReview}
          note="Prepared, and waiting for you"
          attention={counts.toReview > 0}
        />
        <FinancialMetricCard
          index={1}
          icon={UserCheck}
          label="Awaiting approval"
          value={counts.awaitingApproval}
          note="Sent on to approvers"
          attention={counts.awaitingApproval > 0}
        />
        <FinancialMetricCard
          index={2}
          icon={WalletCards}
          label="To sign or pay"
          value={counts.payment}
          note="Approved, not paid in full"
          attention={counts.payment > 0}
        />
        <FinancialMetricCard
          index={3}
          icon={CircleCheck}
          label="Completed"
          value={counts.completed}
          note={
            next?.nextPayDate ? `Next pay date ${formatDate(next.nextPayDate)}` : "Paid in full"
          }
        />
      </div>

      {counts.all === 0 ? (
        <Card>
          <EmptyState
            icon={payroll.icon}
            title="No pay runs yet"
            action={
              prepares ? (
                <div className="flex flex-wrap justify-center gap-2">
                  <Button asChild variant="accent">
                    <Link href="/app/employer/schedules/new">
                      <CalendarClock aria-hidden /> Set up a schedule
                    </Link>
                  </Button>
                  <Button asChild variant="outline">
                    <Link href="/app/employer/payroll/new">Pay once</Link>
                  </Button>
                </div>
              ) : undefined
            }
          >
            <p>
              {active.length > 0
                ? "Your schedule prepares the first run by itself at its cut-off date."
                : "A schedule prepares a run for every payday, and waits for you to check and approve it. For anything else, start a run yourself."}
            </p>
          </EmptyState>
        </Card>
      ) : (
        <Card id="runs" className="overflow-hidden">
          <nav
            aria-label="Filter runs"
            className="flex scrollbar-none gap-1 overflow-x-auto border-b px-3 py-2.5"
          >
            {TABS.map(({ value, label }) => {
              const current = value === (filter ?? "all");
              return (
                <Link
                  key={value}
                  href={value === "all" ? payroll.href : `${payroll.href}?show=${value}`}
                  aria-current={current ? "page" : undefined}
                  className={cn(
                    "flex h-9.5 items-center gap-2 rounded-sm px-3.5 text-sm font-medium whitespace-nowrap text-muted-foreground transition-colors hover:text-foreground",
                    current && "bg-muted text-foreground",
                  )}
                >
                  {label}
                  <span className="text-xs text-muted-foreground tabular-nums">
                    {counts[value]}
                  </span>
                </Link>
              );
            })}
          </nav>
          {runs.total > 0 ? (
            <RunList runs={runs.rows} caption="Pay runs" />
          ) : (
            <EmptyState compact icon={payroll.icon} title="Nothing here">
              <p>No run is at this stage now.</p>
            </EmptyState>
          )}
          <PageLinks
            {...runs}
            size={SIZE}
            label="Pages of runs"
            href={(to) => pageHref(payroll.href, "runs", to, { keep: { show: filter } })}
          />
        </Card>
      )}
      {active.length > 0 ? (
        <p className="mt-4 text-sm text-muted-foreground">
          {active.length === 1 ? "One schedule prepares" : `${active.length} schedules prepare`}{" "}
          runs by themselves.{" "}
          <Link href={schedules.href} className="text-accent-text underline underline-offset-4">
            See the calendar
          </Link>
        </p>
      ) : null}
    </>
  );
}
