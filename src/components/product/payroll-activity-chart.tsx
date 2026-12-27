"use client";

import { BarChart } from "@/components/ui/bar-chart";

const axis = new Intl.NumberFormat("en-US", { notation: "compact" });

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
      format={(value) => value.toLocaleString("en-US", { maximumFractionDigits: 6 })}
      formatAxis={(value) => axis.format(value)}
    />
  );
}
