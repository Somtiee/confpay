import type { Metadata, Route } from "next";
import { PageHeading } from "@/components/page-heading";
import { Card, CardHeader } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { employerModules } from "@/config/modules";
import { assignableRoles, workspaceOf } from "@/features/access/roles";
import { InvitationList } from "@/features/people/invitation-list";
import { InviteDialog } from "@/features/people/invite-dialog";
import { MemberActions } from "@/features/people/member-actions";
import { getMembers, getOpenInvitations, memberName } from "@/features/people/queries";
import { WorkforceDirectory } from "@/features/people/workforce-directory";
import { shortAddress } from "@/lib/address";
import { requireWorkspace } from "@/server/auth/session";

const { workforce } = employerModules;

export const metadata: Metadata = { title: workforce.label };

export default async function WorkforcePage() {
  const { membership } = await requireWorkspace("employer");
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
      <PageHeading title={workforce.label} action={empty ? null : invite}>
        The employees and contractors you pay.
      </PageHeading>
      <Card>
        {empty ? (
          <EmptyState icon={workforce.icon} title="Nobody here yet" action={invite}>
            <p>Invite people by wallet address. They appear once that wallet has accepted.</p>
          </EmptyState>
        ) : (
          <WorkforceDirectory
            entries={members.map((member) => {
              const name = memberName(member);
              return {
                id: member.userId,
                name,
                detail: member.wallet ? shortAddress(member.wallet) : "Joined before wallets",
                kind: member.role === "contractor" ? "contractor" : "employee",
                wallet: member.wallet,
                email: member.email,
                ready: member.hasWallet,
                href: `${workforce.href}/${member.userId}` as Route,
                actions: grantable.includes(member.role) ? (
                  <MemberActions
                    member={member}
                    name={name}
                    organisationId={organisationId}
                    workspace="employee"
                    choices={grantable}
                  />
                ) : null,
              };
            })}
          />
        )}
      </Card>
      {invitations.length > 0 ? (
        <Card className="mt-4">
          <CardHeader
            title="Waiting for an answer"
            hint="Only the invited wallet can accept"
            className="border-b pb-3"
          />
          <InvitationList invitations={invitations} revocable={grantable} />
        </Card>
      ) : null}
    </>
  );
}
