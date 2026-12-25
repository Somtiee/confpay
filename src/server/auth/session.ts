import "server-only";
import { redirect } from "next/navigation";
import { cache } from "react";
import { createSupabaseClient } from "@/server/supabase/client";
import { defaultWorkspace, type Membership, membershipFor, type Workspace } from "./access";

export type Session = {
  userId: string;
  email: string | null;
  fullName: string;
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

  const [profile, members] = await Promise.all([
    supabase.from("profiles").select("full_name").eq("id", userId).maybeSingle(),
    supabase
      .from("organisation_members")
      .select("organisation_id, role, organisations(name)")
      .eq("user_id", userId)
      .order("created_at"),
  ]);
  if (profile.error) throw new Error("Could not load the profile", { cause: profile.error });
  if (members.error) throw new Error("Could not load memberships", { cause: members.error });

  return {
    userId,
    email: data.claims.email ?? null,
    fullName: profile.data?.full_name ?? "",
    memberships: members.data.map((member) => ({
      organisationId: member.organisation_id,
      organisationName: member.organisations.name,
      role: member.role,
    })),
  };
});

export async function requireSession(): Promise<Session> {
  return (await getSession()) ?? redirect("/sign-in");
}

/**
 * Guards a page of one workspace. Call it in the page as well as the layout: Next.js does not
 * re-run a layout when navigating between its pages.
 */
export async function requireWorkspace(workspace: Workspace) {
  const session = await requireSession();
  const membership = membershipFor(session.memberships, workspace);
  if (!membership) redirect("/workspace");
  return { session, membership };
}

/** Guards pages both workspaces share, and says which one to show them in. */
export async function requireAnyWorkspace() {
  const session = await requireSession();
  const workspace = defaultWorkspace(session.memberships);
  if (!workspace) redirect("/workspace");
  return { session, workspace, membership: membershipFor(session.memberships, workspace)! };
}
