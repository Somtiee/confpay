import "server-only";
import type { Address, Hex } from "viem";
import { isHash } from "viem";
import { type ActionResult, done, failed } from "@/lib/action-result";
import { requireSession } from "@/server/auth/session";
import { supabaseAdmin } from "@/server/supabase/admin";
import { requireSupabase } from "@/server/supabase/client";
import { findRequest } from "./authorisation";
import { chainBefore, nothingWasSent, readPayment } from "./chain-record";

/*
 * Sending an authorised payment, seen from the server. The treasury's own wallet signs and sends;
 * the server decides whether it may start, writes down what happens and checks it on chain. It
 * holds no key and cannot pay anyone.
 *
 * For each person: startTransfer, then recordTransfer as soon as the wallet gives a hash, then
 * settleTransfer until it is no longer "waiting", then checkTransfer once the payer has decrypted
 * what moved. releaseTransfer undoes a start that sent nothing.
 */

const REFUSALS: Record<string, string> = {
  run_on_hold: "The pay run this belongs to is on hold or cancelled.",
  run_left_out: "They have been left out of the pay run this belongs to.",
  not_allowed: "Your wallet has not been appointed to send payments.",
  payment_not_authorised: "This payment has not been authorised.",
  payment_not_approved: "This payment no longer has the approvals it needs. Prepare it again.",
  payment_expired: "This payment has expired. Prepare it again.",
  treasury_changed: "The treasury wallet has changed since this was approved. Prepare it again.",
  recipient_changed: "They have changed the wallet they are paid to. Prepare the payment again.",
  transfer_exists: "This payment is already being sent, or has been. Reload the page to see it.",
  transfer_settled: "This payment has moved on. Reload the page to see where it is.",
  transaction_used: "That transaction already belongs to another payment.",
};
const UNREACHABLE = "We could not reach BNB testnet. Nothing has changed. Try again in a moment.";

function outcome(error: { code?: string; message: string } | null): ActionResult {
  if (!error) return done;
  if (!REFUSALS[error.message]) console.error("[payments] transfer", { code: error.code });
  return failed(REFUSALS[error.message] ?? "That did not work. Try again in a moment.");
}

export type StartedTransfer = { id: string; from: Address; to: Address; amount: string };

/** Claims one person's payment for this browser, and says exactly what to send. */
export async function startTransfer(itemId: string): Promise<ActionResult<StartedTransfer>> {
  const { userId } = await requireSession();
  const { data: item } = await (
    await requireSupabase()
  )
    .from("payment_items")
    .select("id, request_id, recipient_address, amount, payment_requests(treasury_address)")
    .eq("id", itemId)
    .maybeSingle();
  // Also refuses when the stored list is no longer the one that was signed for.
  if (!item || !(await findRequest(item.request_id))) return failed(REFUSALS.not_allowed!);
  const from = item.payment_requests.treasury_address as Address;
  const to = item.recipient_address as Address;

  const before = await chainBefore({ from, to }).catch(() => null);
  if (!before) return failed(UNREACHABLE);
  const { data: id, error } = await supabaseAdmin().rpc("start_transfer", {
    target_user: userId,
    target_item: item.id,
    sender_nonce: before.nonce,
    recipient_balance: before.recipientBalance,
  });
  if (error) return outcome(error) as { ok: false; message: string };
  return { ok: true, data: { id, from, to, amount: String(item.amount) } };
}

/** Read as the signed-in person. What they may change is decided in the database again. */
async function findTransferRow(transferId: string) {
  const { data } = await (
    await requireSupabase()
  )
    .from("payment_transfers")
    .select(
      "id, status, tx_hash, started_at, treasury_nonce, recipient_balance, payment_items(recipient_address, payment_requests(treasury_address))",
    )
    .eq("id", transferId)
    .maybeSingle();
  if (!data) return null;
  const { recipient_address, payment_requests } = data.payment_items;
  return {
    ...data,
    parties: {
      from: payment_requests.treasury_address as Address,
      to: recipient_address as Address,
    },
  };
}

