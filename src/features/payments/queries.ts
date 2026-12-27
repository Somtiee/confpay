import "server-only";
import type { Route } from "next";
import { cache } from "react";
import { memberName } from "@/features/people/queries";
import type { Attempt } from "./execution-state";
import { latestTransfer, type PaymentState, type TransferState } from "./progress";
import type { RunKind } from "@/features/payroll/runs";
import { type Page, readPage } from "@/lib/pages";
import { requireSupabase } from "@/server/supabase/client";
import type { ReceivedState } from "@/server/supabase/database.types";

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
export const getPayments = (organisationId: string, limit: number) =>
  loadPayments(organisationId, { limit });

/**
 * One page of everyone the organisation has prepared a payment for, newest first. Counted in
 * people: a pay run is one payment to many.
 */
export async function getPaymentPage(
  organisationId: string,
  {
    page,
    size,
    recipientId,
  }: { page: number; size: number; /** One person's only. */ recipientId?: string },
): Promise<Page<{ payment: Payment; item: PaymentItem }>> {
  const supabase = await requireSupabase();
  const found = await readPage(
    page,
    size,
    (from, to) => {
      const query = supabase
        .from("payment_items")
        .select("id, request_id, payment_requests!inner(created_at)", { count: "exact" })
        .eq("payment_requests.organisation_id", organisationId);
      return (recipientId ? query.eq("recipient_id", recipientId) : query)
        .order("payment_requests(created_at)", { ascending: false })
        .order("request_id")
        .order("id")
        .range(from, to);
    },
    "Could not load the payments",
  );
  const ids = [...new Set(found.rows.map(({ request_id }) => request_id))];
  const payments = ids.length > 0 ? await loadPayments(organisationId, { ids, limit: size }) : [];
  return {
    ...found,
    rows: found.rows.flatMap(({ id, request_id }) => {
      const payment = payments.find((one) => one.id === request_id);
      const item = payment?.items.find((one) => one.id === id);
      return payment && item ? [{ payment, item }] : [];
    }),
  };
}

export async function getPayment(organisationId: string, id: string): Promise<Payment | null> {
  return (await loadPayments(organisationId, { ids: [id], limit: 1 }))[0] ?? null;
}

const ATTEMPT_COLUMNS =
  "id, item_id, number, status, step, tx_hash, started_at, submitted_at, confirmed_at, amount_checked_at, ended_at, ended_because, problem, sent_by, gas_used, gas_price, last_seen, confirmations, looked_at, payment_items!inner(request_id), profiles(full_name), payment_transfer_events(id, kind, tx_hash, reason, created_at, actor_id, profiles(full_name))";

/** PostgREST's and Postgres' codes for a table, a relationship or a column that is not there. */
const NOT_THERE = new Set(["PGRST200", "PGRST204", "PGRST205", "42703", "42P01"]);

export type Execution = {
  /** Every attempt at every payment, by payment item, oldest first. */
  attempts: Record<string, Attempt[]>;
  /** When the database last had the blockchain read by itself, and got an answer. */
  lookedAt: string | null;
};

/**
 * How payments were carried out, in detail. Null while the database lacks
 * 20270102000000_payment_execution.sql, without which nothing can be sent.
 */
export async function getExecution(requestIds: readonly string[]): Promise<Execution | null> {
  const supabase = await requireSupabase();
  const [transfers, reconciler] = await Promise.all([
    supabase
      .from("payment_transfers")
      .select(ATTEMPT_COLUMNS)
      .in("payment_items.request_id", requestIds)
      .order("number")
      .limit(1000),
    supabase.rpc("reconciler_state", {}),
  ]);
  if (transfers.error) {
    if (NOT_THERE.has(transfers.error.code)) return null;
    throw new Error("Could not load the attempts", { cause: transfers.error });
  }
  const attempts: Execution["attempts"] = {};
  for (const row of transfers.data) {
    (attempts[row.item_id] ??= []).push({
      id: row.id,
      number: row.number,
      status: row.status,
      step: row.step,
      hash: row.tx_hash,
      startedAt: row.started_at,
      startedBy: row.profiles?.full_name || null,
      submittedAt: row.submitted_at,
      confirmedAt: row.confirmed_at,
      checkedAt: row.amount_checked_at,
      endedAt: row.ended_at,
      because: row.ended_because,
      problem: row.problem,
      sentBy: row.sent_by,
      fee:
        row.gas_used !== null && row.gas_price !== null
          ? BigInt(row.gas_used) * BigInt(row.gas_price)
          : null,
      lastSeen: row.last_seen,
      confirmations: row.confirmations,
      lookedAt: row.looked_at,
      events: row.payment_transfer_events
        .map((event) => ({
          id: event.id,
          kind: event.kind,
          at: event.created_at,
          actor: event.actor_id && (event.profiles?.full_name || "someone on your team"),
          hash: event.tx_hash,
          reason: event.reason,
        }))
        .sort((a, b) => a.id - b.id),
    });
  }
  return { attempts, lookedAt: reconciler.data?.[0]?.answered_at ?? null };
}

export type ReceivedPayment = {
  id: string;
  organisationId: string;
  reference: string;
  state: ReceivedState;
  /** The kind of pay run it was part of, or "single" for a payment outside payroll. */
  kind: RunKind | "single";
  payDate: string | null;
  to: string;
  hash: string;
  encryptedAmount: string | null;
  blockNumber: number | null;
  at: string;
  sentAt: string;
  confirmedAt: string | null;
  payslipId: string | null;
};

/**
 * What the signed-in person has been paid, by every employer, newest first. Amounts are not in it:
 * they are opened with a wallet, or asked for one at a time from the payroll record.
 */
export const getAllReceivedPayments = cache(async (): Promise<ReceivedPayment[]> => {
  const { data, error } = await (await requireSupabase()).rpc("my_payments", {});
  if (error) throw new Error("Could not load your payments", { cause: error });
  return data.map((row) => ({
    id: row.id,
    organisationId: row.organisation_id,
    reference: row.reference,
    state: row.state,
    kind: row.kind,
    payDate: row.pay_date,
    to: row.recipient_address,
    hash: row.tx_hash,
    encryptedAmount: row.encrypted_amount,
    blockNumber: row.block_number,
    at: row.confirmed_at ?? row.started_at,
    sentAt: row.started_at,
    confirmedAt: row.confirmed_at,
    payslipId: row.payslip_id,
  }));
});

/** The same, from one employer. */
export const getReceivedPayments = async (organisationId: string) =>
  (await getAllReceivedPayments()).filter((payment) => payment.organisationId === organisationId);

/** The wallet that paid someone. Public, as it stands on the transaction. */
export async function getPaymentSender(paymentId: string): Promise<string | null> {
  const { data, error } = await (
    await requireSupabase()
  ).rpc("my_payment_sender", { target_transfer: paymentId });
  if (error) throw new Error("Could not load the sender", { cause: error });
  return data;
}
