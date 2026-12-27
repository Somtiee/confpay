import type { Metadata } from "next";
import { ConfidentialProvider } from "@/blockchain/providers";
import { PageHeading } from "@/components/page-heading";
import { SampleReceipt } from "@/components/showcase/sample-payslip";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { pageHref, PageLinks } from "@/components/ui/page-bar";
import { PaymentsNav } from "@/components/workspace/employee-sections";
import { employeeModules } from "@/config/modules";
import { getReceivedPayments } from "@/features/payments/queries";
import { isRecorded } from "@/features/payments/received";
import { Receipts } from "@/features/payments/received-payments";
import { cutPage, pageFrom } from "@/lib/pages";
import { requireWorkspace } from "@/server/auth/session";

const { receipts } = employeeModules;

const SIZE = 9;

export const metadata: Metadata = { title: receipts.label };

export default async function ReceiptsPage({ searchParams }: PageProps<"/app/employee/receipts">) {
  const { membership } = await requireWorkspace("employee");
  const recorded = (await getReceivedPayments(membership.organisationId)).filter(isRecorded);
  const { page } = await searchParams;
  const shown = cutPage(recorded, pageFrom(page), SIZE);
  return (
    <>
      <PageHeading title={receipts.label}>
        Proof that a payment reached you, with or without the amount.
      </PageHeading>
      <PaymentsNav />
      {recorded.length > 0 ? (
        <ConfidentialProvider>
          <div id="receipts">
            <Receipts
              // Amounts opened on one page do not open those on the next.
              key={shown.page}
              payments={shown.rows}
              employer={membership.organisationName}
            />
          </div>
          <PageLinks
            {...shown}
            size={SIZE}
            className="mt-5 border-t-0 px-0 sm:px-0"
            href={(to) => pageHref(receipts.href, "receipts", to)}
          />
        </ConfidentialProvider>
      ) : (
        <>
          <Card>
            <EmptyState icon={receipts.icon} title="No receipts yet">
              <p>Each payment leaves one, with a link to its transaction.</p>
            </EmptyState>
          </Card>
          <section className="mt-10">
            <h2 className="mb-4 text-heading">What a receipt looks like</h2>
            <SampleReceipt />
          </section>
        </>
      )}
    </>
  );
}
