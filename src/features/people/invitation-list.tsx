import { ActionButton } from "@/components/action-button";
import { Badge } from "@/components/ui/badge";
import { type MemberRole, ROLE_DETAILS } from "@/features/access/roles";
import { formatDate } from "@/lib/format-date";
import { revokeInvitation } from "./actions";
import type { Invitation } from "./queries";

export function InvitationList({
  invitations,
  revocable,
}: {
  invitations: readonly Invitation[];
  /** The roles whose invitations this person may take back. */
  revocable: readonly MemberRole[];
}) {
  // Rendered per request, so "now" is the time of the visit.
  const now = new Date();
  return (
    <ul className="divide-y">
      {invitations.map(({ id, email, role, expiresAt }) => {
        const expired = new Date(expiresAt) <= now;
        return (
          <li key={id} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-3.5">
            <div className="min-w-0 flex-1 basis-56">
              <p className="truncate text-sm font-medium">{email}</p>
              <p className="text-sm text-muted-foreground">
                {expired
                  ? "Expired. Invite them again for a new link."
                  : `Expires ${formatDate(expiresAt)}`}
              </p>
            </div>
            <Badge>{ROLE_DETAILS[role].label}</Badge>
            {revocable.includes(role) ? (
              <ActionButton
                action={revokeInvitation.bind(null, id)}
                pendingLabel="Cancelling…"
                variant="ghost"
                size="sm"
                aria-label={`Cancel the invitation for ${email}`}
              >
                Cancel
              </ActionButton>
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}
