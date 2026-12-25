import type { Route } from "next";
import { redirect } from "next/navigation";
import { homeFor } from "@/features/access/access";
import { readPendingInvitation } from "@/features/invitations/cookie";
import { preferredOrganisation, requireSession } from "@/server/auth/session";

/** Sends people where their memberships allow, or back to the invitation they came for. */
export default async function AppPage() {
  const { memberships } = await requireSession();
  const invitation = await readPendingInvitation();
  if (invitation) redirect(`/invite/${invitation}` as Route);
  redirect(homeFor(memberships, await preferredOrganisation()) ?? "/start");
}
