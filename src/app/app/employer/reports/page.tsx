import type { Metadata } from "next";
import { PageHeading } from "@/components/page-heading";
import { PayrollActivityChart } from "@/components/product/payroll-activity-chart";
import { SampleFrame } from "@/components/product/sample-frame";
import { SAMPLE_TOKEN, samplePayrollHistory } from "@/components/showcase/sample-data";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { employerModules } from "@/config/modules";
import { requireWorkspace } from "@/server/auth/session";

const { reports } = employerModules;

export const metadata: Metadata = { title: reports.label };

export default async function ReportsPage() {
  await requireWorkspace("employer");
  return (
    <>
      <PageHeading title={reports.label}>What payroll costs over time.</PageHeading>
      <Card>
        <EmptyState icon={reports.icon} title="Nothing to report yet">
          <p>Reports are drawn from finished pay runs, and there are none.</p>
        </EmptyState>
      </Card>
      <section className="mt-10">
        <h2 className="mb-4 text-heading">What you will see here</h2>
        <SampleFrame
          title="Sample Studio, July to December"
          note="Invented figures"
          className="p-5 sm:p-7"
        >
          <PayrollActivityChart {...samplePayrollHistory} symbol={SAMPLE_TOKEN.symbol} />
        </SampleFrame>
      </section>
    </>
  );
}
