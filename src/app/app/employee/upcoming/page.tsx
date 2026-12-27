import type { Metadata } from "next";
import Link from "next/link";
import { PageHeading } from "@/components/page-heading";
import { PayCard } from "@/components/product/pay-card";
import { firstPaymentSteps, PayTimeline } from "@/components/product/pay-timeline";
import { Card, CardHeader } from "@/components/ui/card";
import { employeeModules } from "@/config/modules";
import { PAY_FREQUENCIES } from "@/features/organisation/schema";
import { getReceivedPayments } from "@/features/payments/queries";
import { PaydayList, splitPaydays, STAGES } from "@/features/payroll/paydays";
import { getPaydays } from "@/features/payroll/queries";
import { getPayoutWallet } from "@/features/wallets/queries";
import { formatDate } from "@/lib/format-date";
import { requireWorkspace } from "@/server/auth/session";

const { upcoming, payments } = employeeModules;

export const metadata: Metadata = { title: upcoming.label };

export default async function UpcomingPage() {
  const { session, membership } = await requireWorkspace("employee");
  const [wallet, received, paydays] = await Promise.all([
    getPayoutWallet(session.userId),
    getReceivedPayments(membership.organisationId),
    getPaydays(membership.organisationId),
  ]);
  const employer = membership.organisationName;
  const { ahead, paid } = splitPaydays(paydays);
  const next = ahead[0];
  const cycle = PAY_FREQUENCIES.find(
    ({ value }) => value === ahead.find(({ frequency }) => frequency !== null)?.frequency,
  );

  return (
    <>
      <PageHeading title={upcoming.label}>When you will next be paid, and for what.</PageHeading>
      <div className="grid items-start gap-4 lg:grid-cols-[1.2fr_1fr]">
        <div className="space-y-4">
          <PayCard
            label={next ? "Next payday" : "Your next payday"}
            amount={<h2>{next ? formatDate(next.payDate) : "No date yet"}</h2>}
            detail={
              next
                ? `${next.name}, from ${employer}. ${STAGES[next.stage].label}: ${STAGES[next.stage].detail.toLowerCase()}.`
                : `${employer} has no payday planned for you. It appears here as soon as there is one.`
            }
          />
          {ahead.length > 0 ? (
            <Card>
              <CardHeader
                title="Coming up"
                hint={
                  cycle ? `You are paid on a schedule: ${cycle.label.toLowerCase()}` : undefined
                }
              />
              <div className="mt-2">
                <PaydayList paydays={ahead} />
              </div>
              <p className="border-t px-5 py-4 text-sm text-muted-foreground">
                Planned dates can still move. Amounts are never shown here: you open them yourself
                once you are paid.
              </p>
            </Card>
          ) : null}
        </div>
        <div className="space-y-4">
          {paid.length > 0 ? (
            <Card>
              <CardHeader title="Lately" />
              <div className="mt-2">
                <PaydayList paydays={paid.slice(0, 6)} />
              </div>
              <p className="border-t px-5 py-4 text-sm">
                <Link
                  href={payments.href}
                  className="text-accent-text underline underline-offset-4"
                >
                  Open your amounts
                </Link>
              </p>
            </Card>
          ) : (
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
          )}
        </div>
      </div>
    </>
  );
}
