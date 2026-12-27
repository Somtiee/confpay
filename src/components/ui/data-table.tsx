import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export type Column<Row> = {
  id: string;
  header: string;
  /** For a column of buttons: its header is read out, not shown. */
  quietHeader?: true;
  cell: (row: Row) => ReactNode;
  align?: "end";
  /**
   * Where the value goes when there is no room for columns: leading the item, opposite the lead,
   * or as a labelled detail line. Hidden columns must not hold anything people need.
   */
  compact: "lead" | "trail" | "detail" | "hidden";
};

/**
 * A table that becomes a list when its container is narrow. It answers to its container, not the
 * screen, so it also works in a side panel.
 */
export function DataTable<Row>({
  caption,
  columns,
  rows,
  rowKey,
  empty,
}: {
  caption: string;
  columns: readonly Column<Row>[];
  rows: readonly Row[];
  rowKey: (row: Row) => string;
  empty?: ReactNode;
}) {
  if (rows.length === 0 && empty) return empty;

  const compact = (place: Column<Row>["compact"]) => columns.filter((c) => c.compact === place);

  return (
    <div className="@container">
      <table className="hidden w-full text-left text-sm @xl:table">
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr className="border-b text-xs text-muted-foreground">
            {columns.map((column) => (
              <th
                key={column.id}
                scope="col"
                className={cn("px-4 py-3 font-medium", column.align === "end" && "text-right")}
              >
                {column.quietHeader ? (
                  <span className="sr-only">{column.header}</span>
                ) : (
                  column.header
                )}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y">
          {rows.map((row) => (
            <tr key={rowKey(row)} className="transition-colors hover:bg-muted/50">
              {columns.map((column) => (
                <td
                  key={column.id}
                  className={cn("px-4 py-3", column.align === "end" && "text-right")}
                >
                  {column.cell(row)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      <ul aria-label={caption} className="divide-y text-sm @xl:hidden">
        {rows.map((row) => (
          <li key={rowKey(row)} className="space-y-2 px-4 py-3.5">
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                {compact("lead").map((c) => (
                  <div key={c.id}>{c.cell(row)}</div>
                ))}
              </div>
              <div className="flex shrink-0 flex-col items-end gap-1.5">
                {compact("trail").map((c) => (
                  <div key={c.id}>{c.cell(row)}</div>
                ))}
              </div>
            </div>
            {compact("detail").length > 0 ? (
              <dl className="space-y-1">
                {compact("detail").map((c) => (
                  <div key={c.id} className="flex justify-between gap-3">
                    <dt className="shrink-0 text-muted-foreground">{c.header}</dt>
                    <dd className="text-right">{c.cell(row)}</dd>
                  </div>
                ))}
              </dl>
            ) : null}
          </li>
        ))}
      </ul>
    </div>
  );
}
