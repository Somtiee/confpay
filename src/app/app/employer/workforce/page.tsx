import { FileUp, UserPlus } from "lucide-react";
import type { Metadata, Route } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { PageHeading } from "@/components/page-heading";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { employerModules } from "@/config/modules";
import { runsWorkforce } from "@/features/access/roles";
import { CopilotHints } from "@/features/copilot/copilot-hints";
import { WorkforceAnalytics } from "@/features/workforce/analytics";
import { DirectoryView } from "@/features/workforce/directory-view";
import { filterSchema, toQuery } from "@/features/workforce/filters";
import { getDirectory, getWorkforceSummary } from "@/features/workforce/queries";
import { WorkforceNav } from "@/features/workforce/workforce-nav";
import { requireWorkspace } from "@/server/auth/session";

const { workforce } = employerModules;

export const metadata: Metadata = { title: workforce.label };

export default async function WorkforcePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { membership } = await requireWorkspace("employer");
  const { organisationId, role } = membership;
  const filters = filterSchema.parse(await searchParams);
  const [summary, { workers, total, pastEnd }] = await Promise.all([
    getWorkforceSummary(organisationId),
    getDirectory(organisationId, filters),
  ]);
  if (pastEnd) redirect(`${workforce.href}${toQuery({ ...filters, page: 1 })}` as Route);

  const actions = runsWorkforce(role) ? (
    <div className="flex flex-wrap gap-2">
      <Button asChild variant="outline">
        <Link href="/app/employer/workforce/import">
          <FileUp aria-hidden /> Import a list
        </Link>
      </Button>
      <Button asChild variant="accent">
        <Link href="/app/employer/workforce/new">
          <UserPlus aria-hidden /> Invite someone to pay
        </Link>
      </Button>
    </div>
  ) : null;
  const empty = summary.everyone === 0;

  return (
    <>
      <PageHeading title={workforce.label} action={empty ? null : actions}>
        The employees and contractors you pay.
      </PageHeading>
      <WorkforceNav waiting={summary.invited} />
      {empty ? null : <CopilotHints tasks={["profiles", "wallets", "duplicates", "recent"]} />}
      {empty ? (
        <Card>
          <EmptyState icon={workforce.icon} title="Nobody here yet" action={actions}>
            <p>
              Invite people by wallet address, one at a time or from a spreadsheet. Only that wallet
              can accept.
            </p>
          </EmptyState>
        </Card>
      ) : (
        <>
          <WorkforceAnalytics summary={summary} />
          <Card>
            <DirectoryView
              // Another organisation is another list, with a search of its own.
              key={organisationId}
              filters={filters}
              total={total}
              departments={summary.departments.flatMap(({ name }) => name ?? []).sort()}
              entries={workers.map((worker) => ({
                id: worker.id,
                name: worker.name,
                detail: worker.detail,
                kind: worker.classification,
                wallet: worker.wallet,
                email: worker.email,
                state: worker.payState,
                href: `${workforce.href}/${worker.id}` as Route,
              }))}
            />
          </Card>
        </>
      )}
    </>
  );
}
