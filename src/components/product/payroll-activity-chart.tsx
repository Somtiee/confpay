"use client";

import { BarChart } from "@/components/ui/bar-chart";

/** Payroll cost by month, employees and contractors stacked. `sealed` is how outsiders see it. */
export function PayrollActivityChart({
  series,
  data,
  symbol,
  sealed,
}: {
  series: readonly string[];
  data: readonly { label: string; values: readonly number[] }[];
  symbol: string;
  sealed?: boolean;
}) {
  return (
    <BarChart
      title={`Payroll cost, ${symbol}`}
      series={series}
      data={data}
      sealed={sealed}
      format={(value) => value.toLocaleString("en-US")}
      formatAxis={(value) => (value === 0 ? "0" : `${value / 1000}k`)}
    />
  );
}
