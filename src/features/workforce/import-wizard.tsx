"use client";

import {
  ArrowLeft,
  Check,
  CircleAlert,
  CircleCheck,
  Download,
  FileSpreadsheet,
  Trash2,
  Upload,
} from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import { type DragEvent, type ReactNode, useId, useRef, useState, useTransition } from "react";
import { payrollToken } from "@/blockchain/network";
import { settle } from "@/components/motion/transitions";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { type Column, DataTable } from "@/components/ui/data-table";
import { PageButtons, PagedList, usePages } from "@/components/ui/paged-list";
import { StatusBadge } from "@/components/ui/status-badge";
import { Switch } from "@/components/ui/switch";
import { Tabs } from "@/components/ui/tabs";
import { CopyLink } from "@/features/people/copy-link";
import { shortAddress } from "@/lib/address";
import { downloadCsv } from "@/lib/csv";
import { submitAction } from "@/lib/submit-action";
import { useHydrated } from "@/lib/use-hydrated";
import { cn } from "@/lib/utils";
import { type Added, addPeople, checkPeople } from "./actions";
import { CLASSIFICATIONS, FIELD_LABELS, labelOf, PAY_UNITS, type PersonToAdd } from "./fields";
import { type Issue, type ReadFile, readPeople, TEMPLATE } from "./import";

const STEPS = ["Choose a file", "Check the list", "Done"];
const MAX_BYTES = 1024 * 1024;

type Columns = Extract<ReadFile, { ok: true }>["columns"];
type Stage =
  | { step: 0 }
  | { step: 1; people: PersonToAdd[]; issues: Issue[]; columns: Columns }
  | { step: 2; added: Added[] };

/**
 * From a spreadsheet to invitations. The file is read here in the browser; the server checks every
 * row against who is already there, and the database adds all of them or none.
 */
export function ImportWizard({
  organisationId,
  emails,
}: {
  organisationId: string;
  /** Whether this person can have the invitations emailed as well. */
  emails: boolean;
}) {
  const [byEmail, setByEmail] = useState(emails);
  const [stage, setStage] = useState<Stage>({ step: 0 });
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, startTransition] = useTransition();

  const check = (people: PersonToAdd[], columns: Columns) =>
    startTransition(async () => {
      const result = await submitAction(checkPeople(organisationId, people));
      if (!result) return;
      setProblem(result.ok ? null : result.message);
      if (result.ok) setStage({ step: 1, people, columns, issues: result.data });
    });

  const read = async (file: File) => {
    if (file.size > MAX_BYTES) return setProblem("This file is too large. Use one of up to 1 MB.");
    const content = readPeople(await file.text());
    if (!content.ok) return setProblem(content.message);
    check(content.people, content.columns);
  };

  const add = (people: PersonToAdd[]) =>
    startTransition(async () => {
      const result = await submitAction(addPeople(organisationId, people, byEmail));
      if (!result) return;
      setProblem(result.ok ? null : result.message);
      if (result.ok) setStage({ step: 2, added: result.data });
    });

  return (
    <div>
      <ol className="flex gap-2 border-b p-4 text-sm sm:gap-6 sm:px-6">
        {STEPS.map((label, index) => (
          <li
            key={label}
            aria-current={index === stage.step ? "step" : undefined}
            className={cn(
              "flex items-center gap-2 text-muted-foreground",
              index === stage.step && "font-medium text-foreground",
            )}
          >
            <span
              className={cn(
                "flex size-6 items-center justify-center rounded-full border text-xs tabular-nums",
                index === stage.step && "border-accent bg-accent text-accent-foreground",
                index < stage.step && "border-transparent bg-success-soft text-success",
              )}
            >
              {index < stage.step ? <Check aria-hidden className="size-3.5" /> : index + 1}
            </span>
            <span className={cn(index !== stage.step && "max-sm:sr-only")}>{label}</span>
          </li>
        ))}
      </ol>
      {problem ? (
        <Alert role="alert" variant="danger" className="mx-4 mt-4 sm:mx-6">
          {problem}
        </Alert>
      ) : null}
      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={stage.step}
          initial={{ opacity: 0, x: 16 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: -16, transition: { duration: 0.12 } }}
          transition={settle}
        >
          {stage.step === 0 ? (
            <ChooseFile busy={busy} onFile={read} />
          ) : stage.step === 1 ? (
            <CheckList
              {...stage}
              busy={busy}
              byEmail={emails ? { on: byEmail, set: setByEmail } : null}
              onChange={(people) => check(people, stage.columns)}
              onAdd={() => add(stage.people)}
              onBack={() => {
                setProblem(null);
                setStage({ step: 0 });
              }}
            />
          ) : (
            <Finished added={stage.added} />
          )}
        </motion.div>
      </AnimatePresence>
    </div>
  );
}

