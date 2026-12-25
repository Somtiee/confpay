import "server-only";
import type { MemberRole } from "@/features/access/roles";
import { requireSupabase } from "@/server/supabase/client";

/** Whose wallets an owner may appoint. Mirrors set_payment_executor in the database. */
export const mayAuthorise = (role: MemberRole) =>
  role === "owner" || role === "admin" || role === "payroll_manager";

export async function getPaymentControls(organisationId: string) {
  const supabase = await requireSupabase();
  const [policy, executors] = await Promise.all([
    supabase.from("payment_policies").select().eq("organisation_id", organisationId).single(),
    supabase.from("payment_executors").select("user_id").eq("organisation_id", organisationId),
  ]);
  const error = policy.error ?? executors.error;
  if (error) throw new Error("Could not load the payment controls", { cause: error });
  return {
    policy: {
      approvals: String(policy.data!.required_approvals),
      requesterMayApprove: policy.data!.requester_may_approve ? "yes" : "no",
    },
    executors: new Set(executors.data!.map((row) => row.user_id)),
  } as const;
}
