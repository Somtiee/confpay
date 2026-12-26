import type { Metadata } from "next";
import { chain } from "@/blockchain/network";
import { PageHeading } from "@/components/page-heading";
import { SampleFrame } from "@/components/product/sample-frame";
import { SAMPLE_TOKEN, sampleTransactions } from "@/components/showcase/sample-data";
import { TransactionCentre } from "@/components/product/transaction-centre";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { employerModules } from "@/config/modules";
import { requireWorkspace } from "@/server/auth/session";

const { transactions } = employerModules;

export const metadata: Metadata = { title: transactions.label };

export default async function TransactionsPage() {
  const { membership } = await requireWorkspace("employer");
  return (
    <>
      <PageHeading title={transactions.label}>
        Where each payment is, and why if it stopped.
      </PageHeading>
      <Card>
        <EmptyState icon={transactions.icon} title="No transactions yet">
          <p>
            {membership.organisationName} has not paid anyone through CONFPAY. Sending payments is
            still being built.
          </p>
        </EmptyState>
      </Card>
      <section className="mt-10">
        <h2 className="mb-4 text-heading">How this page will work</h2>
        <SampleFrame title="Sample Studio, December" note="Simulated, not your payments">
          <TransactionCentre
            transactions={sampleTransactions}
            explorer={chain.blockExplorers.default.url}
            {...SAMPLE_TOKEN}
          />
        </SampleFrame>
      </section>
    </>
  );
}
