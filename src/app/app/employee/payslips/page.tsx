import type { Metadata } from "next";
import { PageHeading } from "@/components/page-heading";
import { SamplePayslip } from "@/components/showcase/sample-payslip";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { employeeModules } from "@/config/modules";
import { requireWorkspace } from "@/server/auth/session";

const { payslips } = employeeModules;

export const metadata: Metadata = { title: payslips.label };

export default async function PayslipsPage() {
  await requireWorkspace("employee");
  return (
    <>
      <PageHeading title={payslips.label}>One for every time you are paid.</PageHeading>
      <Card>
        <EmptyState icon={payslips.icon} title="No payslips yet">
          <p>Your first one will be here after your first payment.</p>
        </EmptyState>
      </Card>
      <section className="mt-10">
        <h2 className="mb-4 text-heading">What a payslip will look like</h2>
        <SamplePayslip />
      </section>
    </>
  );
}
