import { FileUp } from "lucide-react";
import type { Metadata } from "next";
import { PageHeading } from "@/components/page-heading";
import { Button } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { pageHref, PageLinks } from "@/components/ui/page-bar";
import { PapersNav } from "@/components/workspace/employee-sections";
import { employeeModules } from "@/config/modules";
import { DocumentList } from "@/features/documents/document-list";
import { getDocuments } from "@/features/documents/queries";
import { OWN_KINDS } from "@/features/documents/schema";
import { UploadDialog } from "@/features/documents/upload-dialog";
import { getOwnEmployment } from "@/features/workforce/queries";
import { pageFrom } from "@/lib/pages";
import { requireWorkspace } from "@/server/auth/session";
import { sealingConfigured } from "@/server/sealed";

const { documents: page } = employeeModules;

const SIZE = 10;

export const metadata: Metadata = { title: page.label };

export default async function EmployeeDocumentsPage({
  searchParams,
}: PageProps<"/app/employee/documents">) {
  const { session, membership } = await requireWorkspace("employee");
  const { organisationId, organisationName } = membership;
  const pages = await searchParams;
  const load = (themselves: boolean, asked: string | string[] | undefined) =>
    getDocuments(
      organisationId,
      { payslips: "none", addedBy: { user: session.userId, themselves } },
      pageFrom(asked),
      SIZE,
    );
  const [theirs, own, record] = await Promise.all([
    load(false, pages.page),
    load(true, pages.sent),
    getOwnEmployment(organisationId),
  ]);
  const groups = [
    { id: "page", other: "sent", title: `From ${organisationName}`, found: theirs },
    { id: "sent", other: "page", title: "From you", found: own },
  ].filter(({ found }) => found.total > 0);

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
          {groups.map(({ id, other, title, found }) => (
            <Card key={id} id={id}>
              <CardHeader title={title} className="border-b pb-3" />
              <DocumentList
                organisationId={organisationId}
                documents={found.rows.map((document) => ({ ...document, manages: false }))}
              />
              <PageLinks
                {...found}
                size={SIZE}
                label={`Pages: ${title}`}
                href={(to) =>
                  pageHref(page.href, id, to, {
                    name: id,
                    keep: { [other]: pages[other]?.toString() },
                  })
                }
              />
            </Card>
          ))}
        </div>
      )}
    </>
  );
}
