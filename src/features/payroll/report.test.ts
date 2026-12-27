import { expect, it } from "vitest";
import type { PaidRun } from "./queries";
import { byDepartment, byMonth, forChart } from "./report";

const run = (payDate: string, employees: bigint, contractors: bigint, department: string | null) =>
  ({
    id: payDate,
    name: payDate,
    payDate,
    kind: "regular",
    employees,
    contractors,
    paid: 1,
    unpaid: 0,
    departments: new Map([[department, employees + contractors]]),
  }) satisfies PaidRun;

const runs = [
  run("2026-12-15", 5n, 1n, "Design"),
  run("2026-10-31", 3n, 0n, null),
  run("2026-12-31", 7n, 0n, "Design"),
];

it("adds runs up by month and shows a month in which nothing was paid", () => {
  expect(byMonth(runs)).toEqual([
    { month: "2026-10", label: "Oct 2026", employees: 3n, contractors: 0n },
    { month: "2026-11", label: "Nov 2026", employees: 0n, contractors: 0n },
    { month: "2026-12", label: "Dec 2026", employees: 12n, contractors: 1n },
  ]);
  expect(byMonth([])).toEqual([]);
});

it("puts the largest department first", () => {
  expect(byDepartment(runs)).toEqual([
    { name: "Design", amount: 13n },
    { name: null, amount: 3n },
  ]);
});

it("gives a chart whole tokens", () => {
  expect(forChart(byMonth([run("2026-12-15", 2_500_000n, 0n, null)]), 6).data).toEqual([
    { label: "Dec 2026", values: [2.5, 0] },
  ]);
});
