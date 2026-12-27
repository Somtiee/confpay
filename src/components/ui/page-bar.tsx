import { ArrowLeft, ArrowRight } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { lastPage } from "@/lib/pages";
import { cn } from "@/lib/utils";

type Bar = { page: number; size: number; total: number; label?: string; className?: string };

/** Where someone is in a long list, with the ways back and on. */
export function PageBar({
  page,
  size,
  total,
  label = "Pages",
  className,
  previous,
  next,
}: Bar & { previous: ReactNode; next: ReactNode }) {
  const first = (page - 1) * size + 1;
  const last = Math.min(first + size - 1, total);
  return (
    <div
      className={cn(
        "flex items-center justify-between gap-3 border-t px-4 py-2.5 text-sm text-muted-foreground sm:px-5",
        className,
      )}
    >
      <p role="status" className="tabular-nums">
        {first === last ? first : `${first} to ${last}`} of {total}
      </p>
      <nav aria-label={label} className="flex items-center gap-1">
        {previous}
        <span className="px-1 tabular-nums">
          <span className="sr-only">Page </span>
          {page} / {lastPage(total, size)}
        </span>
        {next}
      </nav>
    </div>
  );
}

/** Pages with addresses of their own, so they can be shared and survive a reload. */
export function PageLinks({ href, ...bar }: Bar & { href: (page: number) => string }) {
  if (bar.total <= bar.size) return null;
  const link = (to: number, label: string, icon: ReactNode) =>
    to >= 1 && to <= lastPage(bar.total, bar.size) ? (
      <Button asChild variant="ghost" size="icon">
        <Link href={href(to) as Route} aria-label={label}>
          {icon}
        </Link>
      </Button>
    ) : (
      <Button variant="ghost" size="icon" aria-label={label} disabled>
        {icon}
      </Button>
    );
  return (
    <PageBar
      {...bar}
      previous={link(bar.page - 1, "Previous page", <ArrowLeft aria-hidden />)}
      next={link(bar.page + 1, "Next page", <ArrowRight aria-hidden />)}
    />
  );
}

/**
 * The address of a page of one list. `keep` holds what else is in the address; `id` is the list's
 * own, so the next page starts at its top.
 */
export function pageHref(
  path: string,
  id: string,
  page: number,
  { name = "page", keep = {} }: { name?: string; keep?: Record<string, string | undefined> } = {},
) {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(keep)) if (value) query.set(key, value);
  if (page > 1) query.set(name, String(page));
  return `${path}${query.size > 0 ? `?${query}` : ""}#${id}`;
}
