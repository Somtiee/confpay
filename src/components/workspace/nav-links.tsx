"use client";

import { motion } from "motion/react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useId } from "react";
import { glide } from "@/components/motion/transitions";
import { Tooltip } from "@/components/ui/tooltip";
import { type AppModule, isActive, navigation } from "@/config/modules";
import { cn } from "@/lib/utils";

export function NavLinks({
  workspace,
  collapsed = false,
  onNavigate,
}: {
  workspace: keyof typeof navigation;
  /** Icons only. Labels stay available to screen readers and as tooltips. */
  collapsed?: boolean;
  onNavigate?: () => void;
}) {
  const pathname = usePathname();
  const indicatorId = useId();

  const renderLink = (module: AppModule) => {
    const { href, label, icon: Icon, status } = module;
    const active = isActive(pathname, module);
    const link = (
      <Link
        href={href}
        onClick={onNavigate}
        aria-current={active ? "page" : undefined}
        className={cn(
          "group relative flex h-10 items-center gap-3 rounded-sm px-3 text-sm whitespace-nowrap text-muted-foreground transition-colors hover:text-foreground",
          active && "font-medium text-foreground",
        )}
      >
        {active ? (
          <motion.span
            aria-hidden
            layoutId={indicatorId}
            transition={glide}
            className="absolute inset-0 rounded-sm border bg-raised shadow-card before:absolute before:inset-y-2.5 before:-left-px before:w-0.75 before:rounded-full before:bg-accent"
          />
        ) : null}
        <Icon
          aria-hidden
          className={cn(
            "relative size-4 shrink-0 transition-transform duration-300 ease-out-soft group-hover:scale-110",
            active && "text-accent-text",
          )}
        />
        <span className={cn("relative transition-opacity", collapsed && "opacity-0")}>{label}</span>
        {status === "planned" && !collapsed ? (
          <span className="relative ml-auto text-[0.6875rem] text-muted-foreground">Preview</span>
        ) : null}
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
  };

  return (
    <nav aria-label="Workspace" className="space-y-4">
      {navigation[workspace].map(({ title, modules }, index) => (
        <div key={title}>
          {collapsed ? (
            index > 0 ? (
              <div className="mb-4 border-t" />
            ) : null
          ) : (
            <p className="mb-1.5 px-3 text-xs font-medium text-muted-foreground">{title}</p>
          )}
          <ul aria-label={title} className="space-y-0.5">
            {modules.map(renderLink)}
          </ul>
        </div>
      ))}
    </nav>
  );
}
