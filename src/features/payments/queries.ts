import "server-only";
import type { Route } from "next";
import { memberName } from "@/features/people/queries";
import { latestTransfer, type PaymentState, type TransferState } from "./progress";
import { requireSupabase } from "@/server/supabase/client";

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
    .select(
      "id, reference, payee_count, required_approvals, status, created_at, payroll_batches(run_id)",
    )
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
    /** Where to deal with it: a pay run is approved on its own page. */
    href: (request.payroll_batches
      ? `/app/employer/payroll/${request.payroll_batches.run_id}`
      : `/app/employer/payments/${request.id}`) as Route,
  }));
}

const PAYMENT_COLUMNS =
  "id, reference, status, payee_count, required_approvals, separate_approver, treasury_address, requested_by, created_at, expires_at, payroll_batches(run_id), payment_decisions(user_id, approved, decided_at), payment_items(id, recipient_id, recipient_address, amount, profiles(full_name, email), payment_transfers(id, status, tx_hash, encrypted_amount, block_number, started_by, started_at, confirmed_at, amount_checked_at))";

export type PaymentItem = {
  id: string;
  recipientId: string | null;
  name: string;
  address: string;
  /** What the payroll team recorded, in the token's smallest unit. */
  amount: bigint;
  /** The attempt that counts, or null when there is none yet. */
  transfer: TransferState | null;
};
export type Payment = PaymentState & {
  id: string;
  reference: string;
  treasury: string;
  requestedBy: string | null;
  createdAt: string;
  required: number;
  approvals: number;
  /** Whoever prepared it may not approve it, whatever the organisation's policy says. */
  separateApprover: boolean;
  /** The pay run it belongs to. */
  runId: string | null;
  decidedBy: string[];
  items: PaymentItem[];
};

async function loadPayments(
  organisationId: string,
  filter: { ids?: readonly string[]; limit: number },
) {
  const query = (await requireSupabase())
    .from("payment_requests")
    .select(PAYMENT_COLUMNS)
    .eq("organisation_id", organisationId)
    .order("created_at", { ascending: false })
    .limit(filter.limit);
  const { data, error } = await (filter.ids ? query.in("id", filter.ids) : query);
  if (error) throw new Error("Could not load the payments", { cause: error });
  return data
    .filter(({ payment_items }) => payment_items.length > 0)
    .map((row): Payment => ({
      id: row.id,
      reference: row.reference,
      status: row.status,
      expiresAt: row.expires_at,
      treasury: row.treasury_address,
      requestedBy: row.requested_by,
      createdAt: row.created_at,
      required: row.required_approvals,
      approvals: row.payment_decisions.filter(({ approved }) => approved).length,
      separateApprover: row.separate_approver,
      runId: row.payroll_batches?.run_id ?? null,
      decidedBy: row.payment_decisions.map(({ user_id }) => user_id),
      items: row.payment_items.map((item) => ({
        id: item.id,
        recipientId: item.recipient_id,
        name: memberName({
          name: item.profiles?.full_name ?? "",
          wallet: item.recipient_address,
          email: null,
        }),
        address: item.recipient_address,
        amount: BigInt(item.amount),
        transfer: latestTransfer(
          item.payment_transfers.map((transfer) => ({
            id: transfer.id,
            status: transfer.status,
            hash: transfer.tx_hash,
            encryptedAmount: transfer.encrypted_amount,
            blockNumber: transfer.block_number,
            startedAt: transfer.started_at,
            confirmedAt: transfer.confirmed_at,
            checked: transfer.amount_checked_at !== null,
          })),
        ),
      })),
    }));
}

/** The organisation's payments, newest first. Row level security keeps them to the employer side. */
export const getPayments = (organisationId: string, limit = 50) =>
  loadPayments(organisationId, { limit });

export async function getPayment(organisationId: string, id: string): Promise<Payment | null> {
  return (await loadPayments(organisationId, { ids: [id], limit: 1 }))[0] ?? null;
}

/** What one person has been paid or is waiting for, newest first. */
export async function getPaymentsTo(organisationId: string, userId: string, limit = 12) {
  const { data, error } = await (
    await requireSupabase()
  )
    .from("payment_items")
    .select("request_id, payment_requests!inner(organisation_id, created_at)")
    .eq("recipient_id", userId)
    .eq("payment_requests.organisation_id", organisationId)
    .limit(500);
  if (error) throw new Error("Could not load the payments", { cause: error });
  if (data.length === 0) return [];
  const payments = await loadPayments(organisationId, {
    ids: data
      .sort((a, b) => b.payment_requests.created_at.localeCompare(a.payment_requests.created_at))
      .slice(0, limit)
      .map(({ request_id }) => request_id),
    limit,
  });
  return payments.flatMap((payment) =>
    payment.items
      .filter(({ recipientId }) => recipientId === userId)
      .map((item) => ({ payment, item })),
  );
}

export type ReceivedPayment = {
  id: string;
  reference: string;
  confirmed: boolean;
  to: string;
  hash: string;
  encryptedAmount: string | null;
  blockNumber: number | null;
  at: string;
};

/** What the signed-in person has been paid here. The database has no way to tell them the amount. */
export async function getReceivedPayments(organisationId: string): Promise<ReceivedPayment[]> {
  const { data, error } = await (await requireSupabase()).rpc("my_payments", {});
  if (error) throw new Error("Could not load your payments", { cause: error });
  return data
    .filter((row) => row.organisation_id === organisationId)
    .map((row) => ({
      id: row.id,
      reference: row.reference,
      confirmed: row.status === "confirmed",
      to: row.recipient_address,
      hash: row.tx_hash,
      encryptedAmount: row.encrypted_amount,
      blockNumber: row.block_number,
      at: row.confirmed_at ?? row.started_at,
    }));
}
