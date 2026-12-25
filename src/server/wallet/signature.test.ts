import {
  hashMessage,
  parseSignature,
  serializeCompactSignature,
  signatureToCompactSignature,
} from "viem";
import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";
import { afterEach, expect, it, vi } from "vitest";
import { signingWallet } from "./signature";

// Contract wallets are checked for real on a local chain, not here: see docs/AUTHENTICATION.md.
const wallet = privateKeyToAccount(generatePrivateKey());
const stranger = privateKeyToAccount(generatePrivateKey());
const message = "hello";
const hash = hashMessage(message);

/** What BNB testnet answers when asked whether a contract accepts the signature. */
function network(result: string | null) {
  const fetch = vi.fn(async (_url: unknown, init: { body: string }) => {
    if (result === null) throw new Error("offline");
    const { id, method } = JSON.parse(init.body);
    return Response.json({
      jsonrpc: "2.0",
      id,
      result: method === "eth_chainId" ? "0x61" : result,
    });
  });
  vi.stubGlobal("fetch", fetch);
  return fetch;
}
afterEach(() => vi.unstubAllGlobals());

it("recognises an ordinary wallet without the network", async () => {
  const fetch = network(null);
  const signature = await wallet.signMessage({ message });
  expect(await signingWallet(wallet.address, hash, signature)).toBe("externally_owned");
  const compact = serializeCompactSignature(signatureToCompactSignature(parseSignature(signature)));
  expect(await signingWallet(wallet.address, hash, compact)).toBe("externally_owned");
  expect(fetch).not.toHaveBeenCalled();
});

it("refuses a signature by someone else, or for something else", async () => {
  network("0x00");
  expect(
    await signingWallet(wallet.address, hash, await stranger.signMessage({ message })),
  ).toBeNull();
  expect(
    await signingWallet(wallet.address, hash, await wallet.signMessage({ message: "bye" })),
  ).toBeNull();
  expect(await signingWallet(wallet.address, hash, `0x${"0".repeat(130)}`)).toBeNull();
});

it("asks the network about anything else, and does not guess when it is unreachable", async () => {
  network("0x01");
  expect(await signingWallet(wallet.address, hash, "0x1234")).toBe("smart_contract");
  network(null);
  await expect(signingWallet(wallet.address, hash, "0x1234")).rejects.toThrow();
});
