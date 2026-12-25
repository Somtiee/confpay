"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

const PAGES = [
  { href: "/app/employer/settings", label: "Organisation" },
  { href: "/app/employer/settings/team", label: "Team and roles" },
  { href: "/app/employer/settings/payments", label: "Payment control" },
  { href: "/app/employer/settings/activity", label: "Activity" },
] as const;

export function SettingsNav({ showActivity }: { showActivity: boolean }) {
  const pathname = usePathname();
  return (
    <nav aria-label="Settings" className="-mx-4 mb-8 overflow-x-auto border-b px-4 sm:mx-0 sm:px-0">
      <ul className="flex gap-6">
        {PAGES.filter(({ label }) => showActivity || label !== "Activity").map(
          ({ href, label }) => (
            <li key={href}>
              <Link
                href={href}
                aria-current={pathname === href ? "page" : undefined}
                className={cn(
                  "flex h-11 items-center border-b-2 border-transparent text-sm whitespace-nowrap text-muted-foreground transition-colors hover:text-foreground",
                  pathname === href && "border-accent font-medium text-foreground",
                )}
              >
                {label}
              </Link>
            </li>
          ),
        )}
      </ul>
    </nav>
  );
}
