import type { Metadata } from "next";
import { Card } from "@/components/ui/card";
import { assignableRoles, workspaceOf } from "@/features/access/roles";
import { InvitationList } from "@/features/people/invitation-list";
import { InviteDialog } from "@/features/people/invite-dialog";
import { MemberList } from "@/features/people/member-list";
import { getMembers, getOpenInvitations } from "@/features/people/queries";
import { requireWorkspace } from "@/server/auth/session";

export const metadata: Metadata = { title: "Team and roles" };

export default async function TeamPage() {
  const { session, membership } = await requireWorkspace("employer");
  const { organisationId, organisationName, role } = membership;
  const [members, open] = await Promise.all([
    getMembers(organisationId, "employer"),
    getOpenInvitations(organisationId),
  ]);
  const invitations = open.filter((invitation) => workspaceOf(invitation.role) === "employer");
  const grantable = assignableRoles(role).filter((option) => workspaceOf(option) === "employer");

  return (
    <>
      <div className="mb-5 flex flex-wrap items-center justify-between gap-4">
        <p className="text-muted-foreground">The people who run payroll.</p>
        <InviteDialog
          label="Invite a colleague"
          organisationId={organisationId}
          organisationName={organisationName}
          roles={grantable.toReversed()}
        />
      </div>
      <Card>
        <MemberList
          members={members}
          workspace="employer"
          organisationId={organisationId}
          viewer={{ userId: session.userId, role }}
        />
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
