import type { Metadata, Route } from "next";
import Link from "next/link";
import { chain, payrollToken } from "@/blockchain/network";
import { PageHeading } from "@/components/page-heading";
import { SampleFrame } from "@/components/product/sample-frame";
import { TransactionCentre, type TransactionRecord } from "@/components/product/transaction-centre";
import { SAMPLE_TOKEN, sampleTransactions } from "@/components/showcase/sample-data";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { employerModules } from "@/config/modules";
import { CopilotHints } from "@/features/copilot/copilot-hints";
import { progressOf } from "@/features/payments/progress";
import { getPayments } from "@/features/payments/queries";
import { shortAddress } from "@/lib/address";
import { formatDate } from "@/lib/format-date";
import { requireWorkspace } from "@/server/auth/session";

const { transactions, payments } = employerModules;

export const metadata: Metadata = { title: transactions.label };

/** Where a payment stands is worked out here, so the filters need them all at hand. */
const LATEST = 500;

const FAILURES: Partial<Record<TransactionRecord["status"], TransactionRecord["failure"]>> = {
  underfunded: {
    title: "Another amount moved",
    detail:
      "The transaction went through, but not with the amount that was owed. Usually the confidential balance was too low and nothing moved.",
    next: "Shield more, then send it again.",
    retry: true,
  },
  failed: {
    title: "The network refused the transaction",
    detail: "Nothing was paid. The network fee was still used.",
    next: "Open the payment to send it again.",
    retry: true,
  },
};

export default async function TransactionsPage() {
  const { membership } = await requireWorkspace("employer");
  const list = await getPayments(membership.organisationId, LATEST);
  const records = list.flatMap((payment) =>
    payment.items.map((item): TransactionRecord => {
      const { status, stage } = progressOf(payment, item.transfer);
      const failure = FAILURES[status];
      return {
        id: item.id,
        payee: { name: item.name, detail: shortAddress(item.address), address: item.address },
        run: payment.reference,
        status,
        stage,
        amount: item.amount,
        at: formatDate(item.transfer?.confirmedAt ?? item.transfer?.startedAt ?? payment.createdAt),
        hash: item.transfer?.hash ?? null,
        href: `${payments.href}/${payment.id}` as Route,
        ...(failure && { failure }),
      };
    }),
  );

  return (
    <>
      <PageHeading title={transactions.label}>
        Where each payment is, and why if it stopped.
      </PageHeading>
      {records.length > 0 ? <CopilotHints tasks={["payment", "report"]} /> : null}
      {records.length > 0 ? (
        <Card>
          <TransactionCentre
            transactions={records}
            explorer={chain.blockExplorers.default.url}
            symbol={payrollToken.symbol}
            decimals={payrollToken.decimals}
          />
          <p className="border-t px-5 py-4 text-sm text-muted-foreground">
            Amounts here are your payroll team&apos;s own records. On the blockchain they are
            encrypted.
            {list.length === LATEST ? (
              <>
                {" "}
                These are the latest {LATEST} payments. Older ones are under{" "}
                <Link href={payments.href} className="underline underline-offset-4">
                  {payments.label.toLowerCase()}
                </Link>
                .
              </>
            ) : null}
          </p>
        </Card>
      ) : (
        <>
          <Card>
            <EmptyState
              icon={transactions.icon}
              title="No transactions yet"
              action={
                <Button asChild variant="accent">
                  <Link href={payments.href}>Open confidential payments</Link>
                </Button>
              }
            >
              <p>{membership.organisationName} has not paid anyone through CONFPAY.</p>
            </EmptyState>
          </Card>
          <section className="mt-10">
            <h2 className="mb-4 text-heading">What this page looks like in use</h2>
            <SampleFrame title="Sample Studio, December" note="Simulated, not your payments">
              <TransactionCentre
                simulated
                transactions={sampleTransactions}
                explorer={chain.blockExplorers.default.url}
                {...SAMPLE_TOKEN}
              />
            </SampleFrame>
          </section>
        </>
      )}
    </>
  );
}
