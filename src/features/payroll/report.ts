import type { PaidRun } from "./queries";

/* What was paid, added up. Everything here comes from payments the treasury has checked. */

const monthName = new Intl.DateTimeFormat("en-GB", {
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});

type Month = { month: string; label: string; employees: bigint; contractors: bigint };

/** By the month of the pay date, oldest first. A month without runs between two others is empty. */
export function byMonth(runs: readonly PaidRun[]): Month[] {
  const months = new Map<string, Month>();
  const add = (month: string) => {
    const known = months.get(month);
    if (known) return known;
    const made = {
      month,
      label: monthName.format(new Date(`${month}-01T00:00:00Z`)),
      employees: 0n,
      contractors: 0n,
    };
    months.set(month, made);
    return made;
  };
  const sorted = [...runs].sort((a, b) => a.payDate.localeCompare(b.payDate));
  const first = sorted[0]?.payDate.slice(0, 7);
  const last = sorted.at(-1)?.payDate.slice(0, 7);
  if (!first || !last) return [];
  for (let month = first; month <= last; month = after(month)) add(month);
  for (const { payDate, employees, contractors } of runs) {
    const month = add(payDate.slice(0, 7));
    month.employees += employees;
    month.contractors += contractors;
  }
  return [...months.values()];
}
function after(month: string) {
  const [year = 0, index = 0] = month.split("-").map(Number);
  return new Date(Date.UTC(year, index, 1)).toISOString().slice(0, 7);
}

/** By department, the largest first. */
export function byDepartment(runs: readonly PaidRun[]) {
  const totals = new Map<string | null, bigint>();
  for (const { departments } of runs) {
    for (const [name, amount] of departments) totals.set(name, (totals.get(name) ?? 0n) + amount);
  }
  return [...totals]
    .map(([name, amount]) => ({ name, amount }))
    .sort((a, b) => (a.amount < b.amount ? 1 : a.amount > b.amount ? -1 : 0));
}

/** For a chart, which draws lengths: close enough to look at, never used to pay. */
export const forChart = (months: readonly Month[], decimals: number) => ({
  series: ["Employees", "Contractors"],
  data: months.map(({ label, employees, contractors }) => ({
    label,
    values: [Number(employees) / 10 ** decimals, Number(contractors) / 10 ** decimals],
  })),
});
