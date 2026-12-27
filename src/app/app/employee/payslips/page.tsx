import { ChevronRight, Download, ScrollText } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { PageHeading } from "@/components/page-heading";
import { SamplePayslip } from "@/components/showcase/sample-payslip";
import { Button } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { pageHref, PageLinks } from "@/components/ui/page-bar";
import { PapersNav } from "@/components/workspace/employee-sections";
import { employeeModules } from "@/config/modules";
import { DocumentList } from "@/features/documents/document-list";
import { getDocuments } from "@/features/documents/queries";
import { cycleOf } from "@/features/payslips/cycle";
import { getPayslips } from "@/features/payslips/queries";
import { formatDate } from "@/lib/format-date";
import { cutPage, pageFrom } from "@/lib/pages";
import { requireWorkspace } from "@/server/auth/session";

const { payslips } = employeeModules;

const SIZE = 10;

export const metadata: Metadata = { title: payslips.label };

export default async function PayslipsPage({ searchParams }: PageProps<"/app/employee/payslips">) {
  const { membership } = await requireWorkspace("employee");
  const { organisationId, organisationName } = membership;
  const pages = await searchParams;
  const [all, documents] = await Promise.all([
    getPayslips(organisationId),
    getDocuments(organisationId, { payslips: "only" }, pageFrom(pages.files), SIZE),
  ]);
  const own = cutPage(all, pageFrom(pages.page), SIZE);
  const linkTo = (name: "page" | "files", id: string, other: "page" | "files") => (to: number) =>
    pageHref(payslips.href, id, to, { name, keep: { [other]: pages[other]?.toString() } });
  const none = own.total === 0 && documents.total === 0;
  return (
    <>
      <PageHeading title={payslips.label}>
        From {organisationName}. Only you can open the ones listed here as yours.
      </PageHeading>
      <PapersNav />
      {none ? (
        <Card>
          <EmptyState icon={payslips.icon} title="No payslips yet">
            <p>
              You get one for every pay run, as soon as {organisationName} has checked that your
              payment arrived in full.
            </p>
          </EmptyState>
        </Card>
      ) : null}
      {own.total > 0 ? (
        <Card id="payslips">
          <CardHeader title="Your payslips" hint="Made from the approved payroll record" />
          <ul className="mt-2 divide-y border-t">
            {own.rows.map((slip) => (
              <li key={slip.id} className="flex items-center gap-1 pr-2 text-sm sm:pr-3">
                <Link
                  href={`/app/employee/payslips/${slip.id}`}
                  className="group flex min-w-0 flex-1 items-center gap-3 px-4 py-3.5 transition-colors hover:bg-muted/60 sm:px-5"
                >
                  <span className="flex size-10 shrink-0 items-center justify-center rounded-sm bg-accent-soft text-accent-text">
                    <ScrollText aria-hidden className="size-4" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block font-medium">{formatDate(slip.payDate)}</span>
                    <span className="block truncate text-xs text-muted-foreground">
                      {slip.name} · {cycleOf(slip)}
                    </span>
                  </span>
                  <ChevronRight
                    aria-hidden
                    className="size-4 text-muted-foreground transition-transform group-hover:translate-x-0.5"
                  />
                </Link>
                <Button asChild variant="ghost" size="icon">
                  <a
                    href={`${payslips.href}/${slip.id}/file`}
                    download
                    aria-label={`Download the payslip of ${formatDate(slip.payDate)}`}
                  >
                    <Download aria-hidden />
                  </a>
                </Button>
              </li>
            ))}
          </ul>
          <PageLinks
            {...own}
            size={SIZE}
            label="Pages of payslips"
            href={linkTo("page", "payslips", "files")}
          />
        </Card>
      ) : null}
      {documents.total > 0 ? (
        <Card id="files" className="mt-4">
          <CardHeader
            title={`Files from ${organisationName}`}
            hint="Payslips they made themselves and shared with you"
          />
          <div className="mt-2 border-t">
            <DocumentList
              organisationId={organisationId}
              documents={documents.rows.map((document) => ({ ...document, manages: false }))}
            />
          </div>
          <PageLinks
            {...documents}
            size={SIZE}
            label="Pages of files"
            href={linkTo("files", "files", "page")}
          />
        </Card>
      ) : null}
      {none ? (
        <section className="mt-10">
          <h2 className="mb-4 text-heading">What one looks like</h2>
          <SamplePayslip />
        </section>
      ) : null}
    </>
  );
}
