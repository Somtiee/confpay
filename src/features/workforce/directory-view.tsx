"use client";

import { ArrowLeft, ArrowRight, SlidersHorizontal, UsersRound, X } from "lucide-react";
import type { Route } from "next";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { SearchField } from "@/components/ui/search-field";
import { Select } from "@/components/ui/select";
import { Sheet, SheetContent, SheetTrigger } from "@/components/ui/sheet";
import { type DirectoryEntry, WorkforceDirectory } from "./directory";
import {
  type Filters,
  isNarrowed,
  NO_FILTERS,
  PAGE_SIZE,
  PAY_FILTERS,
  SORTS,
  STATUS_FILTERS,
  toQuery,
  TYPE_FILTERS,
} from "./filters";

/** Radix needs a value for every option, and an empty one is not allowed. */
const ANY = "any";

/**
 * The directory with its filters. What is chosen goes in the address; the database does the
 * searching, so this works the same for ten people and for ten thousand.
 */
export function DirectoryView({
  entries,
  total,
  filters,
  departments,
}: {
  entries: readonly DirectoryEntry[];
  total: number;
  filters: Filters;
  departments: readonly string[];
}) {
  const router = useRouter();
  const pathname = usePathname();
  const [busy, startTransition] = useTransition();
  const [query, setQuery] = useState(filters.q);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  const show = (changes: Partial<Filters>) => {
    clearTimeout(timer.current);
    const next = { ...filters, q: query.trim(), page: 1, ...changes };
    startTransition(() =>
      router.replace(`${pathname}${toQuery(next)}` as Route, { scroll: "page" in changes }),
    );
  };
  const search = (value: string) => {
    setQuery(value);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => show({ q: value.trim() }), 300);
  };
  const clear = () => {
    setQuery("");
    show({ ...NO_FILTERS, sort: filters.sort });
  };

  const narrowed = isNarrowed(filters);
  const chosen = [
    filters.status !== NO_FILTERS.status,
    filters.type !== NO_FILTERS.type,
    filters.department !== NO_FILTERS.department,
    filters.pay !== NO_FILTERS.pay,
  ].filter(Boolean).length;
  const choices = (
    <>
      <Select
        label="Status"
        value={filters.status}
        onValueChange={(status) => show({ status: status as Filters["status"] })}
        options={STATUS_FILTERS}
      />
      <Select
        label="Type"
        value={filters.type}
        onValueChange={(type) => show({ type: type as Filters["type"] })}
        options={TYPE_FILTERS}
      />
      <Select
        label="Department"
        value={filters.department || ANY}
        onValueChange={(name) => show({ department: name === ANY ? "" : name })}
        options={[
          { value: ANY, label: "All departments" },
          ...departments.map((name) => ({ value: name, label: name })),
        ]}
      />
      <Select
        label="Pay"
        value={filters.pay}
        onValueChange={(pay) => show({ pay: pay as Filters["pay"] })}
        options={PAY_FILTERS}
      />
      <Select
        label="Sort by"
        value={filters.sort}
        onValueChange={(sort) => show({ sort: sort as Filters["sort"] })}
        options={SORTS}
      />
    </>
  );

  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const first = (filters.page - 1) * PAGE_SIZE + 1;
  return (
    <>
      <WorkforceDirectory
        busy={busy}
        entries={entries}
        filters={
          <>
            <div className="flex gap-2">
              <SearchField
                label="Search people"
                placeholder="Name, job, staff number, wallet or email"
                value={query}
                onValueChange={search}
                className="flex-1"
              />
              <Sheet>
                <SheetTrigger asChild>
                  <Button variant="outline" className="lg:hidden">
                    <SlidersHorizontal aria-hidden />
                    Filters
                    {chosen > 0 ? (
                      <span className="flex size-5 items-center justify-center rounded-full bg-accent text-xs text-accent-foreground">
                        {chosen}
                      </span>
                    ) : null}
                  </Button>
                </SheetTrigger>
                <SheetContent title="Filters" side="right">
                  <div className="space-y-4 px-3 pb-4">{choices}</div>
                </SheetContent>
              </Sheet>
            </div>
            <div className="mt-3 grid grid-cols-5 gap-3 max-lg:hidden">{choices}</div>
          </>
        }
        empty={
          <EmptyState
            compact
            icon={UsersRound}
            title="Nobody matches"
            action={
              narrowed ? (
                <Button variant="outline" size="sm" onClick={clear}>
                  Clear filters
                </Button>
              ) : null
            }
          >
            <p>Try another name, or fewer filters.</p>
          </EmptyState>
        }
      />
      {total > 0 ? (
        <div className="flex flex-wrap items-center justify-between gap-3 border-t px-4 py-3 text-sm text-muted-foreground sm:px-5">
          <p role="status" className="tabular-nums">
            {entries.length === 0
              ? `${total} found`
              : pages === 1
                ? `${total} ${total === 1 ? "person" : "people"}`
                : `${first} to ${first + entries.length - 1} of ${total}`}
          </p>
          {narrowed ? (
            <Button variant="ghost" size="sm" onClick={clear}>
              <X aria-hidden /> Clear filters
            </Button>
          ) : null}
          {pages > 1 ? (
            <nav aria-label="Pages" className="ml-auto flex items-center gap-1">
              <Button
                variant="ghost"
                size="icon"
                aria-label="Previous page"
                disabled={filters.page <= 1 || busy}
                onClick={() => show({ page: filters.page - 1 })}
              >
                <ArrowLeft aria-hidden />
              </Button>
              <span className="tabular-nums">
                {filters.page} / {pages}
              </span>
              <Button
                variant="ghost"
                size="icon"
                aria-label="Next page"
                disabled={filters.page >= pages || busy}
                onClick={() => show({ page: filters.page + 1 })}
              >
                <ArrowRight aria-hidden />
              </Button>
            </nav>
          ) : null}
        </div>
      ) : null}
    </>
  );
}
