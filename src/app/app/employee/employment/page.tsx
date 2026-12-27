import { Hourglass, ShieldCheck } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { AnimatedCard } from "@/components/motion/animated-card";
import { PageHeading } from "@/components/page-heading";
import { Button } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { PagedList } from "@/components/ui/paged-list";
import { StatusBadge } from "@/components/ui/status-badge";
import { employeeModules } from "@/config/modules";
import { ROLE_DETAILS } from "@/features/access/roles";
import { PAY_FREQUENCIES } from "@/features/organisation/schema";
import { getPayoutHistory, getPayoutWallet } from "@/features/wallets/queries";
import { EMPLOYMENT_BASES, labelOf } from "@/features/workforce/fields";
import { getOwnEmployment } from "@/features/workforce/queries";
import { shortAddress } from "@/lib/address";
import { formatDate } from "@/lib/format-date";
import { requireWorkspace } from "@/server/auth/session";

const { employment, wallet: walletPage } = employeeModules;

export const metadata: Metadata = { title: employment.label };

const STATUS = {
  active: { label: "Active", tone: "success" },
  suspended: { label: "Pay suspended", tone: "warning" },
  ended: { label: "Ended", tone: "neutral" },
  invited: { label: "Invited", tone: "neutral" },
} as const;

export default async function EmploymentPage() {
  const { session, membership } = await requireWorkspace("employee");
  const { organisationId, organisationName } = membership;
  const [record, wallet, history] = await Promise.all([
    getOwnEmployment(organisationId),
    getPayoutWallet(session.userId),
    getPayoutHistory(session.userId),
  ]);
  if (!record) {
    return (
      <>
        <PageHeading title={employment.label} />
        <Card>
          <EmptyState icon={employment.icon} title="Nothing on record">
            <p>{organisationName} has not recorded your employment yet.</p>
          </EmptyState>
        </Card>
      </>
    );
  }
  const status = STATUS[record.status];
  const facts = [
    ["Employer", organisationName],
    ["You work as", ROLE_DETAILS[record.classification].label],
    ["Job title", record.job_title],
    ["Department", record.department],
    ["Employment basis", labelOf(EMPLOYMENT_BASES, record.employment_basis)],
    ["Start date", record.start_date && formatDate(record.start_date)],
    ...(record.end_date ? [["Last day", formatDate(record.end_date)]] : []),
    ["Staff number", record.staff_number],
    ["Pay cycle", labelOf(PAY_FREQUENCIES, record.pay_frequency)],
  ] as const;
  const earlier = history.filter(({ until }) => until !== null);

  return (
    <>
      <PageHeading title={employment.label}>
        What {organisationName} has on record. Ask them to correct anything that is wrong.
      </PageHeading>
      <div className="grid items-start gap-4 lg:grid-cols-[1.35fr_1fr]">
        <AnimatedCard index={0}>
          <CardHeader
            title="Your work"
            action={<StatusBadge tone={status.tone}>{status.label}</StatusBadge>}
          />
          <dl className="mt-2 divide-y border-t text-sm">
            {facts.map(([term, detail]) => (
              <div key={term} className="flex justify-between gap-4 px-5 py-3">
                <dt className="shrink-0 text-muted-foreground">{term}</dt>
                <dd className="min-w-0 text-right break-words">
                  {detail ?? <span className="text-muted-foreground">Not recorded</span>}
                </dd>
              </div>
            ))}
          </dl>
        </AnimatedCard>
        <AnimatedCard index={1}>
          <CardHeader title="Where you are paid" />
          <div className="px-5 pt-3 pb-5 text-sm">
            {wallet ? (
              <>
                <p className="font-mono text-xs break-all">{wallet}</p>
                <div className="mt-3">
                  {record.payout_approved ? (
                    <StatusBadge tone="success" icon={ShieldCheck}>
                      Ready to be paid
                    </StatusBadge>
                  ) : (
                    <>
                      <StatusBadge tone="warning" icon={Hourglass}>
                        Waiting for approval
                      </StatusBadge>
                      <p className="mt-2 text-muted-foreground">
                        {organisationName} checks a new wallet with you before paying to it.
                      </p>
                    </>
                  )}
                </div>
              </>
            ) : (
              <p className="text-muted-foreground">You cannot be paid until you choose a wallet.</p>
            )}
            <Button asChild variant="outline" className="mt-5 w-full">
              <Link href={walletPage.href}>{wallet ? "Change wallet" : "Choose a wallet"}</Link>
            </Button>
            {earlier.length > 0 ? (
              <details className="mt-4 border-t pt-3">
                <summary className="cursor-pointer text-muted-foreground">
                  Earlier wallets ({earlier.length})
                </summary>
                <PagedList
                  size={5}
                  barClassName="mt-2 border-t-0 px-0 sm:px-0"
                  className="mt-2 space-y-1.5"
                >
                  {earlier.map(({ id, address, from, until }) => (
                    <li key={id} className="flex flex-wrap justify-between gap-x-3">
                      <span className="font-mono text-xs" title={address}>
                        {shortAddress(address)}
                      </span>
                      <span className="text-xs text-muted-foreground">
                        {formatDate(from)} to {formatDate(until!)}
                      </span>
                    </li>
                  ))}
                </PagedList>
              </details>
            ) : null}
          </div>
        </AnimatedCard>
      </div>
    </>
  );
}
