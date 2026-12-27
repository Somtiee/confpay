import { describe, expect, it, vi } from "vitest";

// The key is read when the module loads, so it has to be there before that.
vi.stubEnv("DATA_ENCRYPTION_KEY", "a test key that is long enough to be used");
const sealed = await import("./sealed");

describe("agreed pay", () => {
  it("opens for the same person and unit, and nobody else's record", () => {
    const text = sealed.sealPay("ada", "month", 5_000_000_000n);
    expect(sealed.openPay("ada", "month", text)).toBe(5_000_000_000n);
    expect(() => sealed.openPay("ben", "month", text)).toThrow();
    // A yearly figure cannot be passed off as a monthly one.
    expect(() => sealed.openPay("ada", "year", text)).toThrow();
  });

  it("gives nothing away: not the amount, not its size, not that two are alike", () => {
    const small = sealed.sealPay("ada", "month", 1n);
    const large = sealed.sealPay("ada", "month", 1_000_000_000_000_000n);
    expect(small).toHaveLength(large.length);
    expect(sealed.sealPay("ada", "month", 1n)).not.toBe(small);
    // The shape the database insists on.
    expect(small).toMatch(/^v1\.[A-Za-z0-9_-]{38,}$/);
  });
});

it("keeps the three parts of an allocation apart, and to one person", () => {
  const allocation = { base: 5_000_000n, bonus: 250_000n, adjustment: -1_000_000n };
  const text = sealed.sealAllocation("ada", allocation);
  expect(sealed.openAllocation("ada", text)).toEqual(allocation);
  expect(() => sealed.openAllocation("ben", text)).toThrow();
  expect(() => sealed.openPay("ada", "month", text)).toThrow();
  const nothing = sealed.sealAllocation("ada", { base: 1n, bonus: 0n, adjustment: 0n });
  expect(nothing).toHaveLength(text.length);
});

it("refuses a file that was changed or swapped", () => {
  const file = Buffer.from("%PDF-1.7 a contract");
  const data = sealed.sealBytes("document", "version-1", file);
  expect(data.includes("contract")).toBe(false);
  expect(sealed.openBytes("document", "version-1", data)).toEqual(file);
  expect(() => sealed.openBytes("document", "version-2", data)).toThrow();
  data[20]! ^= 1;
  expect(() => sealed.openBytes("document", "version-1", data)).toThrow();
});
