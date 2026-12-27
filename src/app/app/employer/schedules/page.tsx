import {
  CalendarClock,
  ChevronRight,
  CircleCheck,
  Clock,
  Plus,
  TriangleAlert,
  Users,
} from "lucide-react";
import type { Metadata, Route } from "next";
import Link from "next/link";
import { PageHeading } from "@/components/page-heading";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { pageHref, PageLinks } from "@/components/ui/page-bar";
import { employerModules } from "@/config/modules";
import { runsWorkforce } from "@/features/access/roles";
import { type CalendarEvent, PayCalendar } from "@/features/payroll/pay-calendar";
import { getPlanOwners } from "@/features/payroll/plan-owners";
import { PlanStatusBadge } from "@/features/payroll/plan-status";
import {
  getPayCalendar,
  getPlans,
  getRuns,
  getScheduler,
  getUpcoming,
  todayIn,
} from "@/features/payroll/queries";
import { addDays, describeRule } from "@/features/payroll/recurrence";
import { runDisplay } from "@/features/payroll/runs";
import { formatDate, formatMoment } from "@/lib/format-date";
import { cutPage, pageFrom } from "@/lib/pages";
import { requireWorkspace } from "@/server/auth/session";

const { schedules } = employerModules;

const SIZE = 10;

export const metadata: Metadata = { title: schedules.label };

