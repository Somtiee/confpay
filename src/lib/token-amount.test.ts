import { describe, expect, it } from "vitest";
import { formatTokenAmount, MAX_TOKEN_AMOUNT, parseTokenAmount } from "./token-amount";

describe("formatTokenAmount", () => {
  it.each([
    [0n, "0.00"],
    [4_250_500_000n, "4,250.50"],
    [1n, "0.000001"],
    [MAX_TOKEN_AMOUNT, "18,446,744,073,709.551615"],
  ])("formats %s", (amount, expected) => {
    expect(formatTokenAmount(amount, 6)).toBe(expected);
  });
});

describe("parseTokenAmount", () => {
  it("parses typed amounts exactly", () => {
    expect(parseTokenAmount(" 4,250.5 ", 6)).toBe(4_250_500_000n);
    expect(parseTokenAmount("18446744073709.551615", 6)).toBe(MAX_TOKEN_AMOUNT);
  });

  it.each([
    "",
    "abc",
    "-5",
    "1e3",
    "0",
    "1.2345678",
    "18446744073709.551616",
    "1,5",
    "1.500,00",
    "1,50,000",
    ",500",
  ])("rejects %j", (input) => {
    expect(parseTokenAmount(input, 6)).toBeNull();
  });
});
