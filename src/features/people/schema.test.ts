import { zeroAddress } from "viem";
import { expect, it } from "vitest";
import { invitationSchema } from "./schema";

const accepts = (wallet: string) =>
  invitationSchema.safeParse({ wallet, role: "employee", email: "" }).success;

it("takes a wallet address, with or without its checksum", () => {
  expect(accepts(" 0x52908400098527886E0F7030069857D2E4169EE7 ")).toBe(true);
  expect(accepts("0x52908400098527886e0f7030069857d2e4169ee7")).toBe(true);
});

it.each([
  "",
  "someone@example.com",
  "0x1234",
  // One letter in the wrong case: a checksum that does not add up.
  "0x5aAeb6053F3E94C9b9A09f33669435E7Ef1BeAeD".replace("5aA", "5AA"),
  zeroAddress,
])("refuses %j", (wallet) => {
  expect(accepts(wallet)).toBe(false);
});
