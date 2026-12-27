"use client";

import { ArrowLeft, Check, Download, FileSpreadsheet, Trash2, Upload } from "lucide-react";
import { type DragEvent, useState } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { controlStyles } from "@/components/ui/field";
import { PageButtons, usePages } from "@/components/ui/paged-list";
import { downloadCsv } from "@/lib/csv";
import { formatTokenAmount } from "@/lib/token-amount";
import { cn } from "@/lib/utils";
import { type Line, readAllocation, totalOf } from "./allocation";
import {
  type AmountsFile,
  applyRows,
  checkRows,
  IMPORT_FIELDS,
  type ImportField,
  type ImportRow,
  type Mapping,
  mappingProblem,
  readFile,
  template,
  toRows,
} from "./import";
import type { Candidate } from "./queries";
import type { RunInput } from "./schema";

const ROWS = 10;
const MAX_BYTES = 1024 * 1024;
type Source = NonNullable<RunInput["source"]>;
type Opened = { file: AmountsFile; mapping: Mapping; name: string; hash: string };

const hashOf = async (bytes: ArrayBuffer) =>
  [...new Uint8Array(await crypto.subtle.digest("SHA-256", bytes))]
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");

/**
 * Amounts from a spreadsheet. The file is read and judged on this device; only the amounts that go
 * into the run are saved, with the file's name and fingerprint, so that an audit can tell which
 * file they came from.
 */
export function ImportPanel({
  people,
  lines,
  symbol,
  decimals,
  onUse,
  onClose,
}: {
  people: readonly Candidate[];
  lines: readonly Line[];
  symbol: string;
  decimals: number;
  onUse: (lines: Line[], source: Source) => void;
  onClose: () => void;
}) {
  const [problem, setProblem] = useState<string | null>(null);
  const [opened, setOpened] = useState<Opened | null>(null);
  const [rows, setRows] = useState<ImportRow[]>([]);

  const read = async (file: File) => {
    setOpened(null);
    if (file.size > MAX_BYTES) return setProblem("This file is too large. Use one of up to 1 MB.");
    const bytes = await file.arrayBuffer();
    let text: string;
    try {
      text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    } catch {
      return setProblem("This is not a CSV file we can read. In Excel, save it as CSV UTF-8.");
    }
    const result = readFile(text);
    if (!result.ok) return setProblem(result.message);
    setProblem(null);
    setOpened({ ...result, name: file.name, hash: await hashOf(bytes) });
    setRows(toRows(result.file, result.mapping, people));
  };
  const remap = (index: number, field: ImportField | null) => {
    const mapping = opened!.mapping.map((current, column) =>
      column === index ? field : current === field ? null : current,
    );
    setOpened({ ...opened!, mapping });
    setRows(toRows(opened!.file, mapping, people));
  };

  return (
    <section aria-label="Import amounts" className="space-y-5">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-heading">Amounts from a file</h2>
        <Button variant="ghost" size="sm" onClick={onClose}>
          <ArrowLeft aria-hidden /> Back to amounts
        </Button>
      </div>
      {problem ? (
        <Alert role="alert" variant="danger">
          {problem}
        </Alert>
      ) : null}
      {opened ? (
        <CheckRows
          opened={opened}
          rows={rows}
          people={people}
          symbol={symbol}
          decimals={decimals}
          onMap={remap}
          onRows={setRows}
          onAgain={read}
          onUse={() =>
            onUse(applyRows(lines, rows, people), {
              fileName: opened.name.slice(0, 200),
              fileHash: opened.hash,
              rowsRead: opened.file.rows.length,
              rowsUsed: rows.length,
            })
          }
        />
      ) : (
        <Drop
          onFile={read}
          onTemplate={() => downloadCsv("confpay-amounts.csv", template(people, symbol))}
        />
      )}
    </section>
  );
}

