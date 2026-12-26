import "server-only";
import { type Address, type Hex, isAddressEqual, TransactionReceiptNotFoundError } from "viem";
import { payrollToken, zamaChain } from "@/blockchain/network";
import { aclAbi, confidentialTokenAbi } from "@/blockchain/token-abi";
import { findTransfer } from "@/blockchain/transfer-receipt";
import { chainReader } from "@/server/chain";

/*
 * What the blockchain says about a payment. The browser reports hashes; nothing is believed until
 * the server has read it here. None of this can see an amount.
 */

type Parties = { from: Address; to: Address };

/** How things stand before a wallet is asked to pay, to be able to tell later whether it did. */
export async function chainBefore({ from, to }: Parties) {
  const [chainId, nonce, recipientBalance] = await Promise.all([
    chainReader.getChainId(),
    chainReader.getTransactionCount({ address: from }),
    balancePointer(to),
  ]);
  if (chainId !== payrollToken.chainId) throw new Error(`The RPC serves chain ${chainId}`);
  return { nonce, recipientBalance };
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
  const [code, mined, withPending, recipientBalance] = await Promise.all([
    chainReader.getCode({ address: from }),
    chainReader.getTransactionCount({ address: from, blockTag: "latest" }),
    chainReader.getTransactionCount({ address: from, blockTag: "pending" }),
    balancePointer(to),
  ]);
  if (withPending !== mined) return false;
  const untouched = recipientBalance === before.recipientBalance;
  // Others can submit for a smart account, so its own count of transactions says nothing.
  if (code) return untouched;
  return hadHash ? untouched && mined > before.nonce : untouched || mined === before.nonce;
}

const balancePointer = (owner: Address) =>
  chainReader.readContract({
    address: payrollToken.address,
    abi: confidentialTokenAbi,
    functionName: "confidentialBalanceOf",
    args: [owner],
  });

export type ChainRecord =
  /** Not mined, or mined so recently that the network could still drop it. */
  | { found: "waiting" }
  | { found: "reverted" }
  /** It exists, but it is not this payment. */
  | { found: "something-else" }
  | {
      found: "transfer";
      encryptedAmount: Hex;
      logIndex: number;
      blockNumber: bigint;
      confirmedAt: Date;
    };

/** Clocks differ a little between us and the network. */
const CLOCK_SLACK_MS = 60_000;

/** Reads one transaction and decides whether it is the payment that was started at `since`. */
export async function readPayment(
  hash: Hex,
  { from, to, since }: Parties & { since: Date },
): Promise<ChainRecord> {
  const receipt = await chainReader.getTransactionReceipt({ hash }).catch((error: unknown) => {
    if (error instanceof TransactionReceiptNotFoundError) return null;
    throw error;
  });
  if (!receipt) return { found: "waiting" };

  const [block, final] = await Promise.all([
    chainReader.getBlock({ blockNumber: receipt.blockNumber }),
    chainReader.getBlock({ blockTag: "finalized" }),
  ]);
  if (receipt.blockNumber > final.number) return { found: "waiting" };
  const confirmedAt = new Date(Number(block.timestamp) * 1000);
  if (confirmedAt.getTime() < since.getTime() - CLOCK_SLACK_MS) return { found: "something-else" };

  if (receipt.status === "reverted") {
    const { input } = await chainReader.getTransaction({ hash });
    const ours =
      isAddressEqual(receipt.from, from) &&
      receipt.to !== null &&
      isAddressEqual(receipt.to, payrollToken.address) &&
      input.toLowerCase().includes(to.slice(2).toLowerCase());
    return { found: ours ? "reverted" : "something-else" };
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
  return { found: "transfer", ...transfer, blockNumber: receipt.blockNumber, confirmedAt };
}
