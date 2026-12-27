import { ArrowLeft, Check, X } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { z } from "zod";
import { chain, payrollToken } from "@/blockchain/network";
import { ConfidentialProvider } from "@/blockchain/providers";
import { PageHeading } from "@/components/page-heading";
import { Alert } from "@/components/ui/alert";
import { Card, CardHeader } from "@/components/ui/card";
import { employerModules } from "@/config/modules";
import { managesOrganisation } from "@/features/access/roles";
import { PrivacyFacts } from "@/features/money/privacy-facts";
import { AuthorisePayment, DecisionButtons } from "@/features/payments/payment-decision";
import { maySend, progressOf } from "@/features/payments/progress";
import { getPayment, getPaymentControls } from "@/features/payments/queries";
import { mayPrepare } from "@/features/payments/roles";
import { SendPayment } from "@/features/payments/send-payment";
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
  const [payment, { executors, policy }] = await Promise.all([
    getPayment(membership.organisationId, id.data),
    getPaymentControls(membership.organisationId),
  ]);
  if (!payment) notFound();

  const { status, items, approvals, required } = payment;
  const expired = new Date(payment.expiresAt) <= new Date();
  const mine = payment.requestedBy === session.userId;
  const manages = managesOrganisation(membership.role);
  const maySign = executors.has(session.userId);
  const ownPayment = mine && policy.requesterMayApprove === "no";
  const mayDecide =
    status === "pending" &&
    !expired &&
    manages &&
    !payment.decidedBy.includes(session.userId) &&
    !ownPayment;
  const mayCancel =
    status !== "rejected" &&
    status !== "cancelled" &&
    items.every(({ transfer }) => maySend(transfer)) &&
    (manages || (mine && mayPrepare(membership.role)));
  const unsent = items.some(({ transfer }) => maySend(transfer));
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

      <div className="grid items-start gap-4 xl:grid-cols-[1.7fr_1fr]">
        <ConfidentialProvider>
          <div className="space-y-4">
            {items.map((item) => (
              <SendPayment
                key={item.id}
                item={item}
                progress={progressOf(payment, item.transfer)}
                treasury={payment.treasury}
                sendable={status === "authorised" && !expired}
                maySign={maySign}
              />
            ))}
          </div>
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

          <Card>
            <CardHeader title="Who has agreed" />
            <ul className="space-y-3 px-5 pt-2 pb-5 text-sm">
              <Gate
                passed={approvals >= required && status !== "rejected"}
                refused={status === "rejected"}
              >
                {status === "rejected"
                  ? "Rejected"
                  : `${approvals} of ${required} ${required === 1 ? "approval" : "approvals"}`}
              </Gate>
              <Gate passed={status === "authorised"}>
                {status === "authorised"
                  ? "Authorised by an appointed wallet"
                  : "A signature from someone an owner appointed"}
              </Gate>
            </ul>
            <div className="space-y-4 border-t p-5 empty:hidden">
              {status === "cancelled" ? <Alert>This payment was cancelled.</Alert> : null}
              {expired && unsent && status !== "cancelled" && status !== "rejected" ? (
                <Alert>
                  This request expired {formatDateTime(payment.expiresAt)}. Prepare it again to send
                  anything more.
                </Alert>
              ) : null}
              {status === "pending" && !expired && !mayDecide ? (
                <p className="text-sm text-muted-foreground">
                  {payment.decidedBy.includes(session.userId)
                    ? "You have approved this. It is waiting for someone else."
                    : ownPayment && manages
                      ? "Your policy asks someone else to approve a payment you prepared."
                      : "Waiting for an owner or administrator to approve it."}
                </p>
              ) : null}
              {status === "approved" && !expired ? (
                maySign ? (
                  <AuthorisePayment id={payment.id} wallet={session.wallet} />
                ) : (
                  <p className="text-sm text-muted-foreground">
                    Waiting for someone appointed in{" "}
                    <Link href="/app/employer/settings/payments" className="underline">
                      payment settings
                    </Link>{" "}
                    to authorise it.
                  </p>
                )
              ) : null}
              {status === "authorised" && !expired && unsent ? (
                <p className="text-sm text-muted-foreground">
                  Can be sent until {formatDateTime(payment.expiresAt)}. The treasury wallet asks
                  you once more before anything leaves it, on {chain.name}.
                </p>
              ) : null}
              {mayDecide || mayCancel ? (
                <DecisionButtons id={payment.id} mayDecide={mayDecide} mayCancel={mayCancel} />
              ) : null}
            </div>
          </Card>
        </div>
      </div>
    </>
  );
}

function Gate({
  passed,
  refused = false,
  children,
}: {
  passed: boolean;
  refused?: boolean;
  children: ReactNode;
}) {
  return (
    <li className="flex items-center gap-3">
      <span
        aria-hidden
        className={
          passed
            ? "flex size-6 shrink-0 items-center justify-center rounded-full bg-success-soft text-success"
            : refused
              ? "flex size-6 shrink-0 items-center justify-center rounded-full bg-danger-soft text-danger"
              : "size-6 shrink-0 rounded-full border border-dashed border-input"
        }
      >
        {passed ? (
          <Check className="size-3.5" strokeWidth={2.5} />
        ) : refused ? (
          <X className="size-3.5" strokeWidth={2.5} />
        ) : null}
      </span>
      <span className={passed ? "font-medium" : "text-muted-foreground"}>{children}</span>
    </li>
  );
}
