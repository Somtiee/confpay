import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";
import { expect, it } from "vitest";
import { walletMessage, type WalletOwner } from "./message";
import { verifyWalletProof } from "./verify";

const account = privateKeyToAccount(generatePrivateKey());
const me: WalletOwner = { kind: "person", id: "me" };

async function proof(owner = me, issuedAt = new Date().toISOString()) {
  const signature = await account.signMessage({ message: walletMessage(owner, issuedAt) });
  return { address: account.address, issuedAt, signature };
}

it("accepts the wallet's own recent signature", async () => {
  expect(await verifyWalletProof(me, await proof())).toBe(account.address);
});

it("rejects a signature made for someone else, or long ago, or by another wallet", async () => {
  expect(await verifyWalletProof(me, await proof({ kind: "person", id: "other" }))).toBeNull();
  expect(await verifyWalletProof(me, await proof({ kind: "organisation", id: "me" }))).toBeNull();
  const old = new Date(Date.now() - 11 * 60_000).toISOString();
  expect(await verifyWalletProof(me, await proof(me, old))).toBeNull();
  const other = privateKeyToAccount(generatePrivateKey()).address;
  expect(await verifyWalletProof(me, { ...(await proof()), address: other })).toBeNull();
});

it("rejects malformed input", async () => {
  const good = await proof();
  expect(await verifyWalletProof(me, { ...good, address: "0x1" })).toBeNull();
  expect(await verifyWalletProof(me, { ...good, signature: "nope" })).toBeNull();
  expect(await verifyWalletProof(me, { ...good, signature: "0x12" })).toBeNull();
  expect(await verifyWalletProof(me, { ...good, issuedAt: "yesterday" })).toBeNull();
});
