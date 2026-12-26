import type { Metadata } from "next";
import { PageHeading } from "@/components/page-heading";
import { PayCard } from "@/components/product/pay-card";
import { firstPaymentSteps, PayTimeline } from "@/components/product/pay-timeline";
import { Card, CardHeader } from "@/components/ui/card";
import { employeeModules } from "@/config/modules";
import { getReceivedPayments } from "@/features/payments/queries";
import { getPayoutWallet } from "@/features/wallets/queries";
import { requireWorkspace } from "@/server/auth/session";

const { upcoming } = employeeModules;

export const metadata: Metadata = { title: upcoming.label };

export default async function UpcomingPage() {
  const { session, membership } = await requireWorkspace("employee");
  const [wallet, received] = await Promise.all([
    getPayoutWallet(session.userId),
    getReceivedPayments(membership.organisationId),
  ]);
  const employer = membership.organisationName;

  return (
    <>
      <PageHeading title={upcoming.label}>When you will next be paid.</PageHeading>
      <div className="grid items-start gap-4 lg:grid-cols-[1.2fr_1fr]">
        <PayCard
          label="Next payday"
          amount={<h2>No date yet</h2>}
          detail={`${employer} has not scheduled a payment. Schedules are still being built, so this is not something you did wrong.`}
        />
        <Card>
          <CardHeader title="What happens next" />
          <PayTimeline
            steps={firstPaymentSteps(
              employer,
              wallet !== null,
              received.some(({ confirmed }) => confirmed),
            )}
          />
        </Card>
      </div>
    </>
  );
}
