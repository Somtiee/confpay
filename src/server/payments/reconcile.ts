import "server-only";
import type { Address, Hex } from "viem";
import { supabaseAdmin } from "@/server/supabase/admin";
import type { Seen, TransferFacts } from "@/server/supabase/database.types";
import {
  balancePointer,
  FAR,
  isSmartAccount,
  type Parties,
  readPayment,
  type Search,
  searchBlocks,
  transactionCounts,
} from "./chain-record";

/*
 * Finding out what became of an attempt, from the chain alone. Three things ask for it: the browser
 * that sent it, anyone on the employer side who has it open, and the database once a minute, through
 * /api/payments/reconcile. It cannot pay, and it never calls anything paid: only the payer's wallet
 * can open the amount.
 */

export type Settlement =
  | { state: "confirmed" | "reverted" }
  /** Another transaction took its place, so it can never arrive. */
  | { state: "replaced" }
  /** Not settled yet, and what was last seen of it. */
  | { state: "waiting"; seen: Seen | null; confirmations: number }
  | { state: "something-else" };

export class RefusedError extends Error {}

const partiesOf = ({ payer, recipient }: TransferFacts): Parties => ({
  from: payer as Address,
  to: recipient as Address,
});

/** Reads one transaction and writes down how it ended. Null `actor`: nobody asked, or nobody who signs. */
export async function settle(
  facts: TransferFacts,
  hash: Hex,
  actor: string | null,
): Promise<Settlement> {
  const record = await readPayment(hash, {
    ...partiesOf(facts),
    since: new Date(facts.started_at),
  });
  const database = supabaseAdmin();
  if (record.found === "something-else") return { state: "something-else" };
  if (record.found === "waiting") {
    const { seen, confirmations, nonce } = record;
    await database.rpc("note_look", {
      target_transfer: facts.id,
      seen,
      blocks: confirmations,
      ...(nonce !== null && { nonce }),
    });
    return { state: "waiting", seen, confirmations };
  }
  const { sentBy, gasUsed, gasPrice } = record.cost;
  const { error } = await database.rpc("settle_transfer", {
    target_user: actor,
    target_transfer: facts.id,
    transaction_hash: hash,
    ...(record.found === "transfer" && {
      proof: {
        encrypted_amount: record.encryptedAmount,
        log_index: record.logIndex,
        block_number: Number(record.blockNumber),
        confirmed_at: record.confirmedAt.toISOString(),
      },
    }),
    cost: { sent_by: sentBy, gas_used: Number(gasUsed), gas_price: Number(gasPrice) },
  });
  if (error) throw new RefusedError(error.message);
  return { state: record.found === "transfer" ? "confirmed" : "reverted" };
}

/** Takes the first of these transactions that is not another payment's own. */
async function claimFirst(
  facts: TransferFacts,
  payments: Search["payments"],
  actor: string | null,
) {
  for (const { hash } of payments) {
    const { error } = await supabaseAdmin().rpc("record_transfer", {
      target_user: actor,
      target_transfer: facts.id,
      transaction_hash: hash,
      seen_in_block: true,
    });
    if (!error) return settle(facts, hash, actor);
    if (error.message !== "transaction_used") throw new RefusedError(error.message);
  }
  return null;
}

const noteSearch = async (facts: TransferFacts, { searchedTo }: Search) => {
  await supabaseAdmin().rpc("note_look", { target_transfer: facts.id, searched: searchedTo });
};

export type LostSearch = {
  settlement: Settlement | null;
  /** Every block since it started has been read, and this payment is in none of them. */
  absent: boolean;
};

