"use client";

import { ArrowLeft, ArrowRight } from "lucide-react";
import { Children, type ReactNode, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { cutPage, lastPage } from "@/lib/pages";
import { PageBar } from "./page-bar";

/** Pages through a list that is already here. A list that shrinks never leaves an empty page. */
export function usePages<Row>(rows: readonly Row[], size: number) {
  const [wanted, setPage] = useState(1);
  const { rows: shown, page, total } = cutPage(rows, wanted, size);
  return { shown, start: (page - 1) * size, setPage, bar: { page, size, total, onPage: setPage } };
}

export function PageButtons({
  onPage,
  busy = false,
  ...bar
}: {
  page: number;
  size: number;
  total: number;
  label?: string;
  className?: string;
  busy?: boolean;
  onPage: (page: number) => void;
}) {
  const root = useRef<HTMLDivElement>(null);
  if (bar.total <= bar.size) return null;
  const go = (page: number) => {
    onPage(page);
    // The next page starts at its top, unless the top is in view.
    const list = root.current?.closest("[data-paged]");
    if (list && list.getBoundingClientRect().top < 0) list.scrollIntoView({ block: "start" });
  };
  return (
    <div ref={root}>
      <PageBar
        {...bar}
        previous={
          <Button
            variant="ghost"
            size="icon"
            aria-label="Previous page"
            disabled={busy || bar.page <= 1}
            onClick={() => go(bar.page - 1)}
          >
            <ArrowLeft aria-hidden />
          </Button>
        }
        next={
          <Button
            variant="ghost"
            size="icon"
            aria-label="Next page"
            disabled={busy || bar.page >= lastPage(bar.total, bar.size)}
            onClick={() => go(bar.page + 1)}
          >
            <ArrowRight aria-hidden />
          </Button>
        }
      />
    </div>
  );
}

/** A list of ready-made items, some at a time. For lists that stay short enough to load whole. */
export function PagedList({
  children,
  size = 10,
  className,
  label,
  barClassName,
}: {
  children: ReactNode;
  size?: number;
  className?: string;
  /** What the list holds, where no heading says so. */
  label?: string;
  barClassName?: string;
}) {
  const { shown, bar } = usePages(Children.toArray(children), size);
  return (
    <div data-paged>
      <ul aria-label={label} className={className}>
        {shown}
      </ul>
      <PageButtons {...bar} {...(barClassName && { className: barClassName })} />
    </div>
  );
}
