"use client";

import { motion } from "motion/react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { isActive, modulesByWorkspace } from "@/config/modules";
import { cn } from "@/lib/utils";

/** The employee portal has few places to go, so they fit across the top. */
export function TopNav() {
  const pathname = usePathname();
  return (
    <nav aria-label="Workspace" className="hidden lg:block">
      <ul className="flex">
        {modulesByWorkspace.employee.main.map((module) => {
          const active = isActive(pathname, module);
          return (
            <li key={module.href}>
              <Link
                href={module.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "relative flex h-16 items-center px-3 text-sm text-muted-foreground transition-colors hover:text-foreground",
                  active && "font-medium text-foreground",
                )}
              >
                {"shortLabel" in module ? module.shortLabel : module.label}
                {active ? (
                  <motion.span
                    aria-hidden
                    layoutId="top-nav"
                    transition={{ type: "spring", bounce: 0.1, duration: 0.4 }}
                    className="absolute inset-x-3 bottom-0 h-0.5 rounded-full bg-accent"
                  />
                ) : null}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
