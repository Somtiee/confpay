import type { Metadata } from "next";
import Link from "next/link";
import { payrollToken } from "@/blockchain/network";
import { PageHeading } from "@/components/page-heading";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { DevelopmentNotice } from "@/components/workspace/development-notice";
import { employerModules } from "@/config/modules";
import { PayrollPlanner } from "@/features/payroll/payroll-planner";
import { getPayrollReadiness } from "@/features/payroll/readiness";
import { requireWorkspace } from "@/server/auth/session";

const { payroll, workforce } = employerModules;

export const metadata: Metadata = { title: payroll.label };

export default async function PayrollPage() {
  const { membership } = await requireWorkspace("employer");
  const { payees, checks } = await getPayrollReadiness(membership.organisationId);

  return (
    <>
      <PageHeading title="Payroll Studio">
        Choose people, set amounts and see what still stands in the way.
      </PageHeading>
      <DevelopmentNotice>
        You can draft and check a run with your own people. Drafts are not saved, and a whole run
        cannot be sent yet. To pay one person now, use Confidential Payments.
      </DevelopmentNotice>
      <Card className="overflow-hidden">
        {payees.length === 0 ? (
          <EmptyState
            icon={workforce.icon}
            title="Nobody to pay yet"
            action={
              <Button asChild variant="accent">
                <Link href={workforce.href}>Invite people</Link>
              </Button>
            }
          >
            <p>
              A run starts with the employees and contractors who have accepted your invitation.
            </p>
          </EmptyState>
        ) : (
          <PayrollPlanner
            payees={payees}
            readiness={checks}
            symbol={payrollToken.symbol}
            decimals={payrollToken.decimals}
          />
        )}
      </Card>
    </>
  );
}