function ChooseFile({ busy, onFile }: { busy: boolean; onFile: (file: File) => void }) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const ready = useHydrated();
  const drop = (event: DragEvent) => {
    event.preventDefault();
    setOver(false);
    const file = event.dataTransfer.files[0];
    if (file) onFile(file);
  };
  return (
    <div className="grid gap-6 p-4 sm:p-6 lg:grid-cols-[1.5fr_1fr]">
      <label
        htmlFor={id}
        onDragOver={(event) => {
          event.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={drop}
        className={cn(
          "flex min-h-64 cursor-pointer flex-col items-center justify-center gap-3 rounded-lg border-2 border-dashed border-input/50 bg-subtle p-6 text-center transition-colors hover:border-accent has-focus-visible:border-accent has-disabled:cursor-default",
          over && "border-accent bg-accent-soft",
        )}
      >
        <span className="flex size-12 items-center justify-center rounded-md border bg-raised shadow-raised">
          <Upload aria-hidden className="size-5" />
        </span>
        <span className="font-semibold">
          {busy ? "Checking your list…" : "Choose a CSV file, or drop it here"}
        </span>
        <span className="text-sm text-muted-foreground">
          Up to 500 people. In Excel or Google Sheets, save or download as CSV.
        </span>
        <input
          ref={input}
          id={id}
          type="file"
          accept=".csv,text/csv"
          disabled={!ready || busy}
          className="sr-only"
          onChange={(event) => {
            const file = event.target.files?.[0];
            // Choosing the same file again, after fixing it, has to count as a change.
            event.target.value = "";
            if (file) onFile(file);
          }}
        />
      </label>
      <div className="text-sm">
        <h2 className="font-sans font-semibold">What the file needs</h2>
        <ul className="mt-3 space-y-2 text-muted-foreground">
          <li>
            A first row with titles. <b className="font-medium text-foreground">Name</b>,{" "}
            <b className="font-medium text-foreground">Wallet</b> and{" "}
            <b className="font-medium text-foreground">Type</b> are needed.
          </li>
          <li>One person per row, each with their own wallet address.</li>
          <li>Dates as 2026-01-31, and pay in {payrollToken.symbol}.</li>
        </ul>
        <Button
          variant="outline"
          className="mt-5"
          disabled={!ready}
          onClick={() => downloadCsv("confpay-people.csv", TEMPLATE)}
        >
          <Download aria-hidden /> Download a template
        </Button>
        <p className="mt-5 text-muted-foreground">
          You see everything before anything is saved. Nobody is told until you pass on their
          invitation.
        </p>
      </div>
    </div>
  );
}

type Listed = { person: PersonToAdd; row: number; issues: Issue[] };

function CheckList({
  people,
  issues,
  columns,
  busy,
  byEmail,
  onChange,
  onAdd,
  onBack,
}: {
  people: PersonToAdd[];
  issues: Issue[];
  columns: Columns;
  busy: boolean;
  byEmail: { on: boolean; set: (on: boolean) => void } | null;
  onChange: (people: PersonToAdd[]) => void;
  onAdd: () => void;
  onBack: () => void;
}) {
  const list = people.map((person, row): Listed => ({
    person,
    row,
    issues: issues.filter((issue) => issue.row === row),
  }));
  const bad = list.filter((entry) => entry.issues.length > 0);
  const [only, setOnly] = useState<"all" | "bad">(bad.length > 0 ? "bad" : "all");
  const shown = only === "bad" && bad.length > 0 ? bad : list;
  const { shown: visible, setPage, bar } = usePages(shown, 20);
  const withEmail = people.filter(({ contactEmail }) => contactEmail).length;
  const ignored = columns.filter(({ field }) => field === null);

  const report = () =>
    downloadCsv("confpay-problems.csv", [
      ["Person", "Name", "Column", "Value", "Problem"],
      ...issues.map(({ row, field, message }) => [
        String(row + 1),
        people[row]!.fullName,
        FIELD_LABELS[field],
        people[row]![field],
        message,
      ]),
    ]);
  const tableColumns: Column<Listed>[] = [
    {
      id: "row",
      header: "Person",
      compact: "lead",
      cell: ({ person, row }) => (
        <span className="flex min-w-0 items-baseline gap-2.5">
          <span className="text-xs text-muted-foreground tabular-nums">{row + 1}</span>
          <span className="min-w-0">
            <span className="block font-medium break-words">{person.fullName || "No name"}</span>
            <span className="block font-mono text-xs break-all text-muted-foreground">
              {person.wallet.length === 42 ? shortAddress(person.wallet) : person.wallet || "None"}
            </span>
          </span>
        </span>
      ),
    },
    {
      id: "work",
      header: "Work",
      compact: "detail",
      cell: ({ person }) => (
        <span>
          {labelOf(CLASSIFICATIONS, person.classification) ?? (person.classification || "No type")}
          <span className="block text-xs text-muted-foreground">
            {[person.jobTitle, person.department].filter(Boolean).join(", ")}
          </span>
        </span>
      ),
    },
    {
      id: "pay",
      header: "Agreed pay",
      compact: "detail",
      cell: ({ person }) =>
        person.payAmount ? (
          <span className="tabular-nums">
            {person.payAmount}
            <span className="block text-xs text-muted-foreground">
              {labelOf(PAY_UNITS, person.payUnit) ?? person.payUnit}
            </span>
          </span>
        ) : (
          <span className="text-muted-foreground">None</span>
        ),
    },
    {
      id: "issues",
      header: "Check",
      compact: "detail",
      cell: ({ issues: own }) =>
        own.length === 0 ? (
          <StatusBadge tone="success">Good to go</StatusBadge>
        ) : (
          <ul className="space-y-1 text-danger">
            {own.map(({ field, message }) => (
              <li key={`${field}${message}`}>
                <span className="font-medium">{FIELD_LABELS[field]}:</span> {message}
              </li>
            ))}
          </ul>
        ),
    },
    {
      id: "remove",
      header: "Leave out",
      quietHeader: true,
      align: "end",
      compact: "trail",
      cell: ({ person, row }) => (
        <Button
          variant="ghost"
          size="icon"
          disabled={busy || people.length === 1}
          aria-label={`Leave out ${person.fullName || `person ${row + 1}`}`}
          onClick={() => onChange(people.filter((_, index) => index !== row))}
        >
          <Trash2 aria-hidden />
        </Button>
      ),
    },
  ];

  return (
    <div>
      <div className="flex flex-wrap items-center gap-4 p-4 sm:p-6">
        <div role="status" className="flex min-w-0 flex-1 basis-64 items-start gap-3">
          {bad.length > 0 ? (
            <CircleAlert aria-hidden className="mt-0.5 size-5 shrink-0 text-danger" />
          ) : (
            <CircleCheck aria-hidden className="mt-0.5 size-5 shrink-0 text-success" />
          )}
          <div>
            <p className="font-semibold">
              {bad.length > 0
                ? `${bad.length} of ${people.length} need fixing`
                : `${people.length} ${people.length === 1 ? "person is" : "people are"} ready to add`}
            </p>
            <p className="text-sm text-muted-foreground">
              {bad.length > 0
                ? "Fix them in your file and choose it again, or leave them out. Nothing is added while one has a problem."
                : "Each gets an invitation that only their own wallet can accept."}
            </p>
          </div>
        </div>
        {bad.length > 0 ? (
          <Tabs
            label="Which people to show"
            value={only}
            onValueChange={(next) => {
              setOnly(next);
              setPage(1);
            }}
            tabs={[
              { value: "bad", label: `Problems ${bad.length}` },
              { value: "all", label: `Everyone ${people.length}` },
            ]}
          />
        ) : null}
      </div>
      {byEmail && bad.length === 0 && withEmail > 0 ? (
        <div className="mx-4 mb-4 rounded-md bg-subtle p-4 sm:mx-6">
          <Switch
            label="Email them their invitation"
            hint={`${withEmail} of ${people.length} ${withEmail === 1 ? "has" : "have"} an address in this file. Each gets their own email, 200 in a day at most.`}
            checked={byEmail.on}
            onCheckedChange={byEmail.set}
          />
        </div>
      ) : null}
      {ignored.length > 0 ? (
        <Alert className="mx-4 mb-4 sm:mx-6">
          Not imported, because CONFPAY has no place for it:{" "}
          {ignored.map(({ title }) => title || "a column without a title").join(", ")}.
        </Alert>
      ) : null}
      <div data-paged className={cn("border-t transition-opacity", busy && "opacity-55")}>
        <DataTable
          caption="People in this file"
          columns={tableColumns}
          rows={visible}
          rowKey={({ row }) => String(row)}
        />
        <PageButtons {...bar} label="Pages of people" />
      </div>
      <div className="sticky bottom-[calc(4.75rem+env(safe-area-inset-bottom))] flex flex-wrap justify-between gap-2 rounded-b-lg border-t bg-surface p-4 sm:px-6 lg:bottom-0">
        <Button variant="ghost" onClick={onBack} disabled={busy}>
          <ArrowLeft aria-hidden /> Another file
        </Button>
        {bad.length > 0 ? (
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={report}>
              <Download aria-hidden /> Problems as a file
            </Button>
            <Button
              disabled={busy || bad.length === people.length}
              onClick={() => {
                setOnly("all");
                onChange(list.filter((entry) => entry.issues.length === 0).map((e) => e.person));
              }}
            >
              {busy ? "Checking…" : `Leave out ${bad.length}`}
            </Button>
          </div>
        ) : (
          <Button variant="accent" disabled={busy} onClick={onAdd}>
            {busy ? "Adding…" : `Add ${people.length} ${people.length === 1 ? "person" : "people"}`}
          </Button>
        )}
      </div>
    </div>
  );
}

function Finished({ added }: { added: readonly Added[] }): ReactNode {
  const emailed = added.filter(({ email }) => email && !email.problem).length;
  const unsent = added.filter(({ email }) => email?.problem);
  return (
    <div className="p-4 sm:p-6">
      <div role="status" className="flex items-start gap-4">
        <motion.span
          initial={{ scale: 0.6, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={settle}
          className="flex size-11 shrink-0 items-center justify-center rounded-full bg-success-soft text-success"
        >
          <Check aria-hidden className="size-5" />
        </motion.span>
        <div>
          <p className="text-heading">
            {added.length} {added.length === 1 ? "person" : "people"} added
          </p>
          <p className="mt-1 text-sm text-muted-foreground">
            Send each of them their own link. It works for 7 days, once, and only with the wallet
            beside it. They also see it when they sign in to CONFPAY with that wallet.
          </p>
        </div>
      </div>
      {emailed > 0 ? (
        <Alert variant="success" className="mt-5">
          {emailed} {emailed === 1 ? "invitation is" : "invitations are"} on the way by email.
        </Alert>
      ) : null}
      {unsent.length > 0 ? (
        <Alert variant="danger" className="mt-3">
          {unsent.length} {unsent.length === 1 ? "was" : "were"} not emailed.{" "}
          {[...new Set(unsent.map(({ email }) => email!.problem))].join(" ")} They are marked below.
        </Alert>
      ) : null}
      <div className="mt-5 flex flex-wrap gap-2">
        <Button
          variant="accent"
          onClick={() =>
            downloadCsv("confpay-invitations.csv", [
              ["Name", "Wallet", "Invitation"],
              ...added.map(({ name, wallet, link }) => [name, wallet, link]),
            ])
          }
        >
          <FileSpreadsheet aria-hidden /> Download all links
        </Button>
        <Button asChild variant="outline">
          <Link href="/app/employer/workforce">Open the workforce</Link>
        </Button>
      </div>
      <PagedList className="mt-6 divide-y border-t">
        {added.map(({ name, wallet, link, email }) => (
          <li key={wallet} className="flex items-center justify-between gap-3 py-3 text-sm">
            <span className="min-w-0">
              <span className="block truncate font-medium">{name}</span>
              <span className="font-mono text-xs text-muted-foreground">
                {shortAddress(wallet)}
              </span>
              {email ? (
                <span className="block truncate text-xs text-muted-foreground">
                  {email.problem ? "Not emailed" : `Emailed to ${email.to}`}
                </span>
              ) : null}
            </span>
            <CopyLink link={link} variant="ghost" size="sm" aria-label={`Copy link for ${name}`} />
          </li>
        ))}
      </PagedList>
    </div>
  );
}
