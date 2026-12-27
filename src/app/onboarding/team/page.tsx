import type { Metadata } from "next";
import { ActionButton } from "@/components/action-button";
import { StepHeading } from "@/components/step-heading";
import { Card } from "@/components/ui/card";
import { assignableRoles, workspaceOf } from "@/features/access/roles";
import { continueFrom } from "@/features/organisation/actions";
import { requireOrganisationInSetup } from "@/features/organisation/queries";
import { canEmailInvitations, getMailProgress } from "@/features/mail/queries";
import { TeamMailbox } from "@/features/mail/team-mailbox";
import { InvitationList } from "@/features/people/invitation-list";
import { InviteForm } from "@/features/people/invite-form";
import { getOpenInvitations } from "@/features/people/queries";

export const metadata: Metadata = { title: "Your team" };

export default async function TeamStep({ searchParams }: PageProps<"/onboarding/team">) {
  const { membership, organisation } = await requireOrganisationInSetup();
  const { id, name } = organisation.details;
  const [invitations, emails, progress, { google }] = await Promise.all([
    getOpenInvitations(id),
    canEmailInvitations(id),
    getMailProgress(id, "invitation"),
    searchParams,
  ]);
  const grantable = assignableRoles(membership.role);
  // Least access first, because the first is preselected.
  const roles = grantable.filter((role) => workspaceOf(role) === "employer" && role !== "owner");

  return (
    <>
      <StepHeading title="Who runs payroll with you?">
        Invite colleagues by their wallet address. The people you pay come later, in Workforce.
      </StepHeading>
      <TeamMailbox
        organisationId={id}
        organisationName={name}
        outcome={typeof google === "string" ? google : undefined}
      />
      <Card className="p-5">
        <InviteForm
          organisationId={id}
          organisationName={name}
          roles={roles.toReversed()}
          emails={emails}
        />
      </Card>
      {invitations.length > 0 ? (
        <Card className="mt-6">
          <h2 className="border-b px-5 py-3.5 text-sm font-medium">Waiting for an answer</h2>
          <InvitationList
            invitations={invitations}
            revocable={grantable}
            emails={emails}
            progress={progress}
          />
        </Card>
      ) : null}
      <ActionButton
        className="mt-6"
        action={continueFrom.bind(null, id, "team")}
        pendingLabel="Continuing…"
      >
        {invitations.length > 0 ? "Continue" : "Skip for now"}
      </ActionButton>
    </>
  );
}
