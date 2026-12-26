import { UserRoundPlus } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { PageHeading } from "@/components/page-heading";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { employerModules } from "@/config/modules";
import { PrivacyFacts } from "@/features/money/privacy-facts";
import { PaymentForm } from "@/features/payments/payment-form";
import { mayPrepare } from "@/features/payments/roles";
import { getPayrollReadiness } from "@/features/payroll/readiness";
import { requireWorkspace } from "@/server/auth/session";

export const metadata: Metadata = { title: "New payment" };

export default async function NewPaymentPage() {
  const { membership } = await requireWorkspace("employer", mayPrepare);
  const { payees, organisation, approvals } = await getPayrollReadiness(membership.organisationId);
  const payable = payees.filter(({ blocker }) => blocker === null);

  return (
    <div className="mx-auto max-w-xl">
      <PageHeading title="New payment">
        Pay one person. It waits for {approvals === 1 ? "an approval" : `${approvals} approvals`}{" "}
        before anything can be sent.
      </PageHeading>
      <Card>
        {!organisation.treasury?.verifiedAt ? (
          <EmptyState
            icon={employerModules.payments.icon}
            title="Register your treasury first"
            action={
              <Button asChild variant="accent">
                <Link href="/app/employer/settings/payments">Open payment settings</Link>
              </Button>
            }
          >
            <p>Payments leave from the wallet your organisation registers.</p>
          </EmptyState>
        ) : payable.length === 0 ? (
          <EmptyState
            icon={UserRoundPlus}
            title="Nobody can be paid yet"
            action={
              <Button asChild variant="accent">
                <Link href={employerModules.workforce.href}>Open the workforce</Link>
              </Button>
            }
          >
            <p>
              Someone has to accept an invitation, choose the wallet they are paid to and be part of
              payroll. The workforce list says what each person is missing.
            </p>
          </EmptyState>
        ) : (
          <>
            <div className="p-5 sm:p-7">
              <PaymentForm
                organisationId={membership.organisationId}
                payees={payable.map(({ id, name, detail }) => ({
                  id,
                  label: name === detail ? name : `${name} (${detail})`,
                }))}
              />
            </div>
            <PrivacyFacts className="border-t px-5 py-4 sm:px-7" />
          </>
        )}
      </Card>
      <p className="mt-4 text-sm text-muted-foreground">
        CONFPAY keeps the amount as your payroll team&apos;s own record, which your colleagues in
        payroll and whoever runs this site can read. On the blockchain it is encrypted.
      </p>
    </div>
  );
}
