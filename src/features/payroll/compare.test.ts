import { describe, expect, it } from "vitest";
import { compareCycles } from "./compare";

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
      { workerId: "raise", kind: "changed", percent: 4, unusual: false },
      { workerId: "double", kind: "changed", percent: 100, unusual: true },
      { workerId: "cut", kind: "changed", percent: -30, unusual: true },
      { workerId: "new", kind: "new" },
      { workerId: "gone", kind: "missing", previous: 80n },
    ]);
  });

  it("stays exact for amounts beyond what a number can hold", () => {
    const large = 9_007_199_254_740_993n;
    expect(compareCycles(new Map([["a", large]]), new Map([["a", large]]))).toEqual([]);
  });
});
