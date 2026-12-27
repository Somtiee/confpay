import { ActionButton } from "@/components/action-button";
import { Badge } from "@/components/ui/badge";
import { PagedList } from "@/components/ui/paged-list";
import { type MemberRole, ROLE_DETAILS } from "@/features/access/roles";
import { formatDate } from "@/lib/format-date";
import { shortAddress } from "@/lib/address";
import { EmailInvitationButton } from "@/features/mail/email-invitation";
import { progressText } from "@/features/mail/progress";
import type { Progress } from "@/features/mail/queries";
import { revokeInvitation } from "./actions";
import { CopyLink } from "./copy-link";
import { invitationLink } from "./invitation-link";
import type { Invitation } from "./queries";

export function InvitationList({
  invitations,
  revocable,
  emails = false,
  progress = {},
}: {
  invitations: readonly Invitation[];
  /** The roles whose invitations this person may take back. */
  revocable: readonly MemberRole[];
  /** Whether the viewer can have these emailed. */
  emails?: boolean;
  /** How emails about them went. */
  progress?: Readonly<Record<string, Progress>>;
}) {
  // Rendered per request, so "now" is the time of the visit.
  const now = new Date();
  return (
    <PagedList className="divide-y">
      {invitations.map(({ id, wallet, role, expiresAt }) => {
        const expired = new Date(expiresAt) <= now;
        return (
          <li key={id} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-3.5">
            <div className="min-w-0 flex-1 basis-56">
              <p className="font-mono text-xs break-all">{wallet}</p>
              <p className="text-sm text-muted-foreground">
                {expired
                  ? "Expired. Invite this wallet again."
                  : `Expires ${formatDate(expiresAt)}`}
                {progress[id] ? `. ${progressText(progress[id])}` : ""}
              </p>
            </div>
            <Badge>{ROLE_DETAILS[role].label}</Badge>
            {expired ? null : (
              <CopyLink
                link={invitationLink(id)}
                variant="ghost"
                size="sm"
                aria-label={`Copy link for ${shortAddress(wallet)}`}
              />
            )}
            {!expired && emails && revocable.includes(role) ? (
              <EmailInvitationButton invitationId={id} who={shortAddress(wallet)} address={null} />
            ) : null}
            {revocable.includes(role) ? (
              <ActionButton
                action={revokeInvitation.bind(null, id)}
                pendingLabel="Cancelling…"
                variant="ghost"
                size="sm"
                aria-label={`Cancel the invitation for ${shortAddress(wallet)}`}
              >
                Cancel
              </ActionButton>
            ) : null}
          </li>
        );
      })}
    </PagedList>
  );
}
