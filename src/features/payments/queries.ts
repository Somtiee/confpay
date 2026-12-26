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

/** Payments the organisation still has to deal with: waiting for approval, or for a signature. */
export async function getOpenPayments(organisationId: string) {
  const supabase = await requireSupabase();
  const requests = await supabase
    .from("payment_requests")
    .select("id, reference, payee_count, required_approvals, status, created_at")
    .eq("organisation_id", organisationId)
    .in("status", ["pending", "approved"])
    .gt("expires_at", new Date().toISOString())
    .order("created_at", { ascending: false })
    .limit(20);
  if (requests.error) throw new Error("Could not load the payments", { cause: requests.error });
  if (requests.data.length === 0) return [];

  const decisions = await supabase
    .from("payment_decisions")
    .select("request_id")
    .eq("approved", true)
    .in(
      "request_id",
      requests.data.map(({ id }) => id),
    );
  if (decisions.error) throw new Error("Could not load approvals", { cause: decisions.error });
  return requests.data.map((request) => ({
    id: request.id,
    reference: request.reference,
    payees: request.payee_count,
    given: decisions.data.filter(({ request_id }) => request_id === request.id).length,
    required: request.required_approvals,
    status: request.status,
    createdAt: request.created_at,
  }));
}