export async function recordTransfer(transferId: string, hash: string): Promise<ActionResult> {
  const { userId } = await requireSession();
  if (!isHash(hash)) return failed("That is not a transaction hash.");
  const { error } = await supabaseAdmin().rpc("record_transfer", {
    target_user: userId,
    target_transfer: transferId,
    transaction_hash: hash,
  });
  return outcome(error);
}

const MINUTE = 60_000;

/**
 * Lets the payment be tried again, but only when the chain shows that nothing was sent. `stopped`
 * means this browser saw it end without a transfer: declined, or cancelled in the wallet. Without
 * that, one could still be on its way to a node we do not see, so some time has to pass first.
 */
export async function releaseTransfer(transferId: string, stopped: boolean): Promise<ActionResult> {
  const { userId } = await requireSession();
  const transfer = await findTransferRow(transferId);
  if (!transfer) return failed(REFUSALS.not_allowed!);
  const { status, tx_hash, started_at } = transfer;
  if (status !== "sending" && status !== "submitted") return failed(REFUSALS.transfer_settled!);

  const hadHash = tx_hash !== null;
  const age = Date.now() - new Date(started_at).getTime();
  const wait = stopped ? 0 : hadHash ? 10 : 2;
  if (age < wait * MINUTE) {
    return failed(`It may still be on its way. Try this ${wait} minutes after it was started.`);
  }
  try {
    const before = {
      nonce: transfer.treasury_nonce,
      recipientBalance: transfer.recipient_balance,
    };
    if (!(await nothingWasSent(transfer.parties, before, hadHash))) {
      return failed(
        "A transaction may have left the treasury. Find it in your wallet's activity and enter its hash.",
      );
    }
  } catch {
    return failed(UNREACHABLE);
  }
  const { error } = await supabaseAdmin().rpc("release_transfer", {
    target_user: userId,
    target_transfer: transfer.id,
  });
  return outcome(error);
}

export type Settlement = "waiting" | "confirmed" | "reverted";

/**
 * Looks the transaction up on chain and writes down how it ended. `hash` is for when the wallet
 * replaced the transaction, or when the browser closed before it could report one.
 */
export async function settleTransfer(
  transferId: string,
  hash?: string,
): Promise<ActionResult<Settlement>> {
  const { userId } = await requireSession();
  const transfer = await findTransferRow(transferId);
  if (!transfer) return failed(REFUSALS.not_allowed!);
  if (transfer.status === "confirmed") return { ok: true, data: "confirmed" };
  if (transfer.status === "failed") return { ok: true, data: "reverted" };
  if (hash !== undefined && !isHash(hash)) return failed("That is not a transaction hash.");
  const transaction = (hash ?? transfer.tx_hash) as Hex | null;
  if (!transaction) return failed("There is no transaction to look for yet.");

  const record = await readPayment(transaction, {
    ...transfer.parties,
    since: new Date(transfer.started_at),
  }).catch(() => null);
  if (!record) return failed(UNREACHABLE);
  if (record.found === "waiting") return { ok: true, data: "waiting" };
  if (record.found === "something-else") {
    return failed("That transaction is not this payment. Check the hash.");
  }
  const { error } = await supabaseAdmin().rpc("settle_transfer", {
    target_user: userId,
    target_transfer: transfer.id,
    transaction_hash: transaction,
    ...(record.found === "transfer" && {
      proof: {
        encrypted_amount: record.encryptedAmount,
        log_index: record.logIndex,
        block_number: Number(record.blockNumber),
        confirmed_at: record.confirmedAt.toISOString(),
      },
    }),
  });
  if (error) return outcome(error) as { ok: false; message: string };
  return { ok: true, data: record.found === "transfer" ? "confirmed" : "reverted" };
}

/** The payer's own finding after decrypting. Only whether it matched is sent, never the amount. */
export async function checkTransfer(transferId: string, inFull: boolean): Promise<ActionResult> {
  const { userId } = await requireSession();
  const { error } = await supabaseAdmin().rpc("check_transfer", {
    target_user: userId,
    target_transfer: transferId,
    in_full: inFull,
  });
  return outcome(error);
}
