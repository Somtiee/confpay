import type { Metadata } from "next";
import { PageHeading } from "@/components/page-heading";
import { SampleReceipt } from "@/components/showcase/sample-payslip";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { employeeModules } from "@/config/modules";
import { requireWorkspace } from "@/server/auth/session";

const { receipts } = employeeModules;

export const metadata: Metadata = { title: receipts.label };

export default async function ReceiptsPage() {
  await requireWorkspace("employee");
  return (
    <>
      <PageHeading title={receipts.label}>
        Proof that a payment reached you, with or without the amount.
      </PageHeading>
      <Card>
        <EmptyState icon={receipts.icon} title="No receipts yet">
          <p>Each payment will leave one, with a link to its transaction.</p>
        </EmptyState>
      </Card>
      <section className="mt-10">
        <h2 className="mb-4 text-heading">What a receipt will look like</h2>
        <SampleReceipt />
      </section>
    </>
  );
}
