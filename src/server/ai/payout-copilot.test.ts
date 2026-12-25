import { describe, expect, it } from "vitest";
import { payoutDraftSchema } from "./payout-copilot";

const line = {
  workerId: "0b8f7c52-3b0a-4c5e-9a57-0f4c2f6f8a11",
  amount: "2500000000",
  reason: "December invoice",
};
const accepts = (lines: unknown[]) => payoutDraftSchema.safeParse({ lines, questions: [] }).success;

describe("payout drafts from a model", () => {
  it("accepts a well-formed draft", () => {
    expect(accepts([line])).toBe(true);
  });

  it.each([
    ["a wallet address", [{ ...line, address: "0xbD875FBC6048461f703691793049Da082CeF9e78" }]],
    ["a fractional amount", [{ ...line, amount: "2500.50" }]],
    ["a negative amount", [{ ...line, amount: "-1" }]],
    ["the same worker twice", [line, line]],
    ["no lines", []],
  ])("rejects %s", (_name, lines) => {
    expect(accepts(lines)).toBe(false);
  });
});
