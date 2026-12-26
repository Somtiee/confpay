"use client";

import { Check, Copy, Download, LayoutGrid, List, UsersRound, X } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import type { Route } from "next";
import Link from "next/link";
import { type ReactNode, useState, ViewTransition } from "react";
import { glide } from "@/components/motion/transitions";
import { Avatar } from "@/components/product/person";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { StatusBadge } from "@/components/ui/status-badge";
import { downloadCsv } from "@/lib/csv";
import { cn } from "@/lib/utils";
import type { PayState } from "@/server/supabase/database.types";
import { PAY_STATES } from "./pay-state";

export type DirectoryEntry = {
  id: string;
  name: string;
  /** What they do, or the wallet they joined with. */
  detail: string;
  kind: "employee" | "contractor";
  wallet: string | null;
  email: string | null;
  state: PayState;
  href?: Route;
};

const KIND = { employee: "Employee", contractor: "Contractor" };

/** People as cards or rows: open them, or act on several at once. The caller decides who is in it. */
export function WorkforceDirectory({
  entries,
  filters,
  empty,
  busy = false,
}: {
  entries: readonly DirectoryEntry[];
  /** Controls that change who is shown. */
  filters: ReactNode;
  /** Shown in place of the list when nobody is left. */
  empty?: ReactNode;
  /** The next list is on its way. */
  busy?: boolean;
}) {
  const [layout, setLayout] = useState<"cards" | "list">("cards");
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
  const toggle = (id: string) => {
    const next = new Set(selected);
    if (!next.delete(id)) next.add(id);
    setSelected(next);
  };

  return (
    <div>
      <div className="flex items-end gap-2 border-b p-4 sm:p-5">
        <div className="min-w-0 flex-1">{filters}</div>
        <Button
          variant="outline"
          size="icon"
          className="max-sm:hidden"
          aria-label={layout === "cards" ? "Show as a list" : "Show as cards"}
          onClick={() => setLayout(layout === "cards" ? "list" : "cards")}
        >
          {layout === "cards" ? <List aria-hidden /> : <LayoutGrid aria-hidden />}
        </Button>
      </div>

      <ul
        aria-busy={busy}
        className={cn(
          "transition-opacity duration-200 aria-busy:opacity-55",
          layout === "cards" ? "grid gap-3 p-4 sm:grid-cols-2 sm:p-5 xl:grid-cols-3" : "divide-y",
        )}
      >
        <AnimatePresence initial={false} mode="popLayout">
          {entries.map((entry) => (
            <motion.li
              key={entry.id}
              layout
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.96, transition: { duration: 0.12 } }}
              transition={glide}
              className={cn(
                "group relative transition-[border-color,box-shadow,background-color] duration-200",
                layout === "cards"
                  ? "flex flex-col gap-4 rounded-md border bg-surface p-4 shadow-card hover:border-input/60 hover:shadow-raised"
                  : "flex flex-wrap items-center gap-x-4 gap-y-3 px-4 py-3.5 hover:bg-muted/50 sm:px-5",
                selected.has(entry.id) && "border-accent bg-accent-soft/60 hover:border-accent",
              )}
            >
              <Entry
                entry={entry}
                stacked={layout === "cards"}
                selected={selected.has(entry.id)}
                onToggle={() => toggle(entry.id)}
              />
            </motion.li>
          ))}
        </AnimatePresence>
      </ul>
      {entries.length === 0
        ? (empty ?? (
            <EmptyState compact icon={UsersRound} title="Nobody matches">
              <p>Try another name, or show everyone.</p>
            </EmptyState>
          ))
        : null}

      <BulkActions
        entries={entries.filter(({ id }) => selected.has(id))}
        onClear={() => setSelected(new Set())}
      />
    </div>
  );
}

