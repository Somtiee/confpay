import "server-only";
import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { cache } from "react";
import { type Membership, membershipFor, mustFinishSetup } from "@/features/access/access";
import type { MemberRole, Workspace } from "@/features/access/roles";
import { createSupabaseClient } from "@/server/supabase/client";

/** Remembers which organisation someone last worked in. A preference: it grants nothing. */
export const ORGANISATION_COOKIE = "confpay-organisation";

export type Session = {
  userId: string;
  email: string;
  profile: {
    fullName: string;
    preferredName: string | null;
    country: string | null;
    onboarded: boolean;
  };
  memberships: Membership[];
};

/** The signed-in person, read once per request. Null when signed out or auth is not configured. */
export const getSession = cache(async (): Promise<Session | null> => {
  const supabase = await createSupabaseClient();
  if (!supabase) return null;

  // getClaims verifies the token signature; getSession would trust the cookie as it is.
  const { data } = await supabase.auth.getClaims();
  if (!data) return null;
  const userId = data.claims.sub;

  // Roles come from the database on every request, so removing one takes effect at once.
  const [profile, roles] = await Promise.all([
    supabase
      .from("profiles")
      .select("email, full_name, preferred_name, country, onboarded_at")
      .eq("id", userId)
      .maybeSingle(),
    supabase
      .from("member_roles")
      .select("organisation_id, role, workspace, organisations(name, onboarded_at)")
      .eq("user_id", userId)
      .order("granted_at"),
  ]);
  if (profile.error) throw new Error("Could not load the profile", { cause: profile.error });
  if (roles.error) throw new Error("Could not load memberships", { cause: roles.error });
  // The account was deleted, but its token has not expired yet.
  if (!profile.data) return null;

  return {
    userId,
    email: profile.data.email,
    profile: {
      fullName: profile.data.full_name,
      preferredName: profile.data.preferred_name,
      country: profile.data.country,
      onboarded: profile.data.onboarded_at !== null,
    },
    memberships: roles.data.map((row) => ({
      organisationId: row.organisation_id,
      organisationName: row.organisations.name,
      role: row.role,
      workspace: row.workspace,
      organisationReady: row.organisations.onboarded_at !== null,
    })),
  };
});

export async function requireSession(): Promise<Session> {
  return (await getSession()) ?? redirect("/sign-in");
}

export async function preferredOrganisation() {
  return (await cookies()).get(ORGANISATION_COOKIE)?.value;
}

/**
 * Guards a page of one workspace. Call it in the page as well as the layout: Next.js does not
 * re-run a layout when navigating between its pages. `allowed` narrows it to some of the roles.
 */
export async function requireWorkspace(
  workspace: Workspace,
  allowed: (role: MemberRole) => boolean = () => true,
) {
  const session = await requireSession();
  const membership = membershipFor(session.memberships, workspace, await preferredOrganisation());
  if (!membership) redirect("/app");
  if (mustFinishSetup(membership)) redirect("/onboarding");
  if (workspace === "employee" && !session.profile.onboarded) {
    redirect(session.profile.country ? "/welcome/wallet" : "/welcome");
  }
  if (!allowed(membership.role)) notFound();
  return { session, membership };
}

/**
 * Guards a server action that names an organisation. The name comes from the browser, so it is
 * looked up among the caller's own memberships. Row level security checks again underneath.
 */
export async function authoriseEmployer(
  organisationId: string,
  allowed: (role: MemberRole) => boolean,
) {
  const session = await requireSession();
  const membership = session.memberships.find(
    (candidate) =>
      candidate.workspace === "employer" && candidate.organisationId === organisationId,
  );
  return membership && allowed(membership.role) ? { session, membership } : null;
}
