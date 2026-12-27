import { FileUp } from "lucide-react";
import type { Metadata } from "next";
import { PageHeading } from "@/components/page-heading";
import { Button } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { PapersNav } from "@/components/workspace/employee-sections";
import { employeeModules } from "@/config/modules";
import { DocumentList } from "@/features/documents/document-list";
import { getDocuments } from "@/features/documents/queries";
import { OWN_KINDS } from "@/features/documents/schema";
import { UploadDialog } from "@/features/documents/upload-dialog";
import { getOwnEmployment } from "@/features/workforce/queries";
import { requireWorkspace } from "@/server/auth/session";
import { sealingConfigured } from "@/server/sealed";

const { documents: page } = employeeModules;

export const metadata: Metadata = { title: page.label };

export default async function EmployeeDocumentsPage() {
  const { session, membership } = await requireWorkspace("employee");
  const { organisationId, organisationName } = membership;
  const [all, record] = await Promise.all([
    getDocuments(organisationId),
    getOwnEmployment(organisationId),
  ]);
  const documents = all
    .filter(({ kind }) => kind !== "payslip")
    .map((document) => ({ ...document, manages: false }));
  const groups = [
    {
      title: `From ${organisationName}`,
      inside: documents.filter(({ createdBy }) => createdBy !== session.userId),
    },
    {
      title: "From you",
      inside: documents.filter(({ createdBy }) => createdBy === session.userId),
    },
  ].filter(({ inside }) => inside.length > 0);

  return (
    <>
      <PageHeading
        title={page.label}
        action={
          record && sealingConfigured ? (
            <UploadDialog
              organisationId={organisationId}
              workerId={record.id}
              kinds={OWN_KINDS}
              audience={{
                note: `Those who manage the workforce at ${organisationName} can open it, and they alone can delete it. Colleagues cannot see it.`,
              }}
              trigger={
                <Button variant="accent">
                  <FileUp aria-hidden /> Send a document
                </Button>
              }
            />
          ) : null
        }
      >
        Between you and {organisationName}.
      </PageHeading>
      <PapersNav />
      {groups.length === 0 ? (
        <Card>
          <EmptyState icon={page.icon} title="No documents yet">
            <p>
              Your contract and other papers appear here once {organisationName} shares them.
              Payslips have a page of their own.
            </p>
          </EmptyState>
        </Card>
      ) : (
        <div className="space-y-4">
          {groups.map(({ title, inside }) => (
            <Card key={title}>
              <CardHeader title={title} className="border-b pb-3" />
              <DocumentList organisationId={organisationId} documents={inside} />
            </Card>
          ))}
        </div>
      )}
    </>
  );
}
