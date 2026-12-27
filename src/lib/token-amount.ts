import { formatUnits, parseUnits } from "viem";

/** ERC-7984 balances are euint64, so this is the largest amount a confidential token can hold. */
export const MAX_TOKEN_AMOUNT = 2n ** 64n - 1n;

/** Formats base units without going through `number`, which loses precision above 2^53. */
export function formatTokenAmount(amount: bigint, decimals: number): string {
  const [whole = "0", fraction = ""] = formatUnits(amount, decimals).split(".");
  return `${BigInt(whole).toLocaleString("en-US")}.${fraction.padEnd(2, "0")}`;
}

/** Parses what a person typed into base units. Returns null when it is not a payable amount. */
export function parseTokenAmount(input: string, decimals: number): bigint | null {
  // Commas only between thousands. "1,5" is one and a half to many people, and must not become 15.
  if (!/^(\d+|\d{1,3}(,\d{3})+)(\.\d+)?$/.test(input.trim())) return null;
  const value = input.trim().replaceAll(",", "");
  // parseUnits rounds extra digits; a payroll amount must be exact.
  if ((value.split(".")[1]?.length ?? 0) > decimals) return null;

  const amount = parseUnits(value, decimals);
  return amount > 0n && amount <= MAX_TOKEN_AMOUNT ? amount : null;
}
