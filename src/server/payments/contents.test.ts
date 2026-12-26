import { expect, it } from "vitest";
import { hashContents } from "./contents";

const treasury = "0x4e4714E22a38C002e52Da85215Cb3512fc8E915f";
const salt = `0x${"01".repeat(32)}`;
const ada = { address: "0x55E8C6Be5731E430AB198BC76186fE5DE3D9E1C6", amount: 250_750_000n };
const bo = { address: "0xe00EafC1008eA03a1f6CE079E23E9cEE243616B3", amount: 1n };
const hash = hashContents(treasury, [ada, bo], salt);

it("does not depend on order or on how an address is written", () => {
  expect(hashContents(treasury, [bo, ada], salt)).toBe(hash);
  expect(
    hashContents(
      treasury.toLowerCase(),
      [{ ...ada, address: ada.address.toLowerCase() }, bo],
      salt,
    ),
  ).toBe(hash);
});

it.each([
  ["an amount", treasury, [{ ...ada, amount: ada.amount + 1n }, bo], salt],
  ["a recipient", treasury, [{ ...ada, address: treasury }, bo], salt],
  [
    "who swaps amounts",
    treasury,
    [
      { ...ada, amount: 1n },
      { ...bo, amount: ada.amount },
    ],
    salt,
  ],
  ["the number of people", treasury, [ada], salt],
  ["the treasury", bo.address, [ada, bo], salt],
  ["the salt", treasury, [ada, bo], `0x${"02".repeat(32)}`],
])("changes with %s", (_what, from, items, withSalt) => {
  expect(hashContents(from, items, withSalt)).not.toBe(hash);
});
