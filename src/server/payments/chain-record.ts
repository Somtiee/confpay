import "server-only";
import {
  type Address,
  type Hex,
  isAddressEqual,
  type Log,
  numberToHex,
  TransactionNotFoundError,
  TransactionReceiptNotFoundError,
} from "viem";
import { payrollToken, zamaChain } from "@/blockchain/network";
import { aclAbi, confidentialTokenAbi } from "@/blockchain/token-abi";
import { findTransfer } from "@/blockchain/transfer-receipt";
import { bulkReader, chainReader } from "@/server/chain";
import type { Seen } from "@/server/supabase/database.types";

/*
 * What the blockchain says about a payment. The browser reports hashes; nothing is believed until
 * the server has read it here. None of this can see an amount.
 */

export type Parties = { from: Address; to: Address };

/** The treasury already has a transaction under way, so the next one could not be told apart. */
export class TreasuryBusyError extends Error {}

/** How things stand before a wallet is asked to pay, to be able to tell later whether it did. */
export async function chainBefore({ from, to }: Parties) {
  const [chainId, nonce, withPending, recipientBalance, block] = await Promise.all([
    chainReader.getChainId(),
    chainReader.getTransactionCount({ address: from }),
    chainReader.getTransactionCount({ address: from, blockTag: "pending" }),
    balancePointer(to),
    chainReader.getBlockNumber(),
  ]);
  if (chainId !== payrollToken.chainId) throw new Error(`The RPC serves chain ${chainId}`);
  if (withPending > nonce) throw new TreasuryBusyError();
  return { nonce, recipientBalance, block: Number(block) };
}

/** Others can submit for a smart account, so its own count of transactions says nothing. */
export const isSmartAccount = async (address: Address) =>
  Boolean(await chainReader.getCode({ address }));

/** How many transactions an account has sent, with and without those not in a block yet. */
export async function transactionCounts(address: Address) {
  const [mined, withPending] = await Promise.all([
    chainReader.getTransactionCount({ address, blockTag: "latest" }),
    chainReader.getTransactionCount({ address, blockTag: "pending" }),
  ]);
  return { mined, withPending };
}

/**
 * Whether it is certain that nothing reached the recipient since, and that nothing still can. Every
 * transfer to someone replaces the pointer to their balance, and every transaction of the treasury
 * uses up a nonce. `hadHash` is for a transaction that was sent but never appeared: that is only
 * settled once another one has taken its place, as cancelling in a wallet does.
 */
export async function nothingWasSent(
  { from, to }: Parties,
  before: { nonce: number; recipientBalance: string },
  hadHash: boolean,
): Promise<boolean> {
  const [smart, { mined, withPending }, recipientBalance] = await Promise.all([
    isSmartAccount(from),
    transactionCounts(from),
    balancePointer(to),
  ]);
  if (withPending !== mined) return false;
  const untouched = recipientBalance === before.recipientBalance;
  if (smart) return untouched;
  return hadHash ? untouched && mined > before.nonce : untouched || mined === before.nonce;
}

export const balancePointer = (owner: Address) =>
  chainReader.readContract({
    address: payrollToken.address,
    abi: confidentialTokenAbi,
    functionName: "confidentialBalanceOf",
    args: [owner],
  });

/** What a transaction cost, and who paid for it. */
export type Cost = { sentBy: Address; gasUsed: bigint; gasPrice: bigint };

export type ChainRecord =
  /** Not in a block, or so recently that the network could still drop it. */
  | { found: "waiting"; seen: Seen; confirmations: number; nonce: number | null }
  | { found: "reverted"; cost: Cost }
  /** It exists, but it is not this payment. */
  | { found: "something-else" }
  | {
      found: "transfer";
      encryptedAmount: Hex;
      logIndex: number;
      blockNumber: bigint;
      confirmedAt: Date;
      cost: Cost;
    };

/** Clocks differ a little between us and the network. */
const CLOCK_SLACK_MS = 60_000;

/** Whether a transaction is a call to the token that names this recipient. */
const isOurs = (
  { from: sender, to: called, input }: { from: Address; to: Address | null; input: Hex },
  { from, to }: Parties,
) =>
  isAddressEqual(sender, from) &&
  called !== null &&
  isAddressEqual(called, payrollToken.address) &&
  input.toLowerCase().includes(to.slice(2).toLowerCase());

