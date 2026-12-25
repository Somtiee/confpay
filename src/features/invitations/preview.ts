import "server-only";
import { z } from "zod";
import type { MemberRole } from "@/features/access/roles";
import { createSupabaseClient, requireSupabase } from "@/server/supabase/client";

export type InvitationPreview =
  | { status: "open"; organisationName: string; wallet: string; role: MemberRole }
  | { status: "expired" | "used" | "invalid" };

/** What an invitation link leads to. Holding the link is not enough to accept: the wallet is. */
export async function previewInvitation(id: string): Promise<InvitationPreview> {
  if (!z.uuid().safeParse(id).success) return { status: "invalid" };
  const supabase = await createSupabaseClient();
  if (!supabase) return { status: "invalid" };

  const { data, error } = await supabase.rpc("preview_invitation", { invitation_id: id });
  if (error) throw new Error("Could not load the invitation", { cause: error });
  const row = data[0];
  if (row?.organisation_name && row.wallet_address && row.role) {
    return {
      status: "open",
      organisationName: row.organisation_name,
      wallet: row.wallet_address,
      role: row.role,
    };
  }
  if (row?.problem === "invitation_expired") return { status: "expired" };
  if (row?.problem === "invitation_used") return { status: "used" };
  return { status: "invalid" };
}

/** Open invitations for the signed-in person's wallets. */
export async function getMyInvitations() {
  const { data, error } = await (await requireSupabase()).rpc("my_invitations");
  if (error) throw new Error("Could not load your invitations", { cause: error });
  return data.map(({ id, organisation_name, role }) => ({
    id,
    organisationName: organisation_name,
    role,
  }));
}