function Drop({ onFile, onTemplate }: { onFile: (file: File) => void; onTemplate: () => void }) {
  const [over, setOver] = useState(false);
  const drop = (event: DragEvent) => {
    event.preventDefault();
    setOver(false);
    const file = event.dataTransfer.files[0];
    if (file) onFile(file);
  };
  return (
    <>
      <label
        onDragOver={(event) => {
          event.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={drop}
        className={cn(
          "flex min-h-52 cursor-pointer flex-col items-center justify-center gap-3 rounded-lg border-2 border-dashed border-input/50 bg-subtle p-6 text-center transition-colors hover:border-accent has-focus-visible:border-accent",
          over && "border-accent bg-accent-soft",
        )}
      >
        <span className="flex size-12 items-center justify-center rounded-md border bg-raised shadow-raised">
          <Upload aria-hidden className="size-5" />
        </span>
        <span className="font-semibold">Choose a CSV file, or drop it here</span>
        <span className="text-sm text-muted-foreground">
          One row per person, with their name, staff number, email or wallet, and an amount.
        </span>
        <FileInput onFile={onFile} />
      </label>
      <Button variant="outline" onClick={onTemplate}>
        <Download aria-hidden /> Download a file with your people in it
      </Button>
    </>
  );
}

const FileInput = ({ onFile }: { onFile: (file: File) => void }) => (
  <input
    type="file"
    accept=".csv,text/csv"
    className="sr-only"
    onChange={(event) => {
      const file = event.target.files?.[0];
      // Choosing the same file again, after fixing it, has to count as a change.
      event.target.value = "";
      if (file) onFile(file);
    }}
  />
);

function CheckRows({
  opened: { file, mapping, name },
  rows,
  people,
  symbol,
  decimals,
  onMap,
  onRows,
  onAgain,
  onUse,
}: {
  opened: Opened;
  rows: readonly ImportRow[];
  people: readonly Candidate[];
  symbol: string;
  decimals: number;
  onMap: (index: number, field: ImportField | null) => void;
  onRows: (rows: ImportRow[]) => void;
  onAgain: (file: File) => void;
  onUse: () => void;
}) {
  const { shown, start, setPage, bar } = usePages(rows, ROWS);
  const incomplete = mappingProblem(mapping);
  const issues = checkRows(rows, people, { symbol, decimals });
  const wrongAt = issues.flatMap((own, at) =>
    own.some(({ level }) => level === "problem") ? [at] : [],
  );
  const bad = wrongAt.length;
  /** The next one that needs fixing on another page, going round. */
  const elsewhere = wrongAt.find((at) => at >= start + ROWS) ?? wrongAt.find((at) => at < start);
  const total = rows.reduce((sum, row) => {
    const read = readAllocation(row, decimals);
    return read.ok ? sum + totalOf(read.allocation) : sum;
  }, 0n);
  const nameOf = new Map(people.map((person) => [person.id, person.name]));
  const change = (index: number, changes: Partial<ImportRow>) =>
    onRows(rows.map((row, at) => (at === index ? { ...row, ...changes } : row)));

  return (
    <div className="space-y-5">
      <p className="flex items-center gap-2.5 text-sm">
        <FileSpreadsheet aria-hidden className="size-4 shrink-0 text-muted-foreground" />
        <span className="min-w-0 truncate font-medium">{name}</span>
        <span className="shrink-0 text-muted-foreground">
          {file.rows.length} {file.rows.length === 1 ? "row" : "rows"}
        </span>
      </p>

      <fieldset>
        <legend className="text-sm font-semibold">What each column holds</legend>
        <div className="mt-2 grid gap-2 sm:grid-cols-2">
          {file.titles.map((title, index) => (
            <label
              key={index}
              className="flex items-center justify-between gap-3 rounded-md border px-3.5 py-2 text-sm"
            >
              <span className="min-w-0">
                <span className="block truncate font-medium">{title || "No title"}</span>
                <span className="block truncate text-xs text-muted-foreground">
                  {file.rows[0]?.[index] || "Empty"}
                </span>
              </span>
              <select
                value={mapping[index] ?? ""}
                onChange={(event) =>
                  onMap(
                    index,
                    event.target.value === "" ? null : (event.target.value as ImportField),
                  )
                }
                className={cn(controlStyles, "h-10 w-38 shrink-0")}
              >
                <option value="">Not used</option>
                {IMPORT_FIELDS.map(({ value, label }) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
          ))}
        </div>
      </fieldset>

      {incomplete ? (
        <Alert>{incomplete}</Alert>
      ) : (
        <>
          <p role="status" className="text-sm">
            <span className="font-semibold">
              {bad > 0
                ? `${bad} of ${rows.length} need fixing. `
                : `${rows.length} ${rows.length === 1 ? "amount" : "amounts"} ready, ${formatTokenAmount(total, decimals)} ${symbol} in all. `}
            </span>
            <span className="text-muted-foreground">
              {bad > 0
                ? "Fix them here, take them out, or choose a corrected file. Nothing is used while one has a problem."
                : "People who are not in this file keep the amount they had."}
            </span>
          </p>
          {elsewhere !== undefined ? (
            <Button
              variant="outline"
              size="sm"
              onClick={() => setPage(Math.floor(elsewhere / ROWS) + 1)}
            >
              Go to a problem on another page
            </Button>
          ) : null}
          <div data-paged className="rounded-md border">
            <ul className="divide-y">
              {shown.map((row, position) => {
                const index = start + position;
                const own = issues[index]!;
                const wrong = own.some(({ level }) => level === "problem");
                const read = readAllocation(row, decimals);
                return (
                  <li key={row.number} className="space-y-2.5 p-3.5 text-sm">
                    <div className="flex items-start justify-between gap-3">
                      <span className="min-w-0">
                        <span className="block truncate font-medium">
                          {(row.workerId && nameOf.get(row.workerId)) || row.who || "Nobody"}
                        </span>
                        <span className="text-xs text-muted-foreground">
                          Row {row.number}
                          {row.note ? `, ${row.note}` : ""}
                        </span>
                      </span>
                      <span className="flex shrink-0 items-center gap-2">
                        {read.ok ? (
                          <span className="tabular-nums">
                            {formatTokenAmount(totalOf(read.allocation), decimals)}
                          </span>
                        ) : null}
                        {own.length === 0 ? (
                          <Check aria-label="Good to go" className="size-4 text-success" />
                        ) : null}
                        <Button
                          variant="ghost"
                          size="icon"
                          aria-label={`Take out row ${row.number}`}
                          disabled={rows.length === 1}
                          onClick={() => onRows(rows.filter((_, at) => at !== index))}
                        >
                          <Trash2 aria-hidden />
                        </Button>
                      </span>
                    </div>
                    {own.length > 0 ? (
                      <ul className="space-y-1">
                        {own.map(({ level, message }) => (
                          <li
                            key={message}
                            className={level === "problem" ? "text-danger" : "text-warning"}
                          >
                            {message}.
                          </li>
                        ))}
                      </ul>
                    ) : null}
                    {wrong ? (
                      <div className="grid gap-2 sm:grid-cols-3">
                        <select
                          aria-label={`Who row ${row.number} is for`}
                          value={row.workerId ?? ""}
                          onChange={(event) =>
                            // The file named someone else, so its wallet says nothing about them.
                            change(index, { workerId: event.target.value || null, wallet: "" })
                          }
                          className={cn(controlStyles, "h-10")}
                        >
                          <option value="">Choose a person</option>
                          {people.map((person) => (
                            <option key={person.id} value={person.id}>
                              {person.name}
                            </option>
                          ))}
                        </select>
                        <input
                          aria-label={`Amount in row ${row.number}`}
                          inputMode="decimal"
                          placeholder="Amount"
                          value={row.base}
                          onChange={(event) => change(index, { base: event.target.value })}
                          className={cn(controlStyles, "h-10 text-right tabular-nums")}
                        />
                        {row.bonus || row.adjustment ? (
                          <input
                            aria-label={`Reason in row ${row.number}`}
                            placeholder="Reason for the extra"
                            maxLength={200}
                            value={row.note}
                            onChange={(event) => change(index, { note: event.target.value })}
                            className={cn(controlStyles, "h-10")}
                          />
                        ) : null}
                        {row.asset && row.asset.toLowerCase() !== symbol.toLowerCase() ? (
                          <Button
                            variant="outline"
                            size="sm"
                            className="h-10"
                            onClick={() => change(index, { asset: symbol })}
                          >
                            Pay in {symbol} instead
                          </Button>
                        ) : null}
                      </div>
                    ) : null}
                  </li>
                );
              })}
            </ul>
            <PageButtons {...bar} label="Pages of rows" />
          </div>
        </>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2">
        <label className="inline-flex h-11 cursor-pointer items-center gap-2 rounded-md px-3 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground">
          <Upload aria-hidden className="size-4" /> Another file
          <FileInput onFile={onAgain} />
        </label>
        <Button variant="accent" disabled={incomplete !== null || bad > 0} onClick={onUse}>
          Use {rows.length === 1 ? "this amount" : `these ${rows.length} amounts`}
        </Button>
      </div>
    </div>
  );
}
