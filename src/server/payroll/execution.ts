import "server-only";
import { payrollToken } from "@/blockchain/network";
import { totalOf } from "@/features/payroll/allocation";
import { type ActionResult, failed } from "@/lib/action-result";
import { describePayment, PAYMENT_REFUSALS } from "@/server/payments/request";
import { requireSupabase } from "@/server/supabase/client";
import type { PaymentRequestStatus, TransferStatus } from "@/server/supabase/database.types";
import { openRunAmounts } from "./amounts";

/*
 * The one door between payroll and payments. Payroll decides who gets what; the payment service in
 * src/server/payments encrypts nothing for it and signs nothing for it, but does everything from
 * approval to the checked transfer in the way it does for any payment.
 *
 * submitRun() turns a run into a batch: one payment request for everyone still to be paid.
 * getBatches() gives back everything there is to know about them, for whatever carries them out or
 * watches over them.
 */

const REFUSALS: Record<string, string> = {
  ...PAYMENT_REFUSALS,
  not_allowed: "Your role cannot send a pay run for approval.",
  run_changed: "Someone changed this run in the meantime. Reload the page and look again.",
  run_submitted: "This run has already been sent for approval.",
  run_moving: "A payment of this run is still on its way. Wait until it has settled.",
};

/**
 * Sends version `version` of a run for approval, and answers with its batch. The database checks
 * once more that these are exactly the people who are still to be paid, in the same step in which it
 * makes the request, so a run is never in two open batches.
 */
export async function submitRun(runId: string, version: number): Promise<ActionResult<string>> {
  const supabase = await requireSupabase();
  const [run, items, paid] = await Promise.all([
    supabase.from("payroll_runs").select("id, organisation_id").eq("id", runId).maybeSingle(),
    supabase
      .from("payroll_run_items")
      .select("id, worker_id, workers(user_id)")
      .eq("run_id", runId)
      .is("excluded_reason", null),
    supabase
      .from("payroll_batch_items")
      .select(
        "run_item_id, payroll_batches!inner(run_id), payment_items!inner(payment_transfers!inner(status, amount_checked_at))",
      )
      .eq("payroll_batches.run_id", runId)
      .eq("payment_items.payment_transfers.status", "confirmed")
      .not("payment_items.payment_transfers.amount_checked_at", "is", null),
  ]);
  const error = run.error ?? items.error ?? paid.error;
  if (error) throw new Error("Could not load the run", { cause: error });
  if (!run.data) return failed(REFUSALS.not_allowed!);

  const done = new Set(paid.data!.map(({ run_item_id }) => run_item_id));
  const unpaid = items.data!.filter(({ id }) => !done.has(id));
  const { amounts, unreadable } = await openRunAmounts(
    runId,
    new Map(unpaid.flatMap(({ id, worker_id }) => (worker_id ? [[id, worker_id]] : []))),
  );
  if (unreadable) {
    return failed(
      "The amounts of this run could not be opened. The site's encryption key may have changed.",
    );
  }
  const payees = unpaid.flatMap(({ id, workers }) => {
    const amount = amounts.get(id);
    return workers?.user_id && amount
      ? [{ item: id, userId: workers.user_id, amount: totalOf(amount) }]
      : [];
  });
  if (payees.length === 0 || payees.length !== unpaid.length) {
    return failed(REFUSALS.recipient_unverified!);
  }

  const described = await describePayment(run.data.organisation_id, payees);
  if (!described.ok) return described;
  const itemOf = new Map(payees.map(({ item, userId }) => [userId, item]));
  const { data: batch, error: refused } = await supabase.rpc("submit_payroll_run", {
    target_run: runId,
    seen_version: version,
    payment_hash: described.data.hash,
    payment_salt: described.data.salt,
    items: described.data.items.map(({ userId, address, amount }) => ({
      item: itemOf.get(userId)!,
      recipient: userId,
      address,
      amount: String(amount),
    })),
  });
  if (!refused) return { ok: true, data: batch };
  if (!REFUSALS[refused.message]) console.error("[payroll] submitting", { code: refused.code });
  return failed(REFUSALS[refused.message] ?? "We could not send this run on. Try again.");
}

export type Batch = {
  /** Names this execution. A run gets a new one only for people an earlier batch did not pay. */
  executionId: string;
  number: number;
  runId: string;
  organisationId: string;
  /** The payment request that carries it out. Approval, signature and transfers hang on this. */
  requestId: string;
  createdAt: string;
  asset: { symbol: string; address: string; decimals: number };
  /** The wallet it was approved for. It pays nothing if the organisation's treasury changes. */
  treasury: string;
  approval: { status: PaymentRequestStatus; given: number; required: number; expiresAt: string };
  authorisation: { address: string; at: string } | null;
  payees: {
    paymentItemId: string;
    runItemId: string;
    recipientId: string | null;
    address: string;
    amount: bigint;
    /** Every attempt, the last one first. A payee is paid when one is confirmed and checked. */
    transfers: { id: string; status: TransferStatus; hash: string | null; checked: boolean }[];
  }[];
};

/** The batches of a run, the newest first. Row level security keeps them to the employer side. */
export async function getBatches(runId: string): Promise<Batch[]> {
  const { data, error } = await (
    await requireSupabase()
  )
    .from("payroll_batches")
    .select(
      `id, run_id, number, request_id, created_at,
       payment_requests(organisation_id, treasury_address, status, required_approvals, expires_at,
         payment_decisions(approved), payment_authorisations(address, authorised_at)),
       payroll_batch_items(run_item_id, payment_items(id, recipient_id, recipient_address, amount,
         payment_transfers(id, status, tx_hash, amount_checked_at, started_at)))`,
    )
    .eq("run_id", runId)
    .order("number", { ascending: false });
  if (error) throw new Error("Could not load the batches", { cause: error });
  return data.map(({ payment_requests: request, ...row }) => ({
    executionId: row.id,
    number: row.number,
    runId: row.run_id,
    organisationId: request.organisation_id,
    requestId: row.request_id,
    createdAt: row.created_at,
    asset: {
      symbol: payrollToken.symbol,
      address: payrollToken.address,
      decimals: payrollToken.decimals,
    },
    treasury: request.treasury_address,
    approval: {
      status: request.status,
      given: request.payment_decisions.filter(({ approved }) => approved).length,
      required: request.required_approvals,
      expiresAt: request.expires_at,
    },
    authorisation: request.payment_authorisations
      ? {
          address: request.payment_authorisations.address,
          at: request.payment_authorisations.authorised_at,
        }
      : null,
    payees: row.payroll_batch_items.map(({ run_item_id, payment_items: item }) => ({
      paymentItemId: item.id,
      runItemId: run_item_id,
      recipientId: item.recipient_id,
      address: item.recipient_address,
      amount: BigInt(item.amount),
      transfers: item.payment_transfers
        .sort((a, b) => b.started_at.localeCompare(a.started_at))
        .map((transfer) => ({
          id: transfer.id,
          status: transfer.status,
          hash: transfer.tx_hash,
          checked: transfer.amount_checked_at !== null,
        })),
    })),
  }));
}
