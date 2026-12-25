import "server-only";
import { type MemberRole, ROLE_DETAILS } from "@/features/access/roles";
import { requireSupabase } from "@/server/supabase/client";
import type { Database } from "@/server/supabase/database.types";

export type Entry = Database["public"]["Tables"]["audit_log"]["Row"];

export async function getActivity(organisationId: string, limit: number): Promise<Entry[]> {
  const { data, error } = await (
    await requireSupabase()
  )
    .from("audit_log")
    .select()
    .eq("organisation_id", organisationId)
    .order("id", { ascending: false })
    .limit(limit);
  if (error) throw new Error("Could not load the activity", { cause: error });
  return data;
}

const roleName = (role: string | undefined) =>
  (role && ROLE_DETAILS[role as MemberRole]?.label.toLowerCase()) ?? "member";

/** One sentence per entry, without the date. */
export function describe({ action, actor_id, subject_id, details, ...entry }: Entry): string {
  const actor = entry.actor_email ?? "Someone";
  const subject = entry.subject_email ?? "someone";
  switch (action) {
    case "role.granted":
      return `${subject} joined as ${roleName(details.to)}`;
    case "role.changed":
      return `${actor} changed ${subject} from ${roleName(details.from)} to ${roleName(details.to)}`;
    case "role.removed":
      return `${actor} removed ${subject}, who was ${roleName(details.from)}`;
    case "invitation.created":
      return `${actor} invited ${details.email} as ${roleName(details.role)}`;
    case "invitation.accepted":
      return `${details.email} accepted an invitation`;
    case "invitation.revoked":
      return `${actor} cancelled the invitation for ${details.email}`;
    case "organisation_wallet.changed":
      return `${actor} ${details.from ? "changed" : "added"} the payment wallet`;
    case "personal_wallet.changed":
      return `${actor_id === subject_id ? subject : actor} ${details.from ? "changed" : "added"} their wallet`;
    default:
      return action;
  }
}
