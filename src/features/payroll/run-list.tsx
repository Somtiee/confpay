import { ChevronRight } from "lucide-react";
import Link from "next/link";
import { type Column, DataTable } from "@/components/ui/data-table";
import { StatusBadge } from "@/components/ui/status-badge";
import { formatDate } from "@/lib/format-date";
import type { RunSummary } from "./queries";
import { kindLabel, runDisplay, type RunState } from "./runs";

export function RunStatusBadge({ run }: { run: RunState }) {
  const { label, tone, icon } = runDisplay(run);
  return (
    <StatusBadge tone={tone} icon={icon}>
      {label}
    </StatusBadge>
  );
}

const COLUMNS: Column<RunSummary>[] = [
  {
    id: "run",
    header: "Run",
    compact: "lead",
    cell: (run) => (
      <Link
        href={`/app/employer/payroll/${run.id}`}
        className="group inline-flex max-w-full flex-col rounded-xs"
      >
        <span className="font-medium break-words underline-offset-4 group-hover:underline">
          {run.name}
        </span>
        <span className="text-xs text-muted-foreground">
          {kindLabel(run.kind)}
          {run.late ? ", prepared late" : ""}
        </span>
      </Link>
    ),
  },
  { id: "date", header: "Pay date", compact: "detail", cell: (run) => formatDate(run.payDate) },
  { id: "people", header: "People", compact: "detail", cell: (run) => run.people },
  {
    id: "status",
    header: "Status",
    compact: "trail",
    cell: (run) => <RunStatusBadge run={run} />,
  },
  {
    id: "open",
    header: "Open",
    quietHeader: true,
    align: "end",
    compact: "hidden",
    cell: (run) => (
      <Link
        href={`/app/employer/payroll/${run.id}`}
        aria-label={`Open ${run.name}`}
        className="inline-flex size-9 items-center justify-center rounded-sm text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
      >
        <ChevronRight aria-hidden className="size-4" />
      </Link>
    ),
  },
];

export const RunList = ({ runs, caption }: { runs: readonly RunSummary[]; caption: string }) => (
  <DataTable caption={caption} columns={COLUMNS} rows={runs} rowKey={({ id }) => id} />
);
