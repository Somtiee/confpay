"use client";

import { motion } from "motion/react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { glide } from "@/components/motion/transitions";
import { type AppModule, employeeModules, isWithin, navigation } from "@/config/modules";
import { cn } from "@/lib/utils";

const every: AppModule[] = navigation.employee.flatMap((group): AppModule[] => group.modules);
/** Not here: the bell and the settings stand on the right, and sections are under their page. */
const elsewhere: readonly string[] = [
  employeeModules.notifications.href,
  employeeModules.settings.href,
  ...every.flatMap(({ sections = [] }) => sections),
];
const modules = every.filter(({ href }) => !elsewhere.includes(href));

/** The employee portal has few places to go, so they fit across the top. */
export function TopNav() {
  const pathname = usePathname();
  return (
    <nav aria-label="Workspace" className="hidden rounded-full border bg-subtle p-1 lg:block">
      <ul className="flex">
        {modules.map((module) => {
          const active = isWithin(pathname, module);
          return (
            <li key={module.href}>
              <Link
                href={module.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "relative flex h-9 items-center rounded-full px-2.5 text-sm text-muted-foreground transition-colors hover:text-foreground xl:px-3",
                  active && "font-medium text-foreground",
                )}
              >
                {active ? (
                  <motion.span
                    aria-hidden
                    layoutId="top-nav"
                    transition={glide}
                    className="absolute inset-0 rounded-full border bg-raised shadow-card"
                  />
                ) : null}
                <span className="relative">{module.shortLabel ?? module.label}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
