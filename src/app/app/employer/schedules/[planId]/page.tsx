import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { z } from "zod";
import { PageHeading } from "@/components/page-heading";
import { Alert } from "@/components/ui/alert";
import { Card, CardHeader } from "@/components/ui/card";
import { pageHref, PageLinks } from "@/components/ui/page-bar";
import { BackLink } from "@/components/workspace/back-link";
import { employerModules } from "@/config/modules";
import { preparesPayroll, runsWorkforce } from "@/features/access/roles";
import { CopilotHints } from "@/features/copilot/copilot-hints";
import { typed } from "@/features/payroll/lines";
import { NextSteps } from "@/features/payroll/next-steps";
import { PlanActions } from "@/features/payroll/plan-actions";
import { PlanForm } from "@/features/payroll/plan-form";
import { getPlanOwners } from "@/features/payroll/plan-owners";
import { PlanStatusBadge } from "@/features/payroll/plan-status";
import {
  getCandidates,
  getPayCalendar,
  getPlan,
  getRunPage,
  todayIn,
} from "@/features/payroll/queries";
import { countApprovers } from "@/features/payroll/readiness";
import { describeRule } from "@/features/payroll/recurrence";
import { RunList } from "@/features/payroll/run-list";
import { getOrganisationSettings } from "@/features/workforce/queries";
import { formatDate, formatMoment } from "@/lib/format-date";
import { pageFrom } from "@/lib/pages";
import { requireWorkspace } from "@/server/auth/session";

export const metadata: Metadata = { title: "Schedule" };

const SIZE = 10;

export default async function PlanPage({
  params,
  searchParams,
}: PageProps<"/app/employer/schedules/[planId]">) {
  const { session, membership } = await requireWorkspace("employer");
  const { organisationId, role } = membership;
  const id = z.uuid().safeParse((await params).planId);
  if (!id.success) notFound();
  const [plan, settings] = await Promise.all([
    getPlan(organisationId, id.data),
    getOrganisationSettings(organisationId),
  ]);
  if (!plan) notFound();
  const prepares = preparesPayroll(role, settings);
  const [calendar, people, owners, approvers, runs, latest] = await Promise.all([
    getPayCalendar(organisationId),
    getCandidates(organisationId),
    getPlanOwners(organisationId),
    countApprovers(organisationId),
    getRunPage(organisationId, {
      planId: plan.id,
      page: pageFrom((await searchParams).page),
      size: SIZE,
    }),
    getRunPage(organisationId, { planId: plan.id, page: 1, size: SIZE }),
  ]);
  const editing = prepares && plan.status !== "archived" && !plan.unreadable;

  return (
    <>
      <BackLink href={employerModules.schedules.href}>Recurring schedules</BackLink>
      <PageHeading title={plan.name} action={<PlanStatusBadge status={plan.status} />}>
        {describeRule(plan.rule)}.{" "}
        {plan.status === "active" && plan.nextPayDate && plan.nextRunAt
          ? `Next pay date ${formatDate(plan.nextPayDate)}. Its run is prepared ${formatMoment(plan.nextRunAt, calendar.timeZone)}.`
          : plan.status === "paused"
            ? "Paused: no runs are prepared until you resume it."
            : null}
      </PageHeading>
      {runsWorkforce(role) ? (
        <div className="mb-6">
          <PlanActions plan={plan} mayPrepare={prepares} />
        </div>
      ) : null}
      {plan.status === "active" ? (
        <CopilotHints
          tasks={prepares ? ["prepare", "changes", "check"] : ["changes", "check"]}
          subject={{ kind: "schedule", id: plan.id }}
        />
      ) : null}
      {plan.status === "active" && plan.nextRunAt && prepares ? (
        <NextSteps
          prepared={formatMoment(plan.nextRunAt, calendar.timeZone)}
          waiting={
            latest.rows.findLast(
              ({ status }) => status !== "completed" && status !== "cancelled",
            ) ?? null
          }
        />
      ) : null}
      {runs.total > 0 ? (
        <Card id="runs" className="mb-4 overflow-hidden">
          <CardHeader title="Its runs" hint="Changes below count for runs not prepared yet" />
          <div className="mt-2 border-t">
            <RunList runs={runs.rows} caption={`Runs of ${plan.name}`} />
          </div>
          <PageLinks
            {...runs}
            size={SIZE}
            href={(to) => pageHref(`${employerModules.schedules.href}/${plan.id}`, "runs", to)}
          />
        </Card>
      ) : null}
      {editing ? (
        <PlanForm
          key={plan.id}
          organisationId={organisationId}
          people={people}
          owners={owners}
          calendar={calendar}
          today={todayIn(calendar.timeZone)}
          approvers={approvers}
          plan={{
            id: plan.id,
            name: plan.name,
            // Its owner may have left. Someone has to take it over before it can be saved.
            ownerId: owners.some(({ value }) => value === plan.ownerId)
              ? plan.ownerId!
              : session.userId,
            rule: plan.rule,
            approvals: plan.approvals,
            separateApprover: plan.separateApprover,
            members: plan.members.map(({ workerId, base }) => ({
              workerId,
              base: base === null ? "" : typed(base),
            })),
          }}
        />
      ) : (
        <Alert>
          {plan.status === "archived"
            ? "This schedule is archived. Its runs stay on record."
            : plan.unreadable && prepares
              ? "The amounts in this schedule cannot be opened here. The site's encryption key may be missing or have changed."
              : `This schedule pays ${plan.people} ${plan.people === 1 ? "person" : "people"}. Your role cannot read what they are paid, so it cannot change it either.`}
        </Alert>
      )}
    </>
  );
}
