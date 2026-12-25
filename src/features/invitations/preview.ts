import "server-only";
import { createSupabaseClient } from "@/server/supabase/client";
import type { MemberRole } from "@/features/access/roles";

export type InvitationPreview =
  | { status: "open"; organisationName: string; email: string; role: MemberRole }
  | { status: "expired" | "used" | "invalid" };

export const TOKEN = /^[0-9a-f]{64}$/;

/** What an invitation link leads to, for whoever holds the link. */
export async function previewInvitation(token: string): Promise<InvitationPreview> {
  if (!TOKEN.test(token)) return { status: "invalid" };
  const supabase = await createSupabaseClient();
  if (!supabase) return { status: "invalid" };

  const { data, error } = await supabase.rpc("preview_invitation", { invitation_token: token });
  if (error) throw new Error("Could not load the invitation", { cause: error });
  const row = data[0];
  if (row?.organisation_name && row.email && row.role) {
    return {
      status: "open",
      organisationName: row.organisation_name,
      email: row.email,
      role: row.role,
    };
  }
  if (row?.problem === "invitation_expired") return { status: "expired" };
  if (row?.problem === "invitation_used") return { status: "used" };
  return { status: "invalid" };
}