function Entry({
  entry: { id, name, detail, kind, state, href },
  stacked,
  selected,
  onToggle,
}: {
  entry: DirectoryEntry;
  stacked: boolean;
  selected: boolean;
  onToggle: () => void;
}) {
  const { label, tone, icon } = PAY_STATES[state];
  const picture = <Avatar name={name} size="md" />;
  return (
    <>
      <div className={cn("flex min-w-0 items-center gap-3.5", !stacked && "flex-1 basis-48")}>
        {href ? (
          <ViewTransition name={`person-${id}`} share="morph" default="none">
            {picture}
          </ViewTransition>
        ) : (
          picture
        )}
        <div className="min-w-0 flex-1 text-sm">
          <p className="truncate font-semibold">
            {href ? (
              // The whole card opens the person. The controls sit above this link.
              <Link href={href} className="after:absolute after:inset-0 after:rounded-md">
                {name}
              </Link>
            ) : (
              name
            )}
          </p>
          <p className="truncate text-xs text-muted-foreground">{detail}</p>
        </div>
        {stacked ? <Pick name={name} selected={selected} onToggle={onToggle} /> : null}
      </div>
      <div
        className={cn(
          "flex flex-wrap items-center gap-2",
          stacked && "mt-auto min-h-9 justify-between border-t pt-3",
        )}
      >
        <span className="flex flex-wrap items-center gap-2">
          <StatusBadge tone={tone} icon={icon}>
            {label}
          </StatusBadge>
          <span className="text-xs text-muted-foreground">{KIND[kind]}</span>
        </span>
        {stacked ? null : <Pick name={name} selected={selected} onToggle={onToggle} />}
      </div>
    </>
  );
}

function Pick({
  name,
  selected,
  onToggle,
}: {
  name: string;
  selected: boolean;
  onToggle: () => void;
}) {
  return (
    <label className="relative z-1 -m-2.5 flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-sm has-focus-visible:outline-2 has-focus-visible:outline-ring">
      <input
        type="checkbox"
        className="sr-only"
        aria-label={`Select ${name}`}
        checked={selected}
        onChange={onToggle}
      />
      <span
        aria-hidden
        className={cn(
          "flex size-5 items-center justify-center rounded-xs border border-input bg-surface transition-colors",
          selected && "border-accent bg-accent text-accent-foreground",
        )}
      >
        {selected ? <Check className="size-3.5" strokeWidth={3} /> : null}
      </span>
    </label>
  );
}

/** Appears when someone is selected. Everything it does stays on this device. */
function BulkActions({
  entries,
  onClear,
}: {
  entries: readonly DirectoryEntry[];
  onClear: () => void;
}) {
  const [note, setNote] = useState("");
  const wallets = entries.flatMap(({ wallet }) => (wallet ? [wallet] : []));

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(wallets.join("\n"));
      setNote(`${wallets.length} copied`);
    } catch {
      setNote("Your browser blocked copying");
    }
  };
  const download = () => {
    downloadCsv("workforce.csv", [
      ["Name", "Type", "Sign-in wallet", "Email", "Status"],
      ...entries.map(({ name, kind, wallet, email, state }) => [
        name,
        KIND[kind],
        wallet ?? "",
        email ?? "",
        PAY_STATES[state].label,
      ]),
    ]);
    setNote("Downloaded");
  };

  return (
    <AnimatePresence>
      {entries.length > 0 ? (
        <motion.div
          initial={{ opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 24 }}
          transition={glide}
          onAnimationStart={() => setNote("")}
          className="sticky bottom-[calc(4.75rem+env(safe-area-inset-bottom))] z-10 mx-3 mb-3 flex flex-wrap items-center gap-1 rounded-md border bg-raised p-2 text-sm shadow-overlay lg:bottom-4 lg:mx-5"
        >
          <span role="status" className="mr-auto px-3 font-medium max-sm:basis-[calc(100%-3rem)]">
            {entries.length} selected
            {note ? <span className="font-normal text-muted-foreground"> · {note}</span> : null}
          </span>
          <Button
            variant="ghost"
            size="icon"
            className="size-9 sm:order-last"
            aria-label="Clear the selection"
            onClick={onClear}
          >
            <X aria-hidden />
          </Button>
          <Button
            variant="ghost"
            size="sm"
            className="max-sm:flex-1"
            disabled={wallets.length === 0}
            onClick={copy}
          >
            <Copy aria-hidden /> Copy wallets
          </Button>
          <Button variant="ghost" size="sm" className="max-sm:flex-1" onClick={download}>
            <Download aria-hidden /> Export
          </Button>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}
