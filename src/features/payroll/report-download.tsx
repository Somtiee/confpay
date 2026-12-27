"use client";

import { Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import { downloadCsv } from "@/lib/csv";

export const ReportDownload = ({ rows }: { rows: string[][] }) => (
  <Button variant="outline" onClick={() => downloadCsv("confpay-payroll-report.csv", rows)}>
    <Download aria-hidden /> Download as CSV
  </Button>
);
