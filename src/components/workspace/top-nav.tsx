"use client";

import { motion } from "motion/react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { glide } from "@/components/motion/transitions";
import { type AppModule, isActive, navigation } from "@/config/modules";
import { cn } from "@/lib/utils";

const modules: AppModule[] = navigation.employee.find(({ title }) => title === "Your pay")!.modules;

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
                  "relative flex h-9 items-center rounded-full px-4 text-sm text-muted-foreground transition-colors hover:text-foreground",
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
