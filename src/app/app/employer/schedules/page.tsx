import type { Metadata } from "next";
import { PageHeading } from "@/components/page-heading";
import { Card } from "@/components/ui/card";
import { DevelopmentNotice } from "@/components/workspace/development-notice";
import { employerModules } from "@/config/modules";
import { getOrganisation } from "@/features/organisation/queries";
import { suggestFirstDate } from "@/features/payroll/schedule";
import { SchedulePlanner } from "@/features/payroll/schedule-planner";
import { requireWorkspace } from "@/server/auth/session";

export const metadata: Metadata = { title: employerModules.schedules.label };

export default async function SchedulesPage() {
  const { membership } = await requireWorkspace("employer");
  const { payFrequency } = await getOrganisation(membership.organisationId);
  const cadence = payFrequency ?? "monthly";
  const today = new Date().toISOString().slice(0, 10);

  return (
    <>
      <PageHeading title={employerModules.schedules.label}>
        Work out your pay dates before you commit to them.
      </PageHeading>
      <DevelopmentNotice>
        {payFrequency
          ? "The planner starts from the pay cycle in your settings. "
          : "The planner works with any cycle. "}
        It cannot save a schedule or start a pay run yet.
      </DevelopmentNotice>
      <Card className="overflow-hidden">
        <SchedulePlanner
          today={today}
          initial={{
            cadence,
            first: suggestFirstDate(today, cadence),
            everyDays: 10,
            avoidWeekends: true,
          }}
        />
      </Card>
    </>
  );
}
