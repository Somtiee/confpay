import { MailOpen } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { PagedList } from "@/components/ui/paged-list";
import { ROLE_DETAILS } from "@/features/access/roles";
import { getWaitingInvitations } from "./preview";

/** Invitations from other organisations, for someone who already has a workspace. */
export async function InvitationBanner() {
  const invitations = await getWaitingInvitations();
  if (invitations.length === 0) return null;
  return (
    <section
      aria-label="Invitations"
      className="mb-4 animate-enter rounded-lg bg-accent-soft text-sm"
    >
      <PagedList
        size={3}
        className="divide-y divide-accent/20 px-5"
        barClassName="border-accent/20"
      >
        {invitations.map(({ id, organisationName, role }) => (
          <li key={id} className="flex flex-wrap items-center gap-x-4 gap-y-3 py-4">
            <MailOpen aria-hidden className="size-5 shrink-0 text-accent-text" />
            <div className="min-w-0 flex-1 basis-52">
              <p className="font-semibold break-words">{organisationName} has invited you</p>
              <p>
                Your role there: {ROLE_DETAILS[role].label.toLowerCase()}. You keep this account.
                Join only if you know them.
              </p>
            </div>
            <Button asChild variant="accent" size="sm" className="max-sm:w-full">
              <Link href={`/invite/${id}` as Route} aria-label={`Join ${organisationName}`}>
                Join
              </Link>
            </Button>
          </li>
        ))}
      </PagedList>
    </section>
  );
}
