import { expect, test } from "vitest";
import { chain, payrollToken } from "./network";

test("is BNB Smart Chain testnet, and nothing else", () => {
  expect(chain.id).toBe(97);
  expect(chain.testnet).toBe(true);
  expect(payrollToken.chainId).toBe(97);
});

test("gives a wallet a server that office networks do not block", () => {
  for (const url of chain.rpcUrls.default.http) {
    expect(new URL(url).protocol).toBe("https:");
    expect(new URL(url).port).toBe("");
    expect(new URL(url).hostname).toMatch(/\.bnbchain\.org$/);
  }
});
