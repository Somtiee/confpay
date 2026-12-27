import { expect, it } from "vitest";
import { contentSecurityPolicy } from "./content-security";

const parts = (settings: Partial<Parameters<typeof contentSecurityPolicy>[0]> = {}) =>
  new Map(
    contentSecurityPolicy({ walletConnect: false, development: false, ...settings })
      .split("; ")
      .map((directive) => {
        const [name, ...sources] = directive.split(" ");
        return [name!, sources];
      }),
  );

it("lets a page reach BNB testnet and what Zama needs, and nothing else outside", () => {
  expect(parts().get("connect-src")).toEqual([
    "'self'",
    "data:",
    "blob:",
    "https://bsc-testnet.bnbchain.org",
    "https://relayer.testnet.zama.org",
    "https://*.s3.eu-west-1.amazonaws.com",
    "https://ethereum-sepolia-rpc.publicnode.com",
  ]);
  expect(parts({ rpcUrl: "https://rpc.example/key" }).get("connect-src")).toContain(
    "https://rpc.example",
  );
});

it("refuses scripts from elsewhere, eval, plug-ins, frames and another base", () => {
  const policy = parts();
  expect(policy.get("script-src")).toEqual(["'self'", "'unsafe-inline'", "'wasm-unsafe-eval'"]);
  for (const name of ["object-src", "base-uri", "frame-ancestors", "frame-src"]) {
    expect(policy.get(name)).toEqual(["'none'"]);
  }
});

it("opens up to WalletConnect only when the site uses it", () => {
  expect(contentSecurityPolicy({ walletConnect: false, development: false })).not.toMatch(
    /walletconnect|reown/,
  );
  expect(parts({ walletConnect: true }).get("connect-src")).toContain("wss://*.walletconnect.org");
});
