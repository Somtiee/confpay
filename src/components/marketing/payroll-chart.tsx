"use client";

import { BarChart } from "@/components/ui/bar-chart";
import { samplePayrollHistory } from "./sample-data";

export function PayrollChart({ sealed }: { sealed?: boolean }) {
  return (
    <BarChart
      title="Payroll cost, cUSDC"
      {...samplePayrollHistory}
      sealed={sealed}
      format={(value) => value.toLocaleString("en-US")}
      formatAxis={(value) => (value === 0 ? "0" : `${value / 1000}k`)}
    />
  );
}
