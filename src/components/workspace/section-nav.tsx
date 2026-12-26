"use client";

import type { Route } from "next";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

/** The pages of one area, in a row under its title. */
export function SectionNav({
  label,
  pages,
}: {
  label: string;
  pages: readonly { href: Route; label: string; count?: number }[];
}) {
  const pathname = usePathname();
  return (
    <nav aria-label={label} className="-mx-4 mb-8 overflow-x-auto border-b px-4 sm:mx-0 sm:px-0">
      <ul className="flex gap-6">
        {pages.map(({ href, label: name, count }) => (
          <li key={href}>
            <Link
              href={href}
              aria-current={pathname === href ? "page" : undefined}
              className={cn(
                "flex h-11 items-center gap-1.5 border-b-2 border-transparent text-sm whitespace-nowrap text-muted-foreground transition-colors hover:text-foreground",
                pathname === href && "border-accent font-medium text-foreground",
              )}
            >
              {name}
              {count ? <span className="text-xs tabular-nums">{count}</span> : null}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
