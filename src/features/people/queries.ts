import "server-only";
import type { MemberRole, Workspace } from "@/features/access/roles";
import { shortAddress } from "@/lib/address";
import { requireSupabase } from "@/server/supabase/client";

export type Member = {
  userId: string;
  name: string;
  /** The wallet they joined with. Their other wallets are not visible here. */
  wallet: string | null;
  email: string | null;
  role: MemberRole;
  hasWallet: boolean;
  joinedAt: string;
};

export type Invitation = { id: string; wallet: string; role: MemberRole; expiresAt: string };

/** One side of an organisation. Row level security returns nothing to people outside it. */
export async function getMembers(organisationId: string, workspace: Workspace): Promise<Member[]> {
  const supabase = await requireSupabase();
  const roles = await supabase
    .from("member_roles")
    .select("user_id, role, granted_at, profiles(full_name, email)")
    .eq("organisation_id", organisationId)
    .eq("workspace", workspace)
    .order("granted_at");
  if (roles.error) throw new Error("Could not load the members", { cause: roles.error });

  const people = roles.data.map((row) => row.user_id);
  const [wallets, joined] = await Promise.all([
    supabase.from("personal_wallets").select("user_id").in("user_id", people),
    supabase
      .from("organisation_members")
      .select("user_id, wallet_address")
      .eq("organisation_id", organisationId)
      .in("user_id", people),
  ]);
  const error = wallets.error ?? joined.error;
  if (error) throw new Error("Could not load the wallets", { cause: error });
  const joinedWith = new Map(joined.data!.map((row) => [row.user_id, row.wallet_address]));
  const withWallet = new Set(wallets.data!.map((row) => row.user_id));

  return roles.data.map(({ user_id, role, granted_at, profiles }) => ({
    userId: user_id,
    name: profiles.full_name,
    wallet: joinedWith.get(user_id) ?? null,
    email: profiles.email,
    role,
    hasWallet: withWallet.has(user_id),
    joinedAt: granted_at,
  }));
}

/** Invitations nobody has used yet, expired ones included so they can be sent again. */
export async function getOpenInvitations(organisationId: string): Promise<Invitation[]> {
  const { data, error } = await (
    await requireSupabase()
  )
    .from("invitations")
    .select("id, wallet_address, role, expires_at")
    .eq("organisation_id", organisationId)
    .is("accepted_at", null)
    .is("revoked_at", null)
    .order("created_at", { ascending: false });
  if (error) throw new Error("Could not load the invitations", { cause: error });
  return data.map(({ id, wallet_address, role, expires_at }) => ({
    id,
    // Invitations without a wallet predate wallets, and all of those were cancelled.
    wallet: wallet_address!,
    role,
    expiresAt: expires_at,
  }));
}

export type InvitationState = "waiting" | "expired" | "accepted" | "cancelled";
export type InvitationRecord = {
  id: string;
  wallet: string;
  role: MemberRole;
  /** Who it was for, where the employer wrote that down. */
  name: string | null;
  workerId: string | null;
  createdAt: string;
  expiresAt: string;
  state: InvitationState;
  /** The latest for someone who has not joined, so a new one can take its place. */
  renewable: boolean;
  /** The contact address on record, to email it to. */
  email: string | null;
};

/** The invitations of people to pay, answered ones included, newest first. */
export async function getWorkforceInvitations(organisationId: string): Promise<InvitationRecord[]> {
  const { data, error } = await (
    await requireSupabase()
  )
    .from("invitations")
    .select(
      "id, wallet_address, role, worker_id, created_at, expires_at, accepted_at, revoked_at, workers(worker_name, status, contact_email)",
    )
    .eq("organisation_id", organisationId)
    .in("role", ["employee", "contractor"])
    .not("wallet_address", "is", null)
    .order("created_at", { ascending: false })
    .limit(1000);
  if (error) throw new Error("Could not load the invitations", { cause: error });
  const now = new Date();
  const latest = new Map(data.toReversed().map((row) => [row.worker_id, row.id]));
  return data.map((row) => ({
    id: row.id,
    renewable: row.workers?.status === "invited" && latest.get(row.worker_id) === row.id,
    wallet: row.wallet_address!,
    role: row.role,
    email: row.workers?.contact_email ?? null,
    name: row.workers?.worker_name ?? null,
    workerId: row.worker_id,
    createdAt: row.created_at,
    expiresAt: row.expires_at,
    state: row.accepted_at
      ? "accepted"
      : row.revoked_at
        ? "cancelled"
        : new Date(row.expires_at) <= now
          ? "expired"
          : "waiting",
  }));
}

/** What to call a member: their name, their wallet, or the email of an account older than wallets. */
export const memberName = ({ name, wallet, email }: Pick<Member, "name" | "wallet" | "email">) =>
  name || (wallet ? shortAddress(wallet) : (email ?? "Unnamed"));
