import type { Metadata } from "next";
import { ConfidentialProvider } from "@/blockchain/providers";
import { PageHeading } from "@/components/page-heading";
import { SampleFrame } from "@/components/product/sample-frame";
import { PortalScene } from "@/components/showcase/scenes";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { PaymentsNav } from "@/components/workspace/employee-sections";
import { employeeModules } from "@/config/modules";
import { employersOf } from "@/features/access/access";
import { PaymentCentre } from "@/features/payments/payment-centre";
import { getAllReceivedPayments } from "@/features/payments/queries";
import { requireWorkspace } from "@/server/auth/session";

const { payments } = employeeModules;

export const metadata: Metadata = { title: payments.label };

export default async function EmployeePaymentsPage() {
  const { session, membership } = await requireWorkspace("employee");
  const received = await getAllReceivedPayments();
  return (
    <>
      <PageHeading title={payments.label}>
        Every payment to you, and where it stands. Only your wallet opens the amounts.
      </PageHeading>
      <PaymentsNav />
      {received.length > 0 ? (
        <ConfidentialProvider>
          <PaymentCentre
            // The list starts with the employer whose portal is open, also after switching.
            key={membership.organisationId}
            payments={received}
            employers={employersOf(session.memberships)}
            current={membership.organisationId}
          />
        </ConfidentialProvider>
      ) : (
        <>
          <Card>
            <EmptyState icon={payments.icon} title="No payments yet">
              <p>{membership.organisationName} has not paid you through CONFPAY.</p>
            </EmptyState>
          </Card>
          <section className="mt-10">
            <h2 className="mb-4 text-heading">What it will feel like</h2>
            <SampleFrame title="Someone else's portal" note="An example, not your pay">
              <PortalScene />
            </SampleFrame>
          </section>
        </>
      )}
    </>
  );
}
