import { ArrowUpRight, Download, Eye, FileText, LockKeyhole } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { chain, payrollToken } from "@/blockchain/network";
import { ConfidentialProvider } from "@/blockchain/providers";
import { CopyButton } from "@/components/copy-button";
import { PayTimeline } from "@/components/product/pay-timeline";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { StatusBadge } from "@/components/ui/status-badge";
import { BackLink } from "@/components/workspace/back-link";
import { employeeModules } from "@/config/modules";
import { PaymentAmount } from "@/features/payments/payment-amount";
import { getAllReceivedPayments, getPaymentSender } from "@/features/payments/queries";
import { isReceived, isRecorded, paymentKindLabel, RECEIVED } from "@/features/payments/received";
import { formatDate, formatDateTime } from "@/lib/format-date";
import { requireWorkspace } from "@/server/auth/session";

export const metadata: Metadata = { title: "Payment" };

const { payments, payslips } = employeeModules;
const explorer = chain.blockExplorers.default.url;

export default async function PaymentPage({ params }: { params: Promise<{ paymentId: string }> }) {
  const { session } = await requireWorkspace("employee");
  const { paymentId } = await params;
  // Looked up among their own, so that somebody else's is simply not there.
  const payment = (await getAllReceivedPayments()).find(({ id }) => id === paymentId);
  if (!payment) notFound();
  const sender = await getPaymentSender(payment.id);
  const employer =
    session.memberships.find(({ organisationId }) => organisationId === payment.organisationId)
      ?.organisationName ?? "A former employer";
  const { label, tone, detail } = RECEIVED[payment.state];
  const recorded = isRecorded(payment);
  const receipt = `${payments.href}/${payment.id}/receipt`;

  return (
    <>
      <BackLink href={payments.href}>All payments</BackLink>
      <header className="mb-7 flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-page break-words">{payment.reference}</h1>
          <p className="mt-2 text-muted-foreground">
            From {employer}, {formatDate(payment.at)}
          </p>
        </div>
        <StatusBadge tone={tone}>{label}</StatusBadge>
      </header>

      {isReceived(payment) && payment.state !== "extra" ? null : (
        <Alert role="status" className="mb-4">
          {detail}
        </Alert>
      )}

      <ConfidentialProvider>
        <PaymentAmount payment={payment} employer={employer} />
      </ConfidentialProvider>

      <div className="mt-4 grid items-start gap-4 *:min-w-0 lg:grid-cols-[1.35fr_1fr]">
        <Card>
          <CardHeader title="Receipt" />
          <dl className="mt-2 divide-y border-t text-sm">
            <Row term="Organisation">{employer}</Row>
            <Row term="Reference">{payment.reference}</Row>
            <Row term="Type">{paymentKindLabel(payment.kind)}</Row>
            {payment.payDate ? <Row term="Pay date">{formatDate(payment.payDate)}</Row> : null}
            <Row term="Asset">{payrollToken.symbol}, a test token</Row>
            <Row term="Sent">{formatDateTime(payment.sentAt)}</Row>
            {payment.confirmedAt ? (
              <Row term="Recorded">{formatDateTime(payment.confirmedAt)}</Row>
            ) : null}
            <Row term="Network">{chain.name}</Row>
            <Row term="Block">
              {payment.blockNumber === null ? "Not recorded yet" : payment.blockNumber}
            </Row>
            <Row term="Transaction">
              <span className="font-mono text-xs break-all">{payment.hash}</span>
            </Row>
          </dl>
          <div className="flex flex-wrap gap-2 border-t p-5">
            <CopyButton text={payment.hash} label="Copy transaction" />
            <Button asChild variant="outline" size="sm">
              <a href={`${explorer}/tx/${payment.hash}`} target="_blank" rel="noreferrer">
                <ArrowUpRight aria-hidden /> Block explorer
                <span className="sr-only">, opens in a new tab</span>
              </a>
            </Button>
            {payment.payslipId ? (
              <Button asChild variant="outline" size="sm">
                <Link href={`${payslips.href}/${payment.payslipId}`}>
                  <FileText aria-hidden /> Payslip
                </Link>
              </Button>
            ) : null}
          </div>
          {recorded ? (
            <div className="border-t p-5 text-sm">
              <h3 className="font-sans font-semibold">Download the receipt</h3>
              <p className="mt-1 text-muted-foreground">
                Without the amount, for showing to others, or with the one on the payroll record.
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                <Button asChild variant="accent" size="sm">
                  <a href={receipt} download>
                    <Download aria-hidden /> Without the amount
                  </a>
                </Button>
                <Button asChild variant="outline" size="sm">
                  <a href={`${receipt}?amount`} download>
                    <Download aria-hidden /> With the amount
                  </a>
                </Button>
              </div>
            </div>
          ) : null}
        </Card>

        <div className="grid gap-4 *:min-w-0">
          <Card>
            <CardHeader title="How it went" />
            <PayTimeline
              steps={[
                {
                  title: "Sent",
                  detail: `${employer} signed for it, ${formatDateTime(payment.sentAt)}.`,
                  done: true,
                },
                {
                  title: "Recorded by the network",
                  detail: payment.confirmedAt
                    ? `Block ${payment.blockNumber}, ${formatDateTime(payment.confirmedAt)}.`
                    : payment.state === "failed"
                      ? "The network refused it."
                      : "Waiting for a block.",
                  done: recorded,
                },
                {
                  title: "Checked in full",
                  detail:
                    payment.state === "paid"
                      ? `${employer} compared the amount with what was approved.`
                      : payment.state === "short"
                        ? "It did not move what was approved."
                        : `${employer} still has to compare the amount.`,
                  done: payment.state === "paid",
                },
              ]}
            />
          </Card>
          <Card className="p-5 text-sm">
            <h2 className="font-sans font-semibold">What others can see</h2>
            <ul className="mt-3 space-y-3">
              <Visible hidden title="The amount">
                Encrypted. Your wallet and the paying wallet can open it.
              </Visible>
              <Visible title="The paying wallet">
                {sender ? <span className="font-mono text-xs break-all">{sender}</span> : "Public"}
              </Visible>
              <Visible title="Your wallet">
                <span className="font-mono text-xs break-all">{payment.to}</span>
              </Visible>
              <Visible title="The time, the token and the fee">
                On the public record of the transaction.
              </Visible>
            </ul>
            <p className="mt-4 border-t pt-4 text-muted-foreground">
              We show {employer} by name to make this easier to read. The payment is confidential in
              its amount, not anonymous.
            </p>
          </Card>
        </div>
      </div>
    </>
  );
}

const Row = ({ term, children }: { term: string; children: ReactNode }) => (
  <div className="flex justify-between gap-4 px-5 py-3">
    <dt className="shrink-0 text-muted-foreground">{term}</dt>
    <dd className="min-w-0 text-right break-words">{children}</dd>
  </div>
);

const Visible = ({
  title,
  hidden = false,
  children,
}: {
  title: string;
  hidden?: boolean;
  children: ReactNode;
}) => (
  <li className="flex gap-3">
    {hidden ? (
      <LockKeyhole aria-hidden className="mt-0.5 size-4 shrink-0 text-accent-text" />
    ) : (
      <Eye aria-hidden className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
    )}
    <span className="min-w-0">
      <span className="block font-medium">
        {title}, {hidden ? "private" : "public"}
      </span>
      <span className="block text-muted-foreground">{children}</span>
    </span>
  </li>
);
