import { describe, expect, it } from "vitest";
import { compareCycles, type Payee, reviewDraft } from "./draft";

const payee = (id: string, changes: Partial<Payee> = {}): Payee => ({
  id,
  name: id,
  detail: "",
  kind: "employee",
  blocker: null,
  ...changes,
});

describe("reviewDraft", () => {
  it("adds up only the people in the run", () => {
    const review = reviewDraft(
      [payee("ada"), payee("ben"), payee("cy")],
      new Map([
        ["ada", "1,250.50"],
        ["cy", "0.000001"],
      ]),
      6,
    );
    expect(review.total).toBe(1_250_500_001n);
    expect(review.lines.map(({ payee: { id } }) => id)).toEqual(["ada", "cy"]);
    expect(review.ready).toBe(true);
  });

  it("stops a run with a missing wallet, a missing amount or one that cannot be paid", () => {
    const review = reviewDraft(
      [payee("ada", { blocker: "has not chosen a pay wallet" }), payee("ben"), payee("cy")],
      new Map([
        ["ada", "10"],
        ["ben", " "],
        ["cy", "-4"],
      ]),
      6,
    );
    expect(review.ready).toBe(false);
    expect(review.issues.map(({ message }) => message)).toEqual([
      "ada has not chosen a pay wallet.",
      "ben needs an amount.",
      "The amount for cy is not one that can be paid.",
    ]);
    expect(review.total).toBe(10_000_000n);
  });

  it("is not ready with nobody in it", () => {
    expect(reviewDraft([payee("ada")], new Map(), 6).ready).toBe(false);
  });
});

describe("compareCycles", () => {
  it("finds who is new, who is missing and whose pay moved a lot", () => {
    const current = new Map([
      ["same", 100n],
      ["raise", 104n],
      ["double", 200n],
      ["cut", 70n],
      ["new", 50n],
    ]);
    const previous = new Map([
      ["same", 100n],
      ["raise", 100n],
      ["double", 100n],
      ["cut", 100n],
      ["gone", 80n],
    ]);
    expect(compareCycles(current, previous)).toEqual([
      { payeeId: "raise", kind: "changed", percent: 4, unusual: false },
      { payeeId: "double", kind: "changed", percent: 100, unusual: true },
      { payeeId: "cut", kind: "changed", percent: -30, unusual: true },
      { payeeId: "new", kind: "new" },
      { payeeId: "gone", kind: "missing", previous: 80n },
    ]);
  });

  it("stays exact for amounts beyond what a number can hold", () => {
    const large = 9_007_199_254_740_993n;
    expect(compareCycles(new Map([["a", large]]), new Map([["a", large]]))).toEqual([]);
  });
});
