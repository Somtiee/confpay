import { ArrowRight, Eye, Landmark, LockKeyhole, Plus, UserCheck } from "lucide-react";
import type { Metadata, Route } from "next";
import Link from "next/link";
import { chain, payrollToken, zamaChain } from "@/blockchain/network";
import { ConfidentialProvider } from "@/blockchain/providers";
import { AnimatedCard } from "@/components/motion/animated-card";
import { PageHeading } from "@/components/page-heading";
import { PaymentLifecycle } from "@/components/product/payment-lifecycle";
import { PaymentStatusBadge } from "@/components/product/payment-status";
import { Person } from "@/components/product/person";
import { samplePayment } from "@/components/showcase/sample-data";
import { Button } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { pageHref, PageLinks } from "@/components/ui/page-bar";
import { employerModules } from "@/config/modules";
import { HoldingsPanel } from "@/features/money/holdings-panel";
import { TokenFacts } from "@/features/money/token-facts";
import { getPayrollReadiness } from "@/features/payroll/readiness";
import { progressOf } from "@/features/payments/progress";
import { getPaymentPage } from "@/features/payments/queries";
import { mayPrepare } from "@/features/payments/roles";
import { formatDate } from "@/lib/format-date";
import { pageFrom } from "@/lib/pages";
import { requireWorkspace } from "@/server/auth/session";

const { payments } = employerModules;

const SIZE = 10;

export const metadata: Metadata = { title: payments.label };

export default async function PaymentsPage({ searchParams }: PageProps<"/app/employer/payments">) {
  const { membership } = await requireWorkspace("employer");
  const { page } = await searchParams;
  const [list, { organisation, approvals, checks }] = await Promise.all([
    getPaymentPage(membership.organisationId, { page: pageFrom(page), size: SIZE }),
    getPayrollReadiness(membership.organisationId),
  ]);
  const [treasury, signers] = checks;
  const address = organisation.treasury?.verifiedAt ? organisation.treasury.address : null;
  const newPayment = mayPrepare(membership.role) ? (
    <Button asChild variant="accent">
      <Link href="/app/employer/payments/new">
        <Plus aria-hidden /> New payment
      </Link>
    </Button>
  ) : null;

  return (
    <>
      <PageHeading title={payments.label} action={newPayment}>
        Payments whose amounts stay encrypted on the blockchain. Test money only.
      </PageHeading>

      {address ? (
        <ConfidentialProvider>
          <HoldingsPanel
            address={address}
            name="the treasury wallet"
            title="Treasury wallet"
            mayShield
          />
        </ConfidentialProvider>
      ) : (
        <Card>
          <EmptyState
            icon={Landmark}
            title="Register your treasury wallet"
            action={
              <Button asChild variant="accent">
                <Link href="/app/employer/settings/payments">Open payment settings</Link>
              </Button>
            }
          >
            <p>
              Its confidential balance pays your people. It stays in your wallet, never with us.
            </p>
          </EmptyState>
        </Card>
      )}

      <div className="mt-4 grid gap-4 md:grid-cols-3">
        {[
          { icon: Landmark, title: "Treasury", detail: treasury!.detail },
          { icon: LockKeyhole, title: "Signing", detail: signers!.detail },
          {
            icon: UserCheck,
            title: "Approval policy",
            detail: `${approvals} ${approvals === 1 ? "approval" : "approvals"} per payment`,
          },
        ].map(({ icon: Icon, title, detail }, index) => (
          <AnimatedCard key={title} index={index}>
            <Link
              href="/app/employer/settings/payments"
              className="group flex h-full items-center gap-4 rounded-lg p-5"
            >
              <span className="flex size-11 shrink-0 items-center justify-center rounded-md bg-accent-soft text-accent-text">
                <Icon aria-hidden className="size-5" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm text-muted-foreground">{title}</span>
                <span className="block font-medium">{detail}</span>
              </span>
              <ArrowRight
                aria-hidden
                className="size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-1"
              />
            </Link>
          </AnimatedCard>
        ))}
      </div>

      <Card id="payments" className="mt-4">
        <CardHeader title="Payments" hint="Newest first, with the step each one is at" />
        {list.total === 0 ? (
          <EmptyState compact icon={payments.icon} title="No payments yet">
            <p>Prepare one, have it approved, then send it from the treasury wallet.</p>
          </EmptyState>
        ) : (
          <ul className="mt-2 divide-y border-t">
            {list.rows.map(({ payment, item }) => (
              <li key={item.id}>
                <Link
                  href={`/app/employer/payments/${payment.id}` as Route}
                  className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-5 py-3.5 text-sm transition-colors hover:bg-muted/60"
                >
                  <Person name={item.name} detail={payment.reference} />
                  <span className="flex items-center gap-4">
                    <span className="text-muted-foreground max-sm:hidden">
                      {formatDate(payment.createdAt)}
                    </span>
                    <PaymentStatusBadge status={progressOf(payment, item.transfer).status} />
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
        <PageLinks
          {...list}
          size={SIZE}
          label="Pages of payments"
          href={(to) => pageHref(payments.href, "payments", to)}
        />
      </Card>

      <TokenFacts
        className="mt-4"
        facts={[
          { term: "Network", value: `${chain.name}, chain ${chain.id}` },
          { term: "Confidential token", value: payrollToken.address, address: true },
          { term: "Test USDC behind it", value: payrollToken.underlying, address: true },
          { term: "Access control contract", value: zamaChain.aclContractAddress, address: true },
        ]}
      />

      <section className="mt-10">
        <h2 className="text-heading">What happens to a payment</h2>
        <p className="mt-1.5 mb-5 flex gap-2 text-sm text-muted-foreground">
          <Eye aria-hidden className="mt-0.5 size-4 shrink-0" />
          The wallets, the token and the time stay public throughout. The amount does not.
        </p>
        <PaymentLifecycle sample={samplePayment} />
      </section>
    </>
  );
}
