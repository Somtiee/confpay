import type { Metadata } from "next";
import { PageHeading } from "@/components/page-heading";
import { Card } from "@/components/ui/card";
import { BackLink } from "@/components/workspace/back-link";
import { employerModules } from "@/config/modules";
import { readsPay, runsWorkforce } from "@/features/access/roles";
import { canEmailInvitations } from "@/features/mail/queries";
import { PersonForm } from "@/features/workforce/person-form";
import { getOrganisationSettings, getWorkforceSummary } from "@/features/workforce/queries";
import { requireWorkspace } from "@/server/auth/session";
import { sealingConfigured } from "@/server/sealed";

const { workforce } = employerModules;

export const metadata: Metadata = { title: "Invite someone to pay" };

export default async function NewPersonPage() {
  const { membership } = await requireWorkspace("employer", runsWorkforce);
  const { organisationId, organisationName, role } = membership;
  const [settings, { departments }, emails] = await Promise.all([
    getOrganisationSettings(organisationId),
    getWorkforceSummary(organisationId),
    canEmailInvitations(organisationId),
  ]);
  return (
    <div className="mx-auto max-w-2xl">
      <BackLink href={workforce.href}>{workforce.label}</BackLink>
      <PageHeading title="Invite someone to pay">
        They join once the wallet you name here has signed for it.
      </PageHeading>
      <Card className="p-5 sm:p-7">
        <PersonForm
          organisationId={organisationId}
          organisationName={organisationName}
          departments={departments.flatMap(({ name }) => name ?? [])}
          emails={emails}
          mayReadPay={sealingConfigured && readsPay(role, settings)}
        />
      </Card>
    </div>
  );
}
