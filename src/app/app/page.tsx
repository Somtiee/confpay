import { redirect } from "next/navigation";
import { homeFor } from "@/features/access/access";
import { preferredOrganisation, requireSession } from "@/server/auth/session";

/** Sends people where their memberships allow. */
export default async function AppPage() {
  const { memberships } = await requireSession();
  redirect(homeFor(memberships, await preferredOrganisation()) ?? "/start");
}
