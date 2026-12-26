import { ArrowRight, Eye, Landmark, LockKeyhole, UserCheck } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { AnimatedCard } from "@/components/motion/animated-card";
import { PageHeading } from "@/components/page-heading";
import { ApprovalPanel } from "@/components/product/approval-panel";
import { PaymentLifecycle } from "@/components/product/payment-lifecycle";
import { samplePayment } from "@/components/showcase/sample-data";
import { Card, CardHeader } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { DevelopmentNotice } from "@/components/workspace/development-notice";
import { employerModules } from "@/config/modules";
import { getPayrollReadiness } from "@/features/payroll/readiness";
import { getOpenPayments } from "@/features/payments/queries";
import { formatDate } from "@/lib/format-date";
import { requireWorkspace } from "@/server/auth/session";

export const metadata: Metadata = { title: employerModules.payments.label };

export default async function PaymentsPage() {
  const { membership } = await requireWorkspace("employer");
  const [open, { approvals, checks }] = await Promise.all([
    getOpenPayments(membership.organisationId),
    getPayrollReadiness(membership.organisationId),
  ]);
  const [treasury, signers] = checks;

  return (
    <>
      <PageHeading title={employerModules.payments.label}>
        Payments whose amounts stay encrypted on the blockchain.
      </PageHeading>
      <DevelopmentNotice>
        Your treasury, signers and approval policy are real and in force. Funding and sending are
        not connected yet.
      </DevelopmentNotice>

      <div className="grid gap-4 md:grid-cols-3">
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

      <Card className="mt-4">
        <CardHeader title="Open payments" hint="Waiting for approval or a signature" />
        <ApprovalPanel
          approvals={open.map((request) => ({ ...request, detail: formatDate(request.createdAt) }))}
          empty={
            <EmptyState compact icon={employerModules.payments.icon} title="No open payments">
              <p>Payments your team asks for will wait here until they are approved and signed.</p>
            </EmptyState>
          }
        />
      </Card>

      <section className="mt-10">
        <h2 className="text-heading">What will happen to a payment</h2>
        <p className="mt-1.5 mb-5 flex gap-2 text-sm text-muted-foreground">
          <Eye aria-hidden className="mt-0.5 size-4 shrink-0" />
          The wallets, the token and the time stay public throughout. The amount does not.
        </p>
        <PaymentLifecycle sample={samplePayment} />
      </section>
    </>
  );
}
