import { ArrowLeft } from "lucide-react";
import type { Metadata, Route } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { payrollToken } from "@/blockchain/network";
import { ConfidentialProvider } from "@/blockchain/providers";
import { PageHeading } from "@/components/page-heading";
import { Alert } from "@/components/ui/alert";
import { Card } from "@/components/ui/card";
import { employerModules } from "@/config/modules";
import { managesOrganisation } from "@/features/access/roles";
import { PrivacyFacts } from "@/features/money/privacy-facts";
import { ApprovalCard } from "@/features/payments/approval-card";
import { CommandCentre } from "@/features/payments/command-centre";
import { toPayee } from "@/features/payments/payee";
import { maySend } from "@/features/payments/progress";
import { getExecution, getPayment, getPaymentControls } from "@/features/payments/queries";
import { mayPrepare } from "@/features/payments/roles";
import { formatDateTime } from "@/lib/format-date";
import { formatTokenAmount } from "@/lib/token-amount";
import { requireWorkspace } from "@/server/auth/session";

export const metadata: Metadata = { title: "Payment" };

export default async function PaymentPage({
  params,
}: PageProps<"/app/employer/payments/[paymentId]">) {
  const { session, membership } = await requireWorkspace("employer");
  const id = z.uuid().safeParse((await params).paymentId);
  if (!id.success) notFound();
  const [payment, controls, execution] = await Promise.all([
    getPayment(membership.organisationId, id.data),
    getPaymentControls(membership.organisationId),
    getExecution([id.data]),
  ]);
  if (!payment) notFound();

  const { status, items } = payment;
  const manages = managesOrganisation(membership.role);
  const mayCancel =
    status !== "rejected" &&
    status !== "cancelled" &&
    // A pay run is taken back or cancelled as a whole, on its own page.
    payment.runId === null &&
    items.every(({ transfer }) => maySend(transfer)) &&
    (manages || (payment.requestedBy === session.userId && mayPrepare(membership.role)));
  const total = items.reduce((sum, { amount }) => sum + amount, 0n);
  const { symbol, decimals } = payrollToken;

  return (
    <>
      <Link
        href={employerModules.payments.href}
        className="mb-3 -ml-2 inline-flex h-10 items-center gap-2 rounded-sm px-2 text-sm text-muted-foreground transition-colors hover:text-foreground"
      >
        <ArrowLeft aria-hidden className="size-4" /> {employerModules.payments.label}
      </Link>
      <PageHeading title={payment.reference}>
        Prepared {formatDateTime(payment.createdAt)}. Paid from the treasury,{" "}
        <span className="font-mono text-xs break-all">{payment.treasury}</span>
      </PageHeading>
      {payment.runId ? (
        <Alert className="mb-4">
          This is part of a pay run.{" "}
          <Link
            href={`/app/employer/payroll/${payment.runId}` as Route}
            className="font-medium underline"
          >
            Open the run
          </Link>{" "}
          to pay everyone in it, one after another.
        </Alert>
      ) : null}

      <div className="grid items-start gap-4 xl:grid-cols-[1.7fr_1fr]">
        <ConfidentialProvider>
          <CommandCentre
            name={payment.reference}
            payees={items.map((item) =>
              toPayee(payment, item, execution?.attempts ?? null, { key: item.id }),
            )}
            treasury={payment.treasury}
            requestId={payment.id}
            sendable={status === "authorised" && new Date(payment.expiresAt) > new Date()}
            maySign={controls.executors.has(session.userId)}
            current={execution !== null}
            lookedAt={execution?.lookedAt ?? null}
          />
        </ConfidentialProvider>

        <div className="space-y-4">
          <Card>
            <div className="p-5 sm:p-6">
              <p className="text-sm text-muted-foreground">Amount owed, from your records</p>
              <p className="mt-1 font-display text-3xl font-semibold tabular-nums">
                {formatTokenAmount(total, decimals)}{" "}
                <span className="text-lg text-muted-foreground">{symbol}</span>
              </p>
              <p className="mt-2 text-sm text-muted-foreground">
                Your payroll team can read this here. On the blockchain it is encrypted.
              </p>
            </div>
            <PrivacyFacts className="border-t px-5 py-4 sm:px-6" />
          </Card>

          <ApprovalCard
            payment={payment}
            viewer={{ ...session, role: membership.role }}
            controls={controls}
            mayCancel={mayCancel}
          />
        </div>
      </div>
    </>
  );
}
