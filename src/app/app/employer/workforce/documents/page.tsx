import { FileUp, FolderLock } from "lucide-react";
import type { Metadata } from "next";
import { PageHeading } from "@/components/page-heading";
import { Button } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { employerModules } from "@/config/modules";
import { readsPay, runsWorkforce } from "@/features/access/roles";
import { DocumentList, type ListedDocument } from "@/features/documents/document-list";
import { getDocuments } from "@/features/documents/queries";
import { isAboutPay, ORGANISATION_KINDS } from "@/features/documents/schema";
import { UploadDialog } from "@/features/documents/upload-dialog";
import { WorkforceNav } from "@/features/workforce/workforce-nav";
import { getOrganisationSettings, getWorkforceSummary } from "@/features/workforce/queries";
import { requireWorkspace } from "@/server/auth/session";
import { sealingConfigured } from "@/server/sealed";

export const metadata: Metadata = { title: "Documents" };

export default async function DocumentsPage() {
  const { membership } = await requireWorkspace("employer");
  const { organisationId, role } = membership;
  const [documents, settings, { invited }] = await Promise.all([
    getDocuments(organisationId),
    getOrganisationSettings(organisationId),
    getWorkforceSummary(organisationId),
  ]);
  const manages = runsWorkforce(role);
  const listed: ListedDocument[] = documents.map((document) => ({ ...document, manages }));
  const groups = [
    {
      title: "Of the organisation",
      hint: "Payroll statements and anything not about one person",
      documents: listed.filter(({ person }) => person === null),
    },
    {
      title: "Of your people",
      hint: "Add these from the person's own page",
      documents: listed.filter(({ person }) => person !== null),
    },
  ].filter((group) => group.documents.length > 0);
  const kinds = ORGANISATION_KINDS.filter(
    ({ value }) => readsPay(role, settings) || !isAboutPay(value),
  );

  return (
    <>
      <PageHeading
        title={employerModules.workforce.label}
        action={
          manages && sealingConfigured ? (
            <UploadDialog
              organisationId={organisationId}
              workerId={null}
              kinds={kinds}
              audience={{ note: "Employees never see documents of the organisation." }}
              trigger={
                <Button variant="accent">
                  <FileUp aria-hidden /> Add a statement
                </Button>
              }
            />
          ) : null
        }
      >
        Encrypted by CONFPAY before they are stored. Opening one is noted in the activity log.
      </PageHeading>
      <WorkforceNav waiting={invited} />
      {groups.length === 0 ? (
        <Card>
          <EmptyState
            icon={FolderLock}
            title={sealingConfigured ? "No documents yet" : "Documents are not switched on"}
          >
            <p>
              {sealingConfigured
                ? "Statements for the organisation are added here, and everything about a person on their own page."
                : "Whoever runs this site has to set its encryption key first. Nothing is stored without one."}
            </p>
          </EmptyState>
        </Card>
      ) : (
        <div className="space-y-4">
          {groups.map(({ title, hint, documents: inside }) => (
            <Card key={title}>
              <CardHeader title={title} hint={hint} className="border-b pb-3" />
              <DocumentList organisationId={organisationId} documents={inside} showPerson />
            </Card>
          ))}
        </div>
      )}
    </>
  );
}
