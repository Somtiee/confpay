import type { Metadata } from "next";
import { ConfidentialProvider } from "@/blockchain/providers";
import { PageHeading } from "@/components/page-heading";
import { SampleReceipt } from "@/components/showcase/sample-payslip";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { PaymentsNav } from "@/components/workspace/employee-sections";
import { employeeModules } from "@/config/modules";
import { getReceivedPayments } from "@/features/payments/queries";
import { isRecorded } from "@/features/payments/received";
import { Receipts } from "@/features/payments/received-payments";
import { requireWorkspace } from "@/server/auth/session";

const { receipts } = employeeModules;

export const metadata: Metadata = { title: receipts.label };

export default async function ReceiptsPage() {
  const { membership } = await requireWorkspace("employee");
  const recorded = (await getReceivedPayments(membership.organisationId)).filter(isRecorded);
  return (
    <>
      <PageHeading title={receipts.label}>
        Proof that a payment reached you, with or without the amount.
      </PageHeading>
      <PaymentsNav />
      {recorded.length > 0 ? (
        <ConfidentialProvider>
          <Receipts payments={recorded} employer={membership.organisationName} />
        </ConfidentialProvider>
      ) : (
        <>
          <Card>
            <EmptyState icon={receipts.icon} title="No receipts yet">
              <p>Each payment leaves one, with a link to its transaction.</p>
            </EmptyState>
          </Card>
          <section className="mt-10">
            <h2 className="mb-4 text-heading">What a receipt looks like</h2>
            <SampleReceipt />
          </section>
        </>
      )}
    </>
  );
}