export default async function SchedulesPage({
  searchParams,
}: PageProps<"/app/employer/schedules">) {
  const { membership } = await requireWorkspace("employer");
  const { organisationId, role } = membership;
  const { show, page } = await searchParams;
  const showArchived = show === "archived";
  const [plans, archived, calendar, upcoming, { lastRan, working }, owners] = await Promise.all([
    getPlans(organisationId),
    getPlans(organisationId, true),
    getPayCalendar(organisationId),
    getUpcoming(organisationId, 12),
    getScheduler(),
    getPlanOwners(organisationId),
  ]);
  const today = todayIn(calendar.timeZone);
  const runs = await getRuns(organisationId, { from: addDays(today, -190), limit: 200 });
  const nameOf = new Map(plans.map((plan) => [plan.id, plan.name]));

  const events: CalendarEvent[] = [
    ...runs
      .filter(({ status }) => status !== "cancelled")
      .map((run) => ({
        id: run.id,
        date: run.payDate,
        kind: "payday" as const,
        title: run.name,
        detail: runDisplay(run).label,
        href: `/app/employer/payroll/${run.id}` as Route,
      })),
    ...upcoming.flatMap(({ planId, payDate, cutoffDate, runAt }) => {
      const title = nameOf.get(planId) ?? "Schedule";
      const href = `/app/employer/schedules/${planId}` as Route;
      const id = `${planId}${payDate}`;
      return [
        {
          id,
          date: payDate,
          kind: "payday" as const,
          title,
          detail:
            cutoffDate === payDate
              ? `Planned, prepared ${formatMoment(runAt, calendar.timeZone)}`
              : "Planned",
          href,
        },
        ...(cutoffDate === payDate
          ? []
          : [
              {
                id: `${id}-prepare`,
                date: cutoffDate,
                kind: "prepare" as const,
                title,
                detail: `Run for ${formatDate(payDate)}, prepared ${formatMoment(runAt, calendar.timeZone)}`,
                href,
              },
            ]),
      ];
    }),
    ...calendar.holidays.map(({ day, name }) => ({
      id: day,
      date: day,
      kind: "holiday" as const,
      title: name,
      detail: "Day off",
    })),
  ];
  const create = runsWorkforce(role) ? (
    <Button asChild variant="accent">
      <Link href="/app/employer/schedules/new">
        <Plus aria-hidden /> New schedule
      </Link>
    </Button>
  ) : undefined;
  const listed = cutPage(showArchived ? archived : plans, pageFrom(page), SIZE);

  return (
    <>
      <PageHeading title={schedules.label} action={plans.length > 0 ? create : null}>
        Runs that prepare themselves, on the days you choose. You still approve and sign each one.
      </PageHeading>
      {plans.length > 0 ? (
        <p className="mb-4 flex items-start gap-2 text-sm text-muted-foreground">
          {working ? (
            <CircleCheck aria-hidden className="mt-0.5 size-4 shrink-0 text-success" />
          ) : (
            <TriangleAlert aria-hidden className="mt-0.5 size-4 shrink-0 text-warning" />
          )}
          <span>
            {working && lastRan
              ? `The scheduler is working. It last looked for due runs at ${formatMoment(lastRan, calendar.timeZone)}.`
              : lastRan
                ? `The scheduler has been quiet since ${formatMoment(lastRan, calendar.timeZone)}. Runs it missed are prepared as soon as it is back; until then, open a schedule and prepare the next run yourself.`
                : "The scheduler has not run yet. It starts within five minutes of the database update; if this stays, open a schedule and prepare runs yourself."}
          </span>
        </p>
      ) : null}

      {listed.total === 0 && !showArchived ? (
        <Card>
          <EmptyState icon={schedules.icon} title="No schedules yet" action={create}>
            <p>
              Say how often you pay, whom and how much. CONFPAY then prepares each run on time, also
              when nobody has it open, and asks you to check it.
            </p>
          </EmptyState>
        </Card>
      ) : (
        <ul id="schedules" className="grid gap-4 md:grid-cols-2">
          {listed.rows.map((plan) => (
            <li key={plan.id}>
              <Link href={`/app/employer/schedules/${plan.id}`} className="block h-full rounded-lg">
                <Card interactive className="flex h-full flex-col gap-4 p-5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h2 className="font-sans font-semibold break-words">{plan.name}</h2>
                      <p className="mt-0.5 text-sm text-muted-foreground">
                        {describeRule(plan.rule)}
                      </p>
                    </div>
                    <PlanStatusBadge status={plan.status} />
                  </div>
                  <dl className="mt-auto flex flex-wrap items-center gap-x-6 gap-y-2 border-t pt-4 text-sm">
                    <div className="flex items-center gap-2">
                      <dt>
                        <CalendarClock aria-hidden className="size-4 text-muted-foreground" />
                        <span className="sr-only">Next pay date</span>
                      </dt>
                      <dd>
                        {plan.status === "active" && plan.nextPayDate
                          ? formatDate(plan.nextPayDate)
                          : "No date"}
                      </dd>
                    </div>
                    <div className="flex items-center gap-2">
                      <dt>
                        <Users aria-hidden className="size-4 text-muted-foreground" />
                        <span className="sr-only">People</span>
                      </dt>
                      <dd>
                        {plan.people} {plan.people === 1 ? "person" : "people"}
                      </dd>
                    </div>
                    <ChevronRight aria-hidden className="ml-auto size-4 text-muted-foreground" />
                  </dl>
                  {plan.status === "active" && plan.nextRunAt ? (
                    <p className="flex items-center gap-2 text-sm text-muted-foreground">
                      <Clock aria-hidden className="size-4 shrink-0" />
                      Prepared {formatMoment(plan.nextRunAt, calendar.timeZone)}
                    </p>
                  ) : null}
                  <p className="text-xs text-muted-foreground">
                    Looked after by{" "}
                    {owners.find(({ value }) => value === plan.ownerId)?.label ??
                      "nobody now: open it to choose someone"}
                  </p>
                </Card>
              </Link>
            </li>
          ))}
        </ul>
      )}
      <PageLinks
        {...listed}
        size={SIZE}
        label="Pages of schedules"
        className="mt-3 border-t-0 px-0 sm:px-0"
        href={(to) =>
          pageHref(schedules.href, "schedules", to, {
            keep: { show: showArchived ? "archived" : undefined },
          })
        }
      />
      {archived.length > 0 ? (
        <Link
          href={showArchived ? schedules.href : `${schedules.href}?show=archived`}
          className="mt-4 inline-block text-sm text-accent-text underline underline-offset-4"
        >
          {showArchived ? "Back to running schedules" : `Archived schedules (${archived.length})`}
        </Link>
      ) : null}

      <Card className="mt-6 overflow-hidden">
        <PayCalendar
          today={today}
          events={events}
          workingDays={calendar.workingDays}
          holidays={calendar.holidays.map(({ day }) => day)}
        />
        <p className="border-t px-5 py-4 text-sm text-muted-foreground sm:px-6">
          Dates and times follow {calendar.timeZone.replaceAll("_", " ")}.{" "}
          <Link
            href="/app/employer/settings/calendar"
            className="text-accent-text underline underline-offset-4"
          >
            Time zone, working days and days off
          </Link>
        </p>
      </Card>
    </>
  );
}
