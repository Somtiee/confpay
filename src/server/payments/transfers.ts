import "server-only";
import type { Address, Hex } from "viem";
import { isHash } from "viem";
import { clientEnv } from "@/env/client";
import { type ActionResult, done, failed } from "@/lib/action-result";
import { requireSession } from "@/server/auth/session";
import { supabaseAdmin } from "@/server/supabase/admin";
import { requireSupabase } from "@/server/supabase/client";
import type { TransferEnd, TransferFacts } from "@/server/supabase/database.types";
import { findRequest } from "./authorisation";
import { chainBefore, nothingWasSent, TreasuryBusyError } from "./chain-record";
import { tokenProblem } from "./readiness";
import {
  cameThroughLate,
  findLost,
  reconcile,
  RefusedError,
  settle,
  type Settlement,
} from "./reconcile";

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
const NOT_THIS = "That transaction is not this payment. Check the hash.";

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

  const database = supabaseAdmin();
  const earlier = await database.rpc("earlier_attempts", { target_item: item.id });
  if (earlier.error) return outcome(earlier.error) as { ok: false; message: string };
  try {
    const wrong = await tokenProblem();
    if (wrong) return failed(wrong);
    for (const attempt of earlier.data) {
      const late = await cameThroughLate(attempt, userId);
      if (late === "yes") {
        return failed("An earlier attempt went through after all, so nothing was sent this time.");
      }
      if (late === "unsure") {
        return failed(
          "We are still reading the blockchain to be sure that an earlier attempt did not go through. Try again in a moment.",
        );
      }
    }
  } catch (error) {
    if (error instanceof RefusedError) return failed(REFUSALS.transfer_exists!);
    return failed(UNREACHABLE);
  }

  const before = await chainBefore({ from, to }).catch((error: unknown) =>
    error instanceof TreasuryBusyError ? ("busy" as const) : null,
  );
  if (!before) return failed(UNREACHABLE);
  if (before === "busy") {
    return failed(
      "The treasury has another transaction on its way. Wait until it is recorded, or speed it up in your wallet.",
    );
  }
  const { data: id, error } = await database.rpc("start_transfer", {
    target_user: userId,
    target_item: item.id,
    sender_nonce: before.nonce,
    recipient_balance: before.recipientBalance,
    at_block: before.block,
    site: clientEnv.NEXT_PUBLIC_SITE_URL,
  });
  if (error) return outcome(error) as { ok: false; message: string };
  return { ok: true, data: { id, from, to, amount: String(item.amount) } };
}

/**
 * Read as the signed-in person, so only the employer side finds it. What they may change is decided
 * in the database again.
 */
async function findFacts(transferId: string): Promise<TransferFacts | null> {
  const { data } = await (
    await requireSupabase()
  )
    .from("payment_transfers")
    .select(
      "id, status, tx_hash, tx_nonce, started_at, treasury_nonce, recipient_balance, searched_block, ended_because, payment_items(recipient_address, payment_requests(treasury_address))",
    )
    .eq("id", transferId)
    .maybeSingle();
  if (!data) return null;
  const { payment_items: item, ...facts } = data;
  return {
    ...facts,
    payer: item.payment_requests.treasury_address,
    recipient: item.recipient_address,
  };
}

/** How far the browser got before the wallet answered. For people to read, and nothing else. */
export async function markTransfer(
  transferId: string,
  reached: "encrypting" | "signing",
): Promise<ActionResult> {
  const { userId } = await requireSession();
  const { error } = await supabaseAdmin().rpc("mark_transfer", {
    target_user: userId,
    target_transfer: transferId,
    reached,
  });
  return outcome(error);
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

/** How the browser saw it end. Without that, one could still be on its way to a node we do not see. */
export type Stopped = { because: Exclude<TransferEnd, "given_up">; problem?: string };

/**
 * Lets the payment be tried again, but only when the chain shows that nothing was sent. `stopped` is
 * what this browser saw. A person who says so later has to wait a little, and every block since is
 * read to be sure; if the payment is found there, it is recorded instead.
 */
export async function releaseTransfer(
  transferId: string,
  stopped: Stopped | null,
): Promise<ActionResult> {
  const { userId } = await requireSession();
  const facts = await findFacts(transferId);
  if (!facts) return failed(REFUSALS.not_allowed!);
  const { status, tx_hash, started_at } = facts;
  if (status !== "sending" && status !== "submitted") return failed(REFUSALS.transfer_settled!);

  const hadHash = tx_hash !== null;
  const age = Date.now() - new Date(started_at).getTime();
  const wait = stopped ? 0 : hadHash ? 10 : 2;
  if (age < wait * MINUTE) {
    return failed(`It may still be on its way. Try this ${wait} minutes after it was started.`);
  }
  try {
    if (!stopped) {
      if (hadHash) {
        const { state } = await reconcile(facts, userId);
        if (state === "replaced") return done;
        if (state !== "waiting") return failed("We found it on the blockchain. Reload the page.");
      } else {
        const { settlement, absent } = await findLost(facts, userId);
        if (settlement) {
          return failed("It was sent after all: we found it on the blockchain. Reload the page.");
        }
        if (absent) return await letGo(userId, facts.id, { because: "given_up" });
      }
    }
    const before = { nonce: facts.treasury_nonce, recipientBalance: facts.recipient_balance };
    const parties = { from: facts.payer as Address, to: facts.recipient as Address };
    if (!(await nothingWasSent(parties, before, hadHash))) {
      return failed(
        "A transaction may have left the treasury. Find it in your wallet's activity and enter its hash.",
      );
    }
  } catch (error) {
    return error instanceof RefusedError ? outcome(error) : failed(UNREACHABLE);
  }
  return letGo(userId, facts.id, stopped ?? { because: hadHash ? "replaced" : "given_up" });
}

async function letGo(
  userId: string,
  transferId: string,
  { because, problem }: { because: TransferEnd; problem?: string },
) {
  const { error } = await supabaseAdmin().rpc("release_transfer", {
    target_user: userId,
    target_transfer: transferId,
    because,
    ...(problem && { what_happened: problem }),
  });
  return outcome(error);
}

/**
 * Looks at the chain and writes down how a payment ended. Anyone who may see it can make the server
 * look: what counts is what is there. `hash` is for a transaction that someone found themselves, and
 * takes a person who may send.
 */
export async function settleTransfer(
  transferId: string,
  hash?: string,
): Promise<ActionResult<Settlement>> {
  const { userId } = await requireSession();
  const facts = await findFacts(transferId);
  if (!facts) return failed(REFUSALS.not_allowed!);
  if (facts.status === "confirmed" || facts.status === "short") {
    return { ok: true, data: { state: "confirmed" } };
  }
  if (facts.status === "failed") return { ok: true, data: { state: "reverted" } };
  if (hash !== undefined && !isHash(hash)) return failed("That is not a transaction hash.");
  if (hash === undefined && facts.status === "released") return failed(REFUSALS.transfer_settled!);
  try {
    const settlement = hash
      ? await settle(facts, hash as Hex, userId)
      : await reconcile(facts, null);
    return settlement.state === "something-else"
      ? failed(NOT_THIS)
      : { ok: true, data: settlement };
  } catch (error) {
    return error instanceof RefusedError
      ? (outcome(error) as { ok: false; message: string })
      : failed(UNREACHABLE);
  }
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
