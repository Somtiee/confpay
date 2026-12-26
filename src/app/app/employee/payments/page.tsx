import type { Metadata } from "next";
import { PageHeading } from "@/components/page-heading";
import { SampleFrame } from "@/components/product/sample-frame";
import { PortalScene } from "@/components/showcase/scenes";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { employeeModules } from "@/config/modules";
import { requireWorkspace } from "@/server/auth/session";

const { payments } = employeeModules;

export const metadata: Metadata = { title: payments.label };

export default async function EmployeePaymentsPage() {
  const { membership } = await requireWorkspace("employee");
  return (
    <>
      <PageHeading title={payments.label}>Everything you have been paid.</PageHeading>
      <Card>
        <EmptyState icon={payments.icon} title="No payments yet">
          <p>
            {membership.organisationName} has not paid you through CONFPAY. Sending payments is
            still being built.
          </p>
        </EmptyState>
      </Card>
      <section className="mt-10">
        <h2 className="mb-4 text-heading">What it will feel like</h2>
        <SampleFrame title="Someone else's portal" note="An example, not your pay">
          <PortalScene />
        </SampleFrame>
      </section>
    </>
  );
}
