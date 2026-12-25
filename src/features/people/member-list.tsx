import { Badge } from "@/components/ui/badge";
import {
  assignableRoles,
  type MemberRole,
  ROLE_DETAILS,
  type Workspace,
  workspaceOf,
} from "@/features/access/roles";
import { shortAddress } from "@/lib/address";
import { MemberActions } from "./member-actions";
import { type Member, memberName } from "./queries";

export function MemberList({
  members,
  workspace,
  organisationId,
  viewer,
}: {
  members: readonly Member[];
  workspace: Workspace;
  organisationId: string;
  viewer: { userId: string; role: MemberRole };
}) {
  const grantable = assignableRoles(viewer.role);
  const choices = grantable.filter((role) => workspaceOf(role) === workspace);

  return (
    <ul className="divide-y">
      {members.map((member) => (
        <li key={member.userId} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-3.5">
          <div className="min-w-0 flex-1 basis-56">
            <p className="truncate text-sm font-medium">
              {memberName(member)}
              {member.userId === viewer.userId ? (
                <span className="font-normal text-muted-foreground"> (you)</span>
              ) : null}
            </p>
            <p className="truncate text-sm text-muted-foreground">
              {member.wallet ? (
                <span className="font-mono text-xs" title={member.wallet}>
                  {shortAddress(member.wallet)}
                </span>
              ) : (
                "Joined before wallets"
              )}
              {member.email ? <span> · {member.email}</span> : null}
            </p>
          </div>
          {workspace === "employee" ? (
            <Badge>{member.hasWallet ? "Ready to be paid" : "Pay wallet not chosen"}</Badge>
          ) : null}
          <Badge>{ROLE_DETAILS[member.role].label}</Badge>
          {grantable.includes(member.role) ? (
            <MemberActions
              member={member}
              name={memberName(member)}
              organisationId={organisationId}
              workspace={workspace}
              choices={choices}
            />
          ) : null}
        </li>
      ))}
    </ul>
  );
}
