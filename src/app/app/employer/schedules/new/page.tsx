import type { Metadata } from "next";
import { PageHeading } from "@/components/page-heading";
import { Alert } from "@/components/ui/alert";
import { BackLink } from "@/components/workspace/back-link";
import { employerModules } from "@/config/modules";
import { preparesPayroll, runsWorkforce } from "@/features/access/roles";
import { getOrganisation } from "@/features/organisation/queries";
import { getPaymentControls } from "@/features/payments/queries";
import { PlanForm } from "@/features/payroll/plan-form";
import { getPlanOwners } from "@/features/payroll/plan-owners";
import { getCandidates, getPayCalendar, todayIn } from "@/features/payroll/queries";
import { countApprovers } from "@/features/payroll/readiness";
import { getOrganisationSettings } from "@/features/workforce/queries";
import { requireWorkspace } from "@/server/auth/session";

export const metadata: Metadata = { title: "New schedule" };

export default async function NewPlanPage() {
  const { session, membership } = await requireWorkspace("employer", runsWorkforce);
  const { organisationId, role } = membership;
  const settings = await getOrganisationSettings(organisationId);
  const heading = (
    <>
      <BackLink href={employerModules.schedules.href}>Recurring schedules</BackLink>
      <PageHeading title="New schedule">
        It prepares a pay run for every payday, and waits for you to check and approve it.
      </PageHeading>
    </>
  );
  if (!preparesPayroll(role, settings)) {
    return (
      <>
        {heading}
        <Alert>
          A schedule holds what people are paid, and your role cannot read that. An owner can change
          this in Privacy and alerts.
        </Alert>
      </>
    );
  }
  const [organisation, calendar, people, owners, approvers, controls] = await Promise.all([
    getOrganisation(organisationId),
    getPayCalendar(organisationId),
    getCandidates(organisationId),
    getPlanOwners(organisationId),
    countApprovers(organisationId),
    getPaymentControls(organisationId),
  ]);
  const today = todayIn(calendar.timeZone);
  return (
    <>
      {heading}
      <PlanForm
        organisationId={organisationId}
        people={people}
        owners={owners}
        calendar={calendar}
        today={today}
        approvers={approvers}
        plan={{
          id: null,
          name: "",
          ownerId: session.userId,
          approvals: Number(controls.policy.approvals),
          // Two pairs of eyes, wherever there are two people to look.
          separateApprover: approvers > 1,
          members: [],
          rule: {
            frequency: organisation.payFrequency ?? "monthly",
            startsOn: today,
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
          },
        }}
      />
    </>
  );
}
