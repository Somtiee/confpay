import type { Metadata } from "next";
import { z } from "zod";
import { PageHeading } from "@/components/page-heading";
import { Alert } from "@/components/ui/alert";
import { Card } from "@/components/ui/card";
import { BackLink } from "@/components/workspace/back-link";
import { employerModules } from "@/config/modules";
import { preparesPayroll, runsWorkforce } from "@/features/access/roles";
import { NewRunForm } from "@/features/payroll/new-run-form";
import { getPayCalendar, getRun, todayIn } from "@/features/payroll/queries";
import { getOrganisationSettings } from "@/features/workforce/queries";
import { requireWorkspace } from "@/server/auth/session";

export const metadata: Metadata = { title: "New pay run" };

export default async function NewRunPage({ searchParams }: PageProps<"/app/employer/payroll/new">) {
  const { membership } = await requireWorkspace("employer", runsWorkforce);
  const { organisationId, role } = membership;
  const corrects = z.uuid().safeParse((await searchParams).corrects);
  const [settings, { timeZone }, finished] = await Promise.all([
    getOrganisationSettings(organisationId),
    getPayCalendar(organisationId),
    corrects.success ? getRun(organisationId, corrects.data) : null,
  ]);
  return (
    <div className="mx-auto max-w-2xl">
      <BackLink href={employerModules.payroll.href}>Payroll</BackLink>
      <PageHeading title={finished ? "Correct a run" : "New pay run"}>
        For anything outside your regular schedules. It starts as a draft.
      </PageHeading>
      {preparesPayroll(role, settings) ? (
        <Card>
          <NewRunForm
            organisationId={organisationId}
            today={todayIn(timeZone)}
            correcting={finished && { id: finished.id, name: finished.name }}
          />
        </Card>
      ) : (
        <Alert>
          A run holds what people are paid, and your role cannot read that. An owner can change this
          in Privacy and alerts.
        </Alert>
      )}
    </div>
  );
}
