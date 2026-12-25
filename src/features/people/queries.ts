import "server-only";
import type { MemberRole, Workspace } from "@/features/access/roles";
import { requireSupabase } from "@/server/supabase/client";

export type Member = {
  userId: string;
  name: string;
  email: string;
  role: MemberRole;
  hasWallet: boolean;
};

export type Invitation = { id: string; email: string; role: MemberRole; expiresAt: string };

/** One side of an organisation. Row level security returns nothing to people outside it. */
export async function getMembers(organisationId: string, workspace: Workspace): Promise<Member[]> {
  const supabase = await requireSupabase();
  const roles = await supabase
    .from("member_roles")
    .select("user_id, role, profiles(full_name, email)")
    .eq("organisation_id", organisationId)
    .eq("workspace", workspace)
    .order("granted_at");
  if (roles.error) throw new Error("Could not load the members", { cause: roles.error });

  const wallets = await supabase
    .from("personal_wallets")
    .select("user_id")
    .in(
      "user_id",
      roles.data.map((row) => row.user_id),
    );
  if (wallets.error) throw new Error("Could not load the wallets", { cause: wallets.error });
  const withWallet = new Set(wallets.data.map((row) => row.user_id));

  return roles.data.map(({ user_id, role, profiles }) => ({
    userId: user_id,
    name: profiles.full_name,
    email: profiles.email,
    role,
    hasWallet: withWallet.has(user_id),
  }));
}

/** Invitations nobody has used yet, expired ones included so they can be sent again. */
export async function getOpenInvitations(organisationId: string): Promise<Invitation[]> {
  const { data, error } = await (
    await requireSupabase()
  )
    .from("invitations")
    .select("id, email, role, expires_at")
    .eq("organisation_id", organisationId)
    .is("accepted_at", null)
    .is("revoked_at", null)
    .order("created_at", { ascending: false });
  if (error) throw new Error("Could not load the invitations", { cause: error });
  return data.map(({ id, email, role, expires_at }) => ({
    id,
    email,
    role,
    expiresAt: expires_at,
  }));
}
