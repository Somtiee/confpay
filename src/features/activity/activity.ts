import "server-only";
import { type MemberRole, ROLE_DETAILS } from "@/features/access/roles";
import { shortAddress } from "@/lib/address";
import { requireSupabase } from "@/server/supabase/client";
import type { Database } from "@/server/supabase/database.types";

export type Entry = Database["public"]["Tables"]["audit_log"]["Row"];

export async function getActivity(
  organisationId: string,
  limit: number,
  /** Only what happened to one person. */
  subjectId?: string,
): Promise<Entry[]> {
  const query = (await requireSupabase())
    .from("audit_log")
    .select()
    .eq("organisation_id", organisationId)
    .order("id", { ascending: false })
    .limit(limit);
  const { data, error } = await (subjectId ? query.eq("subject_id", subjectId) : query);
  if (error) throw new Error("Could not load the activity", { cause: error });
  return data;
}

const roleName = (role: string | undefined) =>
  (role && ROLE_DETAILS[role as MemberRole]?.label.toLowerCase()) ?? "member";

/** One sentence per entry, without the date. */
export function describe({ action, actor_id, subject_id, details, ...entry }: Entry): string {
  // Entries from before wallets carry an email instead of a label.
  const actor = entry.actor_label ?? entry.actor_email ?? "Someone";
  const subject = entry.subject_label ?? entry.subject_email ?? "someone";
  const invited = details.wallet ? shortAddress(details.wallet) : details.email;
  switch (action) {
    case "role.granted":
      return `${subject} joined as ${roleName(details.to)}`;
    case "role.changed":
      return `${actor} changed ${subject} from ${roleName(details.from)} to ${roleName(details.to)}`;
    case "role.removed":
      return `${actor} removed ${subject}, who was ${roleName(details.from)}`;
    case "invitation.created":
      return `${actor} invited ${invited} as ${roleName(details.role)}`;
    case "invitation.accepted":
      return `${invited} accepted an invitation`;
    case "invitation.revoked":
      return `${actor} cancelled the invitation for ${invited}`;
    case "organisation_wallet.changed":
      return `${actor} ${details.from ? "changed" : "added"} the treasury wallet`;
    case "personal_wallet.changed":
      return `${actor_id === subject_id ? subject : actor} ${details.from ? "changed" : "chose"} where they are paid`;
    case "sign_in_wallet.added":
      return `${actor} added a wallet they sign in with`;
    case "sign_in_wallet.removed":
      return `${actor} removed a wallet they sign in with`;
    case "payment_policy.changed":
      return `${actor} set the approval policy to ${details.approvals} per payment, ${
        details.requester_approves === "true" ? "own payments included" : "never one's own"
      }`;
    case "payment_executor.granted":
      return `${actor} appointed ${subject} to authorise payments`;
    case "payment_executor.removed":
      return `${actor} stopped ${subject} authorising payments`;
    case "payment.requested":
      return `${actor} asked for approval of ${details.reference}`;
    case "payment.sent":
      return `${actor} sent ${details.reference} to ${subject}`;
    case "payment.confirmed":
      return `The network recorded ${details.reference} to ${subject}`;
    case "payment.short":
      return `${details.reference} to ${subject} moved another amount than was owed`;
    case "payment.failed":
      return `The network refused ${details.reference} to ${subject}`;
    case "payment.approved":
    case "payment.rejected":
    case "payment.cancelled":
    case "payment.authorised":
      return `${actor} ${action.slice("payment.".length)} ${details.reference}`;
    default:
      return action;
  }
}
