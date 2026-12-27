import {
  type Address,
  encodeEventTopics,
  type Hex,
  numberToHex,
  TransactionNotFoundError,
  TransactionReceiptNotFoundError,
} from "viem";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { payrollToken } from "@/blockchain/network";
import { confidentialTokenAbi } from "@/blockchain/token-abi";
import {
  chainBefore,
  nothingWasSent,
  readPayment,
  searchBlocks,
  TreasuryBusyError,
} from "./chain-record";

const from: Address = "0x4e4714E22a38C002e52Da85215Cb3512fc8E915f";
const to: Address = "0x55E8C6Be5731E430AB198BC76186fE5DE3D9E1C6";
const other: Address = "0xe00EafC1008eA03a1f6CE079E23E9cEE243616B3";
const hash = `0x${"1".repeat(64)}` as Hex;
const amount = numberToHex(7n, { size: 32 });
const since = new Date("2026-12-26T12:00:00Z");
const minedAt = BigInt(since.getTime() / 1000 + 10);

const chain = vi.hoisted(() => ({
  id: 97,
  code: undefined as string | undefined,
  latest: 5,
  pending: 5,
  pointer: "0xa",
  receipt: null as object | null,
  final: 100n,
  head: 103n,
  time: 0n,
  input: "0x",
  known: true,
  readable: true,
  blocks: {} as Record<string, object[]>,
  receipts: {} as Record<string, object[]> | null,
  readBlocks: 0,
}));
vi.mock("@/server/chain", () => ({
  chainReader: {
    getChainId: async () => chain.id,
    getCode: async () => chain.code,
    getTransactionCount: async ({ blockTag }: { blockTag?: string }) =>
      blockTag === "pending" ? chain.pending : chain.latest,
    readContract: async ({ functionName }: { functionName: string }) =>
      functionName === "persistAllowed" ? chain.readable : chain.pointer,
    getTransactionReceipt: async () => {
      if (!chain.receipt) throw new TransactionReceiptNotFoundError({ hash: "0x1" });
      return chain.receipt;
    },
    getTransaction: async () => {
      if (!chain.known) throw new TransactionNotFoundError({ hash: "0x1" });
      return { from, to: payrollToken.address, input: chain.input, nonce: 5 };
    },
    getBlockNumber: async () => chain.head,
    getBlock: async ({ blockTag }: { blockTag?: string }) =>
      blockTag ? { number: chain.final } : { timestamp: chain.time },
  },
  bulkReader: {
    getBlock: async ({ blockNumber }: { blockNumber: bigint }) => {
      chain.readBlocks++;
      return { transactions: chain.blocks[String(blockNumber)] ?? [] };
    },
    request: async ({ method, params }: { method: string; params: [Hex] }) => {
      if (method !== "eth_getBlockReceipts") throw new Error("unexpected");
      return chain.receipts && (chain.receipts[Number(params[0])] ?? []);
    },
  },
}));

const receiptTo = (recipient: Address, more: object = {}) => ({
  status: "success",
  blockNumber: 90n,
  from,
  to: payrollToken.address,
  gasUsed: 560_000n,
  effectiveGasPrice: 100_000_000n,
  logs: [
    {
      address: payrollToken.address,
      logIndex: 4,
      data: "0x",
      topics: encodeEventTopics({
        abi: confidentialTokenAbi,
        eventName: "ConfidentialTransfer",
        args: { from, to: recipient, amount },
      }),
    },
  ],
  ...more,
});

beforeEach(() => {
  Object.assign(chain, {
    id: 97,
    code: undefined,
    latest: 5,
    pending: 5,
    pointer: "0xa",
    receipt: receiptTo(to),
    final: 100n,
    head: 103n,
    time: minedAt,
    input: "0x",
    known: true,
    readable: true,
    blocks: {},
    receipts: {},
    readBlocks: 0,
  });
});
const read = () => readPayment(hash, { from, to, since });

it("recognises the payment", async () => {
  expect(await read()).toMatchObject({
    found: "transfer",
    encryptedAmount: amount,
    logIndex: 4,
    blockNumber: 90n,
    cost: { sentBy: from, gasUsed: 560_000n, gasPrice: 100_000_000n },
  });
});

it("waits until the network can no longer drop it", async () => {
  Object.assign(chain, { final: 89n, head: 91n });
  const waiting = { found: "waiting", nonce: null };
  expect(await read()).toEqual({ ...waiting, seen: "mined", confirmations: 2 });
  chain.receipt = null;
  expect(await read()).toEqual({ ...waiting, seen: "pending", confirmations: 0, nonce: 5 });
  chain.known = false;
  expect(await read()).toEqual({ ...waiting, seen: "missing", confirmations: 0 });
});

