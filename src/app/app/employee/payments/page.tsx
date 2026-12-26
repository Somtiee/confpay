import type { Metadata } from "next";
import { ConfidentialProvider } from "@/blockchain/providers";
import { PageHeading } from "@/components/page-heading";
import { SampleFrame } from "@/components/product/sample-frame";
import { PortalScene } from "@/components/showcase/scenes";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { employeeModules } from "@/config/modules";
import { HoldingsPanel } from "@/features/money/holdings-panel";
import { getReceivedPayments } from "@/features/payments/queries";
import { ReceivedPayments } from "@/features/payments/received-payments";
import { getPayoutWallet } from "@/features/wallets/queries";
import { requireWorkspace } from "@/server/auth/session";

const { payments } = employeeModules;

export const metadata: Metadata = { title: payments.label };

export default async function EmployeePaymentsPage() {
  const { session, membership } = await requireWorkspace("employee");
  const [received, wallet] = await Promise.all([
    getReceivedPayments(membership.organisationId),
    getPayoutWallet(session.userId),
  ]);
  return (
    <>
      <PageHeading title={payments.label}>
        Everything you have been paid. Only your wallet opens the amounts.
      </PageHeading>
      <ConfidentialProvider>
        <div className="space-y-4">
          {received.length > 0 ? (
            <ReceivedPayments payments={received} employer={membership.organisationName} />
          ) : (
            <Card>
              <EmptyState icon={payments.icon} title="No payments yet">
                <p>{membership.organisationName} has not paid you through CONFPAY.</p>
              </EmptyState>
            </Card>
          )}
          {wallet ? (
            <HoldingsPanel
              address={wallet}
              name="the wallet you are paid to"
              title="Your pay wallet"
              mayShield={false}
            />
          ) : null}
        </div>
      </ConfidentialProvider>
      {received.length === 0 ? (
        <section className="mt-10">
          <h2 className="mb-4 text-heading">What it will feel like</h2>
          <SampleFrame title="Someone else's portal" note="An example, not your pay">
            <PortalScene />
          </SampleFrame>
        </section>
      ) : null}
    </>
  );
}
