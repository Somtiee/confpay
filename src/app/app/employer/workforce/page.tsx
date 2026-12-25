import type { Metadata } from "next";
import { PageHeading } from "@/components/page-heading";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { employerModules } from "@/config/modules";
import { assignableRoles, workspaceOf } from "@/features/access/roles";
import { InvitationList } from "@/features/people/invitation-list";
import { InviteDialog } from "@/features/people/invite-dialog";
import { MemberList } from "@/features/people/member-list";
import { getMembers, getOpenInvitations } from "@/features/people/queries";
import { requireWorkspace } from "@/server/auth/session";

export const metadata: Metadata = { title: employerModules.workforce.label };

export default async function WorkforcePage() {
  const { session, membership } = await requireWorkspace("employer");
  const { organisationId, organisationName, role } = membership;
  const [members, open] = await Promise.all([
    getMembers(organisationId, "employee"),
    getOpenInvitations(organisationId),
  ]);
  const invitations = open.filter((invitation) => workspaceOf(invitation.role) === "employee");
  const grantable = assignableRoles(role).filter((option) => workspaceOf(option) === "employee");
  const invite = (
    <InviteDialog
      label="Invite someone to pay"
      organisationId={organisationId}
      organisationName={organisationName}
      roles={grantable}
    />
  );
  const empty = members.length === 0;

  return (
    <>
      <PageHeading title={employerModules.workforce.label} action={empty ? null : invite}>
        The employees and contractors you pay.
      </PageHeading>
      <Card>
        {empty ? (
          <EmptyState icon={employerModules.workforce.icon} title="Nobody here yet" action={invite}>
            <p>
              People appear once they accept an invitation. They add their own details and wallet.
            </p>
          </EmptyState>
        ) : (
          <MemberList
            members={members}
            workspace="employee"
            organisationId={organisationId}
            viewer={{ userId: session.userId, role }}
          />
        )}
      </Card>
      {invitations.length > 0 ? (
        <Card className="mt-6">
          <h2 className="border-b px-5 py-3.5 text-sm font-medium">Waiting for an answer</h2>
          <InvitationList invitations={invitations} revocable={grantable} />
        </Card>
      ) : null}
    </>
  );
}
