"use client";

import { motion } from "motion/react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { glide } from "@/components/motion/transitions";
import { type AppModule, employeeModules, isActive, navigation } from "@/config/modules";
import { cn } from "@/lib/utils";

/** All of them but the two that stand on the right of the bar: the bell and the wallet. */
const modules: AppModule[] = navigation.employee
  .flatMap((group): AppModule[] => group.modules)
  .filter(
    ({ href }) =>
      ![employeeModules.notifications.href, employeeModules.settings.href].some(
        (own) => own === href,
      ),
  );

/** The employee portal has few places to go, so they fit across the top. */
export function TopNav() {
  const pathname = usePathname();
  return (
    <nav aria-label="Workspace" className="hidden rounded-full border bg-subtle p-1 lg:block">
      <ul className="flex">
        {modules.map((module) => {
          const active = isActive(pathname, module);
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
