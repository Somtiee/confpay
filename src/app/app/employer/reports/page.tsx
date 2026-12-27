import { CalendarCheck, Coins, Users } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { payrollToken } from "@/blockchain/network";
import { PageHeading } from "@/components/page-heading";
import { FinancialMetricCard } from "@/components/product/financial-metric-card";
import { PayrollActivityChart } from "@/components/product/payroll-activity-chart";
import { SampleFrame } from "@/components/product/sample-frame";
import { SAMPLE_TOKEN, samplePayrollHistory } from "@/components/showcase/sample-data";
import { Card, CardHeader } from "@/components/ui/card";
import { type Column, DataTable } from "@/components/ui/data-table";
import { EmptyState } from "@/components/ui/empty-state";
import { pageHref, PageLinks } from "@/components/ui/page-bar";
import { employerModules } from "@/config/modules";
import { getPaidRuns, type PaidRun } from "@/features/payroll/queries";
import { byDepartment, byMonth, forChart } from "@/features/payroll/report";
import { ReportDownload } from "@/features/payroll/report-download";
import { kindLabel } from "@/features/payroll/runs";
import { formatDate } from "@/lib/format-date";
import { cutPage, pageFrom } from "@/lib/pages";
import { formatTokenAmount } from "@/lib/token-amount";
import { requireWorkspace } from "@/server/auth/session";

const { reports } = employerModules;
const { symbol, decimals } = payrollToken;
const SIZE = 10;
const money = (amount: bigint) => formatTokenAmount(amount, decimals);

export const metadata: Metadata = { title: reports.label };

const COLUMNS: Column<PaidRun>[] = [
  {
    id: "run",
    header: "Run",
    compact: "lead",
    cell: (run) => (
      <Link
        href={`/app/employer/payroll/${run.id}`}
        className="font-medium underline-offset-4 hover:underline"
      >
        {run.name}
        <span className="block text-xs font-normal text-muted-foreground">
          {kindLabel(run.kind)}
        </span>
      </Link>
    ),
  },
  { id: "date", header: "Pay date", compact: "detail", cell: (run) => formatDate(run.payDate) },
  {
    id: "people",
    header: "Paid",
    compact: "detail",
    cell: (run) => (run.unpaid > 0 ? `${run.paid}, ${run.unpaid} still open` : run.paid),
  },
  {
    id: "employees",
    header: "Employees",
    align: "end",
    compact: "detail",
    cell: (run) => <span className="tabular-nums">{money(run.employees)}</span>,
  },
  {
    id: "contractors",
    header: "Contractors",
    align: "end",
    compact: "detail",
    cell: (run) => <span className="tabular-nums">{money(run.contractors)}</span>,
  },
  {
    id: "total",
    header: "Total",
    align: "end",
    compact: "trail",
    cell: (run) => (
      <span className="font-medium tabular-nums">{money(run.employees + run.contractors)}</span>
    ),
  },
];

export default async function ReportsPage({ searchParams }: PageProps<"/app/employer/reports">) {
  const { membership } = await requireWorkspace("employer");
  const runs = await getPaidRuns(membership.organisationId);

  if (runs.length === 0) {
    return (
      <>
        <PageHeading title={reports.label}>What payroll costs over time.</PageHeading>
        <Card>
          <EmptyState icon={reports.icon} title="Nothing to report yet">
            <p>Reports are drawn from pay runs that have been paid, and there are none.</p>
          </EmptyState>
        </Card>
        <section className="mt-10">
          <h2 className="mb-4 text-heading">What you will see here</h2>
          <SampleFrame
            title="Sample Studio, July to December"
            note="Invented figures"
            className="p-5 sm:p-7"
          >
            <PayrollActivityChart {...samplePayrollHistory} symbol={SAMPLE_TOKEN.symbol} />
          </SampleFrame>
        </section>
      </>
    );
  }

  const total = runs.reduce((sum, run) => sum + run.employees + run.contractors, 0n);
  const contracted = runs.reduce((sum, run) => sum + run.contractors, 0n);
  const payments = runs.reduce((sum, run) => sum + run.paid, 0);
  const departments = byDepartment(runs);
  const largest = departments[0]!.amount;
  const newest = [...runs].reverse();
  const listed = cutPage(newest, pageFrom((await searchParams).page), SIZE);

  return (
    <>
      <PageHeading
        title={reports.label}
        action={
          <ReportDownload
            rows={[
              ["Run", "Kind", "Pay date", "People paid", "Employees", "Contractors", "Asset"],
              ...newest.map((run) => [
                run.name,
                kindLabel(run.kind),
                run.payDate,
                String(run.paid),
                money(run.employees).replaceAll(",", ""),
                money(run.contractors).replaceAll(",", ""),
                symbol,
              ]),
            ]}
          />
        }
      >
        What payroll has cost, from payments the treasury has checked.
      </PageHeading>
      <div className="grid gap-3 sm:grid-cols-3 sm:gap-4">
        <FinancialMetricCard
          index={0}
          icon={Coins}
          label="Paid in runs"
          value={
            <span className="text-2xl tabular-nums">
              {money(total)} <span className="text-sm text-muted-foreground">{symbol}</span>
            </span>
          }
          note={runs.length === 1 ? "In one run" : `In the last ${runs.length} runs`}
        />
        <FinancialMetricCard
          index={1}
          icon={Users}
          label="Contractors"
          value={
            <span className="text-2xl tabular-nums">
              {Math.round(Number((contracted * 1000n) / total) / 10)}%
            </span>
          }
          note="Of what was paid"
          share={Number((contracted * 1000n) / total) / 1000}
        />
        <FinancialMetricCard
          index={2}
          icon={CalendarCheck}
          label="Payments"
          value={payments}
          note="One transaction each"
        />
      </div>
      <div className="mt-4 grid gap-4 xl:grid-cols-[1.65fr_1fr]">
        <Card className="min-h-80 p-5">
          <PayrollActivityChart {...forChart(byMonth(runs), decimals)} symbol={symbol} />
        </Card>
        <Card>
          <CardHeader title="By department" hint={`In ${symbol}`} />
          <ul className="space-y-4 px-5 pt-3 pb-6 text-sm">
            {departments.map(({ name, amount }) => (
              <li key={name ?? ""}>
                <span className="flex justify-between gap-3">
                  <span className="truncate">{name ?? "No department"}</span>
                  <span className="tabular-nums">{money(amount)}</span>
                </span>
                <span aria-hidden className="mt-1.5 block h-2 rounded-xs bg-muted">
                  <span
                    className="block h-full rounded-xs bg-chart-1"
                    style={{ width: `${Number((amount * 1000n) / largest) / 10}%` }}
                  />
                </span>
              </li>
            ))}
          </ul>
        </Card>
      </div>
      <Card id="runs" className="mt-4 overflow-hidden">
        <CardHeader title="Runs" />
        <div className="mt-2 border-t">
          <DataTable
            caption="Runs that have been paid"
            columns={COLUMNS}
            rows={listed.rows}
            rowKey={({ id }) => id}
          />
        </div>
        <PageLinks {...listed} size={SIZE} href={(to) => pageHref(reports.href, "runs", to)} />
      </Card>
      <p className="mt-4 text-sm text-muted-foreground">
        These are your payroll team&apos;s own records. On the blockchain the amounts are encrypted.
        Single payments made outside a run are under Transactions.
      </p>
    </>
  );
}
