"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { type AppModule, modulesByWorkspace, sharedModules } from "@/config/modules";
import { cn } from "@/lib/utils";

export function NavLinks({
  workspace,
  onNavigate,
}: {
  workspace: keyof typeof modulesByWorkspace;
  onNavigate?: () => void;
}) {
  const pathname = usePathname();

  const renderLinks = (modules: AppModule[]) => (
    <ul className="space-y-0.5">
      {modules.map(({ href, label, icon: Icon }) => {
        const active = pathname === href;
        return (
          <li key={href}>
            <Link
              href={href}
              onClick={onNavigate}
              aria-current={active ? "page" : undefined}
              className={cn(
                "flex min-h-10 items-center gap-3 rounded-md px-3 text-sm text-muted-foreground transition-colors hover:bg-muted hover:text-foreground",
                active && "bg-muted font-medium text-foreground",
              )}
            >
              <Icon aria-hidden className="size-4 shrink-0" />
              {label}
            </Link>
          </li>
        );
      })}
    </ul>
  );

  return (
    <nav aria-label="Workspace" className="space-y-4">
      {renderLinks(modulesByWorkspace[workspace])}
      <div className="border-t pt-4">{renderLinks(Object.values(sharedModules))}</div>
    </nav>
  );
}
