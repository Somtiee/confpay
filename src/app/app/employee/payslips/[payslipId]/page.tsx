import { ArrowRight, Download, ExternalLink } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { z } from "zod";
import { chain } from "@/blockchain/network";
import { Logo } from "@/components/brand/logo";
import { Button } from "@/components/ui/button";
import { BackLink } from "@/components/workspace/back-link";
import { employeeModules } from "@/config/modules";
import { ROLE_DETAILS } from "@/features/access/roles";
import { TransactionLink } from "@/features/money/transaction-link";
import { cycleOf } from "@/features/payslips/cycle";
import { PayslipAmounts } from "@/features/payslips/payslip-amounts";
import { formatDate, formatDateTime } from "@/lib/format-date";
import { requireWorkspace } from "@/server/auth/session";
import { readPayslip } from "@/server/pay-record";

export const metadata: Metadata = { title: "Payslip" };

const { payslips, payments } = employeeModules;

export default async function PayslipPage({ params }: { params: Promise<{ payslipId: string }> }) {
  await requireWorkspace("employee");
  const { payslipId } = await params;
  const slip = z.uuid().safeParse(payslipId).success ? await readPayslip(payslipId) : null;
  if (!slip) notFound();
  // The amounts stay on the server until they are asked for.
  const { details } = slip;
  const file = `${payslips.href}/${details.id}/file`;

  return (
    <>
      <div className="flex flex-wrap items-start justify-between gap-x-4">
        <BackLink href={payslips.href}>All payslips</BackLink>
        <div className="mb-6 flex flex-wrap gap-2">
          <Button asChild variant="accent">
            <a href={file} download>
              <Download aria-hidden /> Download PDF
            </a>
          </Button>
          <Button asChild variant="outline">
            <a href={`${file}?view`} target="_blank" rel="noreferrer">
              <ExternalLink aria-hidden /> Preview PDF
              <span className="sr-only">, opens in a new tab</span>
            </a>
          </Button>
        </div>
      </div>

      <article className="mx-auto max-w-3xl animate-enter overflow-hidden rounded-lg border bg-raised shadow-raised">
        <header className="flex flex-wrap items-start justify-between gap-4 border-b p-6 sm:p-8">
          <Logo />
          <div className="sm:text-right">
            <h1 className="text-page">Payslip</h1>
            <p className="text-muted-foreground">{formatDate(details.payDate)}</p>
          </div>
        </header>
        <div className="grid gap-8 p-6 sm:grid-cols-2 sm:p-8">
          <Facts
            title="Paid to"
            facts={[
              ["Name", details.person],
              ["Works as", ROLE_DETAILS[details.classification].label],
              ["Job title", details.jobTitle],
              ["Department", details.department],
              ["Staff number", details.staffNumber],
            ]}
          />
          <Facts
            title="Paid by"
            facts={[
              ["Organisation", details.organisation],
              ["Pay run", details.name],
              ["Pay cycle", cycleOf(details)],
              ["Pay date", formatDate(details.payDate)],
            ]}
          />
        </div>
        <div className="border-t p-6 sm:p-8">
          <PayslipAmounts payslipId={details.id} kind={details.kind} />
        </div>
        <div className="border-t p-6 sm:p-8">
          <Facts
            title="The payment"
            facts={[
              ["Recorded", formatDateTime(details.paidAt)],
              ["Network", chain.name],
              ["Block", String(details.blockNumber)],
              ["Transaction", <TransactionLink key="transaction" hash={details.hash} />],
              [
                "Your wallet",
                <span key="wallet" className="font-mono text-xs break-all">
                  {details.to}
                </span>,
              ],
            ]}
          />
          <Button asChild variant="outline" size="sm" className="mt-5">
            <Link href={`${payments.href}/${details.paymentId}`}>
              Open the encrypted amount <ArrowRight aria-hidden />
            </Link>
          </Button>
        </div>
        <footer className="space-y-2 border-t bg-subtle/60 p-6 text-xs text-muted-foreground sm:px-8">
          <p>
            Made from the payroll record that {details.organisation} approved, not from the
            blockchain, where the amount is encrypted. {details.organisation} checked that the
            payment arrived in full.
          </p>
          <p>
            CONFPAY calculates no tax, contributions or other deductions. If any apply to you, they
            are not on this payslip.
          </p>
          <p>Testnet demonstration: {details.asset} is a test token and has no monetary value.</p>
        </footer>
      </article>
    </>
  );
}

function Facts({
  title,
  facts,
}: {
  title: string;
  facts: readonly (readonly [term: string, detail: ReactNode])[];
}) {
  return (
    <section className="min-w-0">
      <h2 className="font-sans text-sm font-semibold">{title}</h2>
      <dl className="mt-2 divide-y text-sm">
        {facts.map(([term, detail]) =>
          detail ? (
            <div key={term} className="flex justify-between gap-4 py-2.5">
              <dt className="shrink-0 text-muted-foreground">{term}</dt>
              <dd className="min-w-0 text-right break-words">{detail}</dd>
            </div>
          ) : null,
        )}
      </dl>
    </section>
  );
}
