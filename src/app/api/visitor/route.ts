import { homeFor, membershipFor } from "@/features/access/access";
import type { Visitor } from "@/features/visitor/visitor";
import { getSession, preferredOrganisation } from "@/server/auth/session";

/** Tells the public pages who is signed in, so that they can stay static. Null for a visitor. */
export async function GET() {
  const session = await getSession();
  let visitor: Visitor | null = null;
  if (session) {
    const { memberships, profile, wallet } = session;
    const preferred = await preferredOrganisation();
    const home = homeFor(memberships, preferred);
    const membership =
      home &&
      membershipFor(memberships, home.includes("employer") ? "employer" : "employee", preferred);
    visitor = {
      wallet,
      name: profile.preferredName || profile.fullName || null,
      organisation: membership ? membership.organisationName : null,
    };
  }
  return Response.json(visitor, { headers: { "Cache-Control": "private, no-store" } });
}
