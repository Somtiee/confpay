import { Avatar } from "@/components/product/person";
import { Badge } from "@/components/ui/badge";
import { PagedList } from "@/components/ui/paged-list";
import {
  assignableRoles,
  type MemberRole,
  ROLE_DETAILS,
  workspaceOf,
} from "@/features/access/roles";
import { shortAddress } from "@/lib/address";
import { MemberActions } from "./member-actions";
import { type Member, memberName } from "./queries";

/** The people who run payroll. Those who are paid are in WorkforceDirectory. */
export function MemberList({
  members,
  organisationId,
  viewer,
}: {
  members: readonly Member[];
  organisationId: string;
  viewer: { userId: string; role: MemberRole };
}) {
  const grantable = assignableRoles(viewer.role);
  const choices = grantable.filter((role) => workspaceOf(role) === "employer");

  return (
    <PagedList className="divide-y">
      {members.map((member) => (
        <li key={member.userId} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-3.5">
          <Avatar name={memberName(member)} />
          <div className="min-w-0 flex-1 basis-48">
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
          <Badge>{ROLE_DETAILS[member.role].label}</Badge>
          {grantable.includes(member.role) ? (
            <MemberActions
              member={member}
              name={memberName(member)}
              organisationId={organisationId}
              workspace="employer"
              choices={choices}
            />
          ) : null}
        </li>
      ))}
    </PagedList>
  );
}