it("does not accept a payment to someone else, or one from before", async () => {
  chain.receipt = receiptTo(other);
  expect(await read()).toEqual({ found: "something-else" });
  chain.receipt = receiptTo(to);
  chain.time = minedAt - 3_600n;
  expect(await read()).toEqual({ found: "something-else" });
});

it("counts a failed transaction only when it was this payment", async () => {
  chain.receipt = receiptTo(to, { status: "reverted", logs: [] });
  chain.input = `0x1234${to.slice(2).toLowerCase()}`;
  expect(await read()).toMatchObject({ found: "reverted", cost: { gasUsed: 560_000n } });
  chain.input = `0x1234${other.slice(2).toLowerCase()}`;
  expect(await read()).toEqual({ found: "something-else" });
});

it("does not call it a payment when the recipient cannot open the amount", async () => {
  chain.readable = false;
  await expect(read()).rejects.toThrow();
});

it("refuses to start on another network", async () => {
  expect(await chainBefore({ from, to })).toEqual({
    nonce: 5,
    recipientBalance: "0xa",
    block: 103,
  });
  chain.id = 56;
  await expect(chainBefore({ from, to })).rejects.toThrow();
});

it("refuses to start while the treasury has another transaction under way", async () => {
  chain.pending = 6;
  await expect(chainBefore({ from, to })).rejects.toThrow(TreasuryBusyError);
});

const before = { nonce: 5, recipientBalance: "0xa" };
const nothing = (hadHash = false) => nothingWasSent({ from, to }, before, hadHash);

it("is sure that nothing was sent when neither side has changed", async () => {
  expect(await nothing()).toBe(true);
  chain.pointer = "0xb"; // Someone else paid them. The treasury has sent nothing.
  expect(await nothing()).toBe(true);
});

it("is not sure once the treasury has sent something and the recipient's balance moved", async () => {
  Object.assign(chain, { latest: 6, pending: 6, pointer: "0xb" });
  expect(await nothing()).toBe(false);
});

it("never lets go while a transaction is pending", async () => {
  chain.pending = 6;
  expect(await nothing()).toBe(false);
});

it("lets go of a transaction that vanished only once another took its place", async () => {
  expect(await nothing(true)).toBe(false);
  Object.assign(chain, { latest: 6, pending: 6 });
  expect(await nothing(true)).toBe(true);
});

it("does not trust the transaction count of a smart account", async () => {
  Object.assign(chain, { code: "0xef0100", pointer: "0xb" });
  expect(await nothing()).toBe(false);
});

describe("reading blocks for a payment nobody could report", () => {
  const paying = (recipient: Address, more: object = {}) => ({
    hash,
    from,
    to: payrollToken.address,
    nonce: 5,
    input: `0x2fb74e62${recipient.slice(2).toLowerCase()}`,
    ...more,
  });

  it("tells it from everything else the treasury and others sent", async () => {
    chain.blocks = {
      91: [paying(to, { from: other, hash: "0xother" }), paying(other, { nonce: 4, hash: "0x4" })],
      95: [paying(to)],
      96: [paying(to, { to: other, nonce: 6, hash: "0x6" }), paying(to, { to: null, nonce: 7 })],
    };
    const { payments, others, complete, searchedTo } = await searchBlocks({ from, to }, 90);
    expect(payments).toEqual([{ hash, nonce: 5 }]);
    expect([...others.keys()]).toEqual([4, 6, 7]);
    // Up to the newest, but the last few can still change and are read again next time.
    expect({ complete, searchedTo }).toEqual({ complete: true, searchedTo: 100 });
    expect(chain.readBlocks).toBe(13);
  });

  it("does not read more in one go than it can, and says it is not done", async () => {
    Object.assign(chain, { head: 9_003n, final: 9_000n });
    const { complete, searchedTo } = await searchBlocks({ from, to }, 1_000);
    expect({ complete, searchedTo }).toEqual({ complete: false, searchedTo: 3_000 });
  });

  it("reads nothing twice when there is nothing new", async () => {
    Object.assign(chain, { head: 100n });
    const { complete, searchedTo } = await searchBlocks({ from, to }, 100);
    expect({ complete, searchedTo }).toEqual({ complete: true, searchedTo: 100 });
    expect(chain.readBlocks).toBe(0);
  });

  it("finds what a smart account paid by the token's own record, whoever handed it in", async () => {
    const paid = (recipient: Address, transactionHash: string, more: object = {}) =>
      receiptTo(recipient, { transactionHash, from: other, to: other, ...more });
    chain.receipts = {
      92: [paid(other, "0x2"), paid(to, "0x3", { logs: [] })],
      94: [paid(to, hash)],
    };
    const { payments, complete } = await searchBlocks({ from, to }, 90, { smart: true });
    expect(payments).toEqual([{ hash, nonce: null }]);
    expect(complete).toBe(true);
    chain.receipts = null;
    await expect(searchBlocks({ from, to }, 90, { smart: true })).rejects.toThrow("no receipts");
  });
});