/** Reads one transaction and decides whether it is the payment that was started at `since`. */
export async function readPayment(
  hash: Hex,
  { from, to, since }: Parties & { since: Date },
): Promise<ChainRecord> {
  const receipt = await chainReader.getTransactionReceipt({ hash }).catch((error: unknown) => {
    if (error instanceof TransactionReceiptNotFoundError) return null;
    throw error;
  });
  if (!receipt) {
    const known = await chainReader.getTransaction({ hash }).catch((error: unknown) => {
      if (error instanceof TransactionNotFoundError) return null;
      throw error;
    });
    return {
      found: "waiting",
      seen: known ? "pending" : "missing",
      confirmations: 0,
      nonce: known?.nonce ?? null,
    };
  }

  const [block, final, head] = await Promise.all([
    chainReader.getBlock({ blockNumber: receipt.blockNumber }),
    chainReader.getBlock({ blockTag: "finalized" }),
    chainReader.getBlockNumber(),
  ]);
  if (receipt.blockNumber > final.number) {
    const confirmations = Math.max(1, Number(head - receipt.blockNumber) + 1);
    return { found: "waiting", seen: "mined", confirmations, nonce: null };
  }
  const confirmedAt = new Date(Number(block.timestamp) * 1000);
  if (confirmedAt.getTime() < since.getTime() - CLOCK_SLACK_MS) return { found: "something-else" };
  const cost: Cost = {
    sentBy: receipt.from,
    gasUsed: receipt.gasUsed,
    gasPrice: receipt.effectiveGasPrice,
  };

  if (receipt.status === "reverted") {
    const transaction = await chainReader.getTransaction({ hash });
    return isOurs(transaction, { from, to })
      ? { found: "reverted", cost }
      : { found: "something-else" };
  }

  const transfer = findTransfer(receipt.logs, { from, to });
  if (!transfer) return { found: "something-else" };
  // Paid also means they can open it. The token grants that in the same transaction.
  const readable = await chainReader.readContract({
    address: zamaChain.aclContractAddress,
    abi: aclAbi,
    functionName: "persistAllowed",
    args: [transfer.encryptedAmount, to],
  });
  if (!readable) throw new Error("The recipient was not given access to the amount");
  return { found: "transfer", ...transfer, blockNumber: receipt.blockNumber, confirmedAt, cost };
}

/** Blocks read at a time, and at most in one go: about a quarter of an hour of them. */
const STRIDE = 400;
const REACH = 2_000;
/** The same for when someone is waiting to pay: two and a half hours of blocks, in a few seconds. */
export const FAR = 20_000;

export type Search = {
  /** Transactions of the treasury that pay this recipient, the oldest first. A smart account's have
   * no nonce of its own. */
  payments: { hash: Hex; nonce: number | null }[];
  /** Its transactions that do something else, by nonce. */
  others: Map<number, Hex>;
  /** Everything up to here has been read, and can no longer change. */
  searchedTo: number;
  /** Whether it was read up to the newest block. */
  complete: boolean;
};

/** What one block holds of the treasury: what it paid this recipient, and what else it sent. */
type Found = { payments: Search["payments"]; others: [number, Hex][] };

async function sentIn(block: number, { from, to }: Parties): Promise<Found> {
  const { transactions } = await bulkReader.getBlock({
    blockNumber: BigInt(block),
    includeTransactions: true,
  });
  const found: Found = { payments: [], others: [] };
  for (const transaction of transactions) {
    const { hash, nonce } = transaction;
    if (isOurs(transaction, { from, to })) found.payments.push({ hash, nonce });
    else if (isAddressEqual(transaction.from, from)) found.others.push([nonce, hash]);
  }
  return found;
}

/** Anyone can hand in a smart account's transaction, so only the token's own record names it. */
async function paidIn(block: number, parties: Parties): Promise<Found> {
  const receipts = (await bulkReader.request({
    method: "eth_getBlockReceipts",
    params: [numberToHex(block)],
  } as never)) as { transactionHash: Hex; logs: Log[] }[] | null;
  // Taking a missing answer for an empty block could pay someone twice.
  if (!receipts) throw new Error("The RPC has no receipts of a block");
  return {
    payments: receipts
      .filter(({ logs }) => findTransfer(logs, parties))
      .map(({ transactionHash }) => ({ hash: transactionHash, nonce: null })),
    others: [],
  };
}

/**
 * Reads blocks one after another for what the treasury sent, for when nobody could report a hash.
 * The public RPC answers no questions about events, but it does hand out blocks and receipts.
 */
export async function searchBlocks(
  parties: Parties,
  afterBlock: number,
  { smart = false, reach = REACH } = {},
): Promise<Search> {
  const [{ number: final }, head] = await Promise.all([
    chainReader.getBlock({ blockTag: "finalized" }),
    chainReader.getBlockNumber(),
  ]);
  const last = Math.min(Number(head), afterBlock + reach);
  const look = smart ? paidIn : sentIn;
  const payments: Search["payments"] = [];
  const others: Search["others"] = new Map();
  for (let start = afterBlock + 1; start <= last; start += STRIDE) {
    const blocks = await Promise.all(
      Array.from({ length: Math.min(STRIDE, last - start + 1) }, (_, index) =>
        look(start + index, parties),
      ),
    );
    for (const found of blocks) {
      payments.push(...found.payments);
      for (const [nonce, hash] of found.others) others.set(nonce, hash);
    }
  }
  return {
    payments,
    others,
    searchedTo: Math.max(Math.min(last, Number(final)), afterBlock),
    complete: last === Number(head),
  };
}
