import {
  type Address,
  encodeEventTopics,
  type Hex,
  numberToHex,
  TransactionReceiptNotFoundError,
} from "viem";
import { beforeEach, expect, it, vi } from "vitest";
import { payrollToken } from "@/blockchain/network";
import { confidentialTokenAbi } from "@/blockchain/token-abi";
import { chainBefore, nothingWasSent, readPayment } from "./chain-record";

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
  time: 0n,
  input: "0x",
  readable: true,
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
    getTransaction: async () => ({ input: chain.input }),
    getBlock: async ({ blockTag }: { blockTag?: string }) =>
      blockTag ? { number: chain.final } : { timestamp: chain.time },
  },
}));

const receiptTo = (recipient: Address, more: object = {}) => ({
  status: "success",
  blockNumber: 90n,
  from,
  to: payrollToken.address,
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
    time: minedAt,
    input: "0x",
    readable: true,
  });
});
const read = () => readPayment(hash, { from, to, since });

it("recognises the payment", async () => {
  expect(await read()).toMatchObject({
    found: "transfer",
    encryptedAmount: amount,
    logIndex: 4,
    blockNumber: 90n,
  });
});

it("waits until the network can no longer drop it", async () => {
  chain.final = 89n;
  expect(await read()).toEqual({ found: "waiting" });
  chain.receipt = null;
  expect(await read()).toEqual({ found: "waiting" });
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
  expect(await read()).toEqual({ found: "reverted" });
  chain.input = `0x1234${other.slice(2).toLowerCase()}`;
  expect(await read()).toEqual({ found: "something-else" });
});

it("does not call it a payment when the recipient cannot open the amount", async () => {
  chain.readable = false;
  await expect(read()).rejects.toThrow();
});

it("refuses to start on another network", async () => {
  expect(await chainBefore({ from, to })).toEqual({ nonce: 5, recipientBalance: "0xa" });
  chain.id = 56;
  await expect(chainBefore({ from, to })).rejects.toThrow();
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
