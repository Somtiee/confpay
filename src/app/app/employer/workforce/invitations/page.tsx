import { UserPlus } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { PageHeading } from "@/components/page-heading";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { employerModules } from "@/config/modules";
import { runsWorkforce } from "@/features/access/roles";
import { canEmailInvitations, getMailProgress } from "@/features/mail/queries";
import { InvitationBoard } from "@/features/people/invitation-board";
import { invitationLink } from "@/features/people/invitation-link";
import { getWorkforceInvitations } from "@/features/people/queries";
import { WorkforceNav } from "@/features/workforce/workforce-nav";
import { getWorkforceSummary } from "@/features/workforce/queries";
import { requireWorkspace } from "@/server/auth/session";

export const metadata: Metadata = { title: "Invitations" };

export default async function InvitationsPage() {
  const { membership } = await requireWorkspace("employer");
  const { organisationId, role } = membership;
  const [invitations, { invited }, emails, progress] = await Promise.all([
    getWorkforceInvitations(organisationId),
    getWorkforceSummary(organisationId),
    canEmailInvitations(organisationId),
    runsWorkforce(role) ? getMailProgress(organisationId, "invitation") : {},
  ]);
  const manages = runsWorkforce(role);
  const invite = manages ? (
    <Button asChild variant="accent">
      <Link href="/app/employer/workforce/new">
        <UserPlus aria-hidden /> Invite someone to pay
      </Link>
    </Button>
  ) : null;
  return (
    <>
      <PageHeading title={employerModules.workforce.label} action={invite}>
        An invitation works once, for 7 days, and only for the wallet it names.
      </PageHeading>
      <WorkforceNav waiting={invited} />
      <Card>
        {invitations.length === 0 ? (
          <EmptyState icon={UserPlus} title="No invitations yet">
            <p>Everyone you invite to be paid is listed here, with what became of it.</p>
          </EmptyState>
        ) : (
          <InvitationBoard
            key={organisationId}
            organisationId={organisationId}
            manages={manages}
            emails={emails}
            progress={progress}
            invitations={invitations}
            links={
              // The link is only worth something to the invited wallet, but it is no use to others.
              manages
                ? Object.fromEntries(
                    invitations
                      .filter(({ state }) => state === "waiting")
                      .map(({ id }) => [id, invitationLink(id)]),
                  )
                : {}
            }
          />
        )}
      </Card>
    </>
  );
}
