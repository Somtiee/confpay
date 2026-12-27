import { describe, expect, it } from "vitest";
import { cyclesPerYear, type Line, payPerCycle, readAllocation, reviewRun } from "./allocation";

const units = (whole: number) => BigInt(Math.round(whole * 100)) * 10_000n;
const line = (workerId: string, changes: Partial<Line> = {}): Line => ({
  workerId,
  name: workerId,
  detail: "",
  classification: "employee",
  payState: "ready",
  base: "100",
  bonus: "",
  adjustment: "",
  note: "",
  excluded: null,
  ...changes,
});
const review = (lines: Line[], options: Partial<Parameters<typeof reviewRun>[1]> = {}) =>
  reviewRun(lines, { decimals: 6, ...options });
const messages = (lines: Line[], options?: Partial<Parameters<typeof reviewRun>[1]>) =>
  review(lines, options).issues.map(({ level, name, message }) => `${level}: ${name} ${message}`);

describe("readAllocation", () => {
  const read = (changes: Partial<Line>) => readAllocation(line("a", changes), 6);

  it("adds regular pay, a bonus and what is taken off", () => {
    const result = read({ base: "1,000", bonus: "250.50", adjustment: "-100", note: "Year end" });
    expect(result).toEqual({
      ok: true,
      allocation: { base: units(1000), bonus: units(250.5), adjustment: -units(100) },
    });
  });

  it("takes the minus sign that spreadsheets and phones write", () => {
    expect(read({ adjustment: "−40", note: "Loan" })).toMatchObject({
      allocation: { adjustment: -units(40) },
    });
  });

  it.each([
    [{ base: "" }, "needs an amount"],
    [{ base: "ten" }, "has an amount that cannot be paid"],
    [{ base: "-5" }, "has an amount that cannot be paid"],
    [{ base: "1.0000001" }, "has an amount that cannot be paid"],
    [{ base: "0" }, "would be paid nothing"],
    [{ adjustment: "-100", note: "Loan" }, "would be paid nothing"],
    [{ bonus: "10" }, "has a bonus without a reason"],
    [{ adjustment: "10" }, "has an adjustment without a reason"],
    [{ base: "2000000000" }, "has more than one payment can hold"],
  ])("refuses %o", (changes, problem) => {
    expect(read(changes)).toEqual({ ok: false, problem });
  });
});

describe("reviewRun", () => {
  it("counts who can be paid, and blocks while anyone cannot", () => {
    const result = review([
      line("Ada"),
      line("Ben", { payState: "no_wallet" }),
      line("Cy", { base: "" }),
      line("Di", { excluded: "On leave" }),
    ]);
    expect(result).toMatchObject({
      included: 3,
      valid: 1,
      withoutWallet: 1,
      ready: false,
      total: units(200),
    });
    expect(result.issues.map(({ name }) => name)).toEqual(["Ben", "Cy"]);
  });

  it("wants a reason for leaving someone out", () => {
    expect(messages([line("Ada"), line("Ben", { excluded: " " })])).toEqual([
      "blocker: Ben is left out without a reason",
    ]);
  });

  it("is not ready with nobody in it", () => {
    expect(review([]).ready).toBe(false);
    expect(review([line("Ada", { excluded: "On leave" })]).ready).toBe(false);
  });

  it("asks someone to look at unusual changes, without standing in the way", () => {
    const lines = [line("Ada", { base: "200" }), line("Ben", { base: "105" }), line("New")];
    const options = {
      previous: new Map([
        ["Ada", units(100)],
        ["Ben", units(100)],
        ["Gone", units(100)],
      ]),
      names: new Map([["Gone", "Gone"]]),
      flags: new Map([["Ben", ["pay_changed", "paid_twice"] as const]]),
    };
    expect(messages(lines, options)).toEqual([
      "warning: Ben has had a change of agreed pay since this amount was set",
      "warning: Ben is in another run like this one, within three days of it",
      "warning: Ada gets 100% more than last time",
      "warning: Gone was paid last time and is not in this run",
    ]);
    expect(review(lines, options).ready).toBe(true);
  });

  it("does not ask about someone who was left out on purpose", () => {
    const previous = new Map([
      ["Ada", units(100)],
      ["Ben", units(100)],
    ]);
    expect(messages([line("Ada"), line("Ben", { excluded: "On leave" })], { previous })).toEqual(
      [],
    );
  });
});

describe("payPerCycle", () => {
  const rule = (frequency: string, every = 10, everyUnit: "day" | "month" = "day") =>
    cyclesPerYear({ frequency, every, everyUnit });

  it("divides a yearly or monthly amount over the cycles of a year", () => {
    const month = { amount: units(3000), unit: "month" };
    expect(payPerCycle(month, rule("monthly"), 6)).toBe(units(3000));
    expect(payPerCycle(month, rule("twice_monthly"), 6)).toBe(units(1500));
    expect(payPerCycle(month, rule("fortnightly"), 6)).toBe(units(1384.62));
    expect(payPerCycle(month, rule("weekly"), 6)).toBe(units(692.31));
    expect(payPerCycle(month, rule("custom", 3, "month"), 6)).toBe(units(9000));
    expect(payPerCycle({ amount: units(36500), unit: "year" }, rule("custom", 10), 6)).toBe(
      units(1000),
    );
  });

  it("takes an amount for each run as it is, and does not guess hours", () => {
    expect(payPerCycle({ amount: 123n, unit: "run" }, rule("weekly"), 6)).toBe(123n);
    expect(payPerCycle({ amount: units(20), unit: "hour" }, rule("weekly"), 6)).toBeNull();
  });
});
