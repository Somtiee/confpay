import type { Metadata } from "next";
import { PageHeading } from "@/components/page-heading";
import { Card } from "@/components/ui/card";
import { BackLink } from "@/components/workspace/back-link";
import { employerModules } from "@/config/modules";
import { runsWorkforce } from "@/features/access/roles";
import { canEmailInvitations } from "@/features/mail/queries";
import { ImportWizard } from "@/features/workforce/import-wizard";
import { requireWorkspace } from "@/server/auth/session";

const { workforce } = employerModules;

export const metadata: Metadata = { title: "Import people" };

export default async function ImportPage() {
  const { membership } = await requireWorkspace("employer", runsWorkforce);
  return (
    <>
      <BackLink href={workforce.href}>{workforce.label}</BackLink>
      <PageHeading title="Import people">
        Add your team from a spreadsheet, checked row by row.
      </PageHeading>
      <Card>
        <ImportWizard
          key={membership.organisationId}
          organisationId={membership.organisationId}
          emails={await canEmailInvitations(membership.organisationId)}
        />
      </Card>
    </>
  );
}
