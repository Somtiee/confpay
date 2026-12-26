import { type Address, encodeEventTopics, type Log, numberToHex } from "viem";
import { expect, it } from "vitest";
import { payrollToken } from "./network";
import { confidentialTokenAbi } from "./token-abi";
import { findTransfer } from "./transfer-receipt";

const from: Address = "0x4e4714E22a38C002e52Da85215Cb3512fc8E915f";
const to: Address = "0x55E8C6Be5731E430AB198BC76186fE5DE3D9E1C6";
const other: Address = "0xe00EafC1008eA03a1f6CE079E23E9cEE243616B3";
const amount = numberToHex(7n, { size: 32 });

const transfer = (sender: Address, recipient: Address, address: Address, logIndex = 3) =>
  ({
    address,
    logIndex,
    data: "0x",
    topics: encodeEventTopics({
      abi: confidentialTokenAbi,
      eventName: "ConfidentialTransfer",
      args: { from: sender, to: recipient, amount },
    }),
  }) as unknown as Log;

it("finds the payment among other people's", () => {
  const logs = [
    transfer(from, other, payrollToken.address, 1),
    transfer(from, to, payrollToken.address, 2),
  ];
  expect(findTransfer(logs, { from, to })).toEqual({ encryptedAmount: amount, logIndex: 2 });
});

it.each([
  ["another contract imitating the token", [transfer(from, to, other)]],
  ["the same payment the other way round", [transfer(to, from, payrollToken.address)]],
  ["a payment to someone else", [transfer(from, other, payrollToken.address)]],
  ["nothing", []],
])("is not taken in by %s", (_what, logs) => {
  expect(findTransfer(logs, { from, to })).toBeNull();
});
