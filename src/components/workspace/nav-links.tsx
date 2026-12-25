"use client";

import { motion } from "motion/react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useId } from "react";
import { Tooltip } from "@/components/ui/tooltip";
import { type AppModule, isActive, modulesByWorkspace } from "@/config/modules";
import { cn } from "@/lib/utils";

export function NavLinks({
  workspace,
  collapsed = false,
  onNavigate,
}: {
  workspace: keyof typeof modulesByWorkspace;
  /** Icons only. Labels stay available to screen readers and as tooltips. */
  collapsed?: boolean;
  onNavigate?: () => void;
}) {
  const pathname = usePathname();
  const indicatorId = useId();

  const renderLinks = (modules: AppModule[]) => (
    <ul className="space-y-0.5">
      {modules.map((module) => {
        const { href, label, icon: Icon } = module;
        const active = isActive(pathname, module);
        const link = (
          <Link
            href={href}
            onClick={onNavigate}
            aria-current={active ? "page" : undefined}
            className={cn(
              "relative flex h-10 items-center gap-3 rounded-sm px-3 text-sm whitespace-nowrap text-muted-foreground transition-colors hover:text-foreground",
              active && "font-medium text-foreground",
            )}
          >
            {active ? (
              <motion.span
                aria-hidden
                layoutId={indicatorId}
                transition={{ type: "spring", bounce: 0.1, duration: 0.4 }}
                className="absolute inset-0 rounded-sm bg-muted"
              />
            ) : null}
            <Icon aria-hidden className="relative size-4 shrink-0" />
            <span className={cn("relative transition-opacity", collapsed && "opacity-0")}>
              {label}
            </span>
          </Link>
        );
        return (
          <li key={href}>
            {collapsed ? (
              <Tooltip content={label} side="right">
                {link}
              </Tooltip>
            ) : (
              link
            )}
          </li>
        );
      })}
    </ul>
  );

  return (
    <nav aria-label="Workspace" className="space-y-3">
      {renderLinks(modulesByWorkspace[workspace].main)}
      <div className="border-t pt-3">{renderLinks(modulesByWorkspace[workspace].support)}</div>
    </nav>
  );
}