/** Looks for a payment nobody could report, in every block since it was started. */
export async function findLost(
  facts: TransferFacts,
  actor: string | null,
  reach?: number,
): Promise<LostSearch> {
  const parties = partiesOf(facts);
  // From before blocks were written down.
  if (facts.searched_block === null) {
    await supabaseAdmin().rpc("note_look", { target_transfer: facts.id });
    return { settlement: null, absent: false };
  }
  const [smart, { mined, withPending }] = await Promise.all([
    isSmartAccount(parties.from),
    transactionCounts(parties.from),
  ]);
  // Nothing at all has left the treasury. Blocks need no reading for that, unless others can send
  // for it.
  if (!smart && withPending === facts.treasury_nonce) {
    await supabaseAdmin().rpc("note_look", { target_transfer: facts.id });
    return { settlement: null, absent: true };
  }
  const search = await searchBlocks(parties, facts.searched_block, {
    smart,
    ...(reach && { reach }),
  });
  const settlement = await claimFirst(facts, search.payments, actor);
  if (settlement) return { settlement, absent: false };
  await noteSearch(facts, search);
  return { settlement: null, absent: search.complete && withPending === mined };
}

/** Whether a transaction that vanished has lost its place to another one, or came back as one. */
async function findReplacement(facts: TransferFacts, actor: string | null) {
  const { tx_nonce: nonce, searched_block: searched } = facts;
  const parties = partiesOf(facts);
  // Its own nonce has to be known, from when the network still had it. A guess could free a payment
  // that is only slow.
  if (nonce === null || searched === null || (await isSmartAccount(parties.from))) return null;
  if ((await transactionCounts(parties.from)).mined <= nonce) return null;
  const search = await searchBlocks(parties, searched);
  const settlement = await claimFirst(
    facts,
    search.payments.filter(({ hash }) => hash !== facts.tx_hash),
    actor,
  );
  if (settlement) return settlement;
  // Taken by something else, or by a payment that belongs to someone else's record.
  const taken = search.others.has(nonce) || search.payments.some((at) => at.nonce === nonce);
  if (!taken) {
    await noteSearch(facts, search);
    return null;
  }
  const { error } = await supabaseAdmin().rpc("release_transfer", {
    target_user: null,
    target_transfer: facts.id,
    because: "replaced",
  });
  if (error) throw new RefusedError(error.message);
  return { state: "replaced" } as const;
}

/** Looks at one attempt, whatever is known about it. */
export async function reconcile(
  facts: TransferFacts,
  actor: string | null = null,
): Promise<Settlement> {
  if (!facts.tx_hash) {
    const { settlement } = await findLost(facts, actor);
    return settlement ?? { state: "waiting", seen: null, confirmations: 0 };
  }
  const settlement = await settle(facts, facts.tx_hash as Hex, actor);
  if (settlement.state === "waiting" && settlement.seen === "missing" && facts.status !== "extra") {
    return (await findReplacement(facts, actor)) ?? settlement;
  }
  return settlement;
}

/**
 * Whether an attempt that was given up earlier may have gone through after all: its request could
 * have been left open in the wallet and confirmed later. Asked before the wallet is asked again.
 */
export async function cameThroughLate(
  facts: TransferFacts,
  actor: string,
): Promise<"no" | "yes" | "unsure"> {
  const pointer = await balancePointer(facts.recipient as Address);
  // Nobody has paid them anything since.
  if (pointer === facts.recipient_balance) return "no";
  const { settlement, absent } = await findLost(facts, actor, FAR);
  return settlement ? "yes" : absent ? "no" : "unsure";
}

/** What the database gave this ticket for. Null when it did not. */
export async function reconcileDue(ticket: string): Promise<number | null> {
  const { data, error } = await supabaseAdmin().rpc("claim_reconciliation", {
    given_ticket: ticket,
    how_many: 12,
  });
  if (error) {
    if (error.message === "ticket_refused") return null;
    throw new Error("Could not ask what is due", { cause: error });
  }
  // One at a time: the public RPC is shared, and each may read many blocks.
  for (const facts of data) {
    await reconcile(facts).catch((problem: unknown) => {
      // It is looked at again in a minute.
      console.warn("[payments] could not look", {
        id: facts.id,
        reason: problem instanceof RefusedError ? problem.message : "chain",
      });
    });
  }
  return data.length;
}
