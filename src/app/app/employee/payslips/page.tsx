import type { Metadata } from "next";
import { PageHeading } from "@/components/page-heading";
import { SamplePayslip } from "@/components/showcase/sample-payslip";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { employeeModules } from "@/config/modules";
import { DocumentList } from "@/features/documents/document-list";
import { getDocuments } from "@/features/documents/queries";
import { requireWorkspace } from "@/server/auth/session";

const { payslips } = employeeModules;

export const metadata: Metadata = { title: payslips.label };

export default async function PayslipsPage() {
  const { membership } = await requireWorkspace("employee");
  const { organisationId, organisationName } = membership;
  const documents = await getDocuments(organisationId, { kind: "payslip" });
  return (
    <>
      <PageHeading title={payslips.label}>The ones {organisationName} shared with you.</PageHeading>
      <Card>
        {documents.length > 0 ? (
          <DocumentList
            organisationId={organisationId}
            documents={documents.map((document) => ({ ...document, manages: false }))}
          />
        ) : (
          <EmptyState icon={payslips.icon} title="No payslips yet">
            <p>You are told when {organisationName} shares one. Only you and they can open it.</p>
          </EmptyState>
        )}
      </Card>
      {documents.length > 0 ? null : (
        <section className="mt-10">
          <h2 className="mb-1 text-heading">What CONFPAY is building</h2>
          <p className="mb-4 text-sm text-muted-foreground">
            A payslip made from the payment itself. Until then your employer adds their own.
          </p>
          <SamplePayslip />
        </section>
      )}
    </>
  );
}
