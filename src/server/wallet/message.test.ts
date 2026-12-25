import { expect, it } from "vitest";
import { buildMessage, type Challenge, messageProblem } from "./message";

const site = { origin: "https://confpay.example", chainId: 97 };
const issuedAt = new Date("2026-12-25T10:00:00Z");
const challenge: Challenge = {
  nonce: "a".repeat(48),
  purpose: "sign_in",
  address: "0x52908400098527886E0F7030069857D2E4169EE7",
  subjectId: null,
  issuedAt,
  expiresAt: new Date("2026-12-25T10:05:00Z"),
};
const during = new Date("2026-12-25T10:01:00Z");
const problem = (message: string, now = during) => messageProblem(message, challenge, site, now);

it("names the site, the wallet, the network and what signing does", () => {
  const message = buildMessage(challenge, site);
  expect(message).toMatch(/^confpay\.example wants you to sign in with your Ethereum account:/);
  expect(message).toContain(challenge.address);
  expect(message).toContain("moves no funds");
  expect(message).toContain("Chain ID: 97");
  expect(message).toContain("Expiration Time: 2026-12-25T10:05:00.000Z");
  expect(problem(message)).toBeNull();
});

it.each([
  ["domain", buildMessage(challenge, { ...site, origin: "https://confpay.example.evil.io" })],
  [
    "uri",
    buildMessage(challenge, site).replace(
      "URI: https://confpay.example",
      "URI: https://evil.example",
    ),
  ],
  ["chain", buildMessage(challenge, { ...site, chainId: 56 })],
  ["nonce", buildMessage({ ...challenge, nonce: "b".repeat(48) }, site)],
  [
    "address",
    buildMessage({ ...challenge, address: "0x8617E340B3D01FA5F11F306F4090FD50E238070D" }, site),
  ],
  // A signature for one purpose, or for another organisation, is worthless for the next.
  ["altered", buildMessage({ ...challenge, purpose: "treasury" }, site)],
  ["altered", buildMessage({ ...challenge, subjectId: crypto.randomUUID() }, site)],
  ["altered", buildMessage({ ...challenge, expiresAt: new Date("2030-01-01") }, site)],
  ["malformed", "Sign in to CONFPAY"],
])("refuses a message with the wrong %s", (expected, message) => {
  expect(problem(message)).toBe(expected);
});

it("refuses an expired message", () => {
  const message = buildMessage(challenge, site);
  expect(problem(message, new Date("2026-12-25T10:05:00Z"))).toBe("expired");
});
