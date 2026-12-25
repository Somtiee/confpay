"use client";

import { PanelLeft } from "lucide-react";
import { type ReactNode, useState } from "react";
import { Logo } from "@/components/brand/logo";
import { Button } from "@/components/ui/button";
import type { modulesByWorkspace } from "@/config/modules";
import { cn } from "@/lib/utils";
import { NavLinks } from "./nav-links";
import { SIDEBAR_COOKIE } from "./sidebar-cookie";

export function Sidebar({
  workspace,
  organisation,
  defaultCollapsed,
  footer,
}: {
  workspace: keyof typeof modulesByWorkspace;
  organisation: string;
  defaultCollapsed: boolean;
  footer: ReactNode;
}) {
  const [collapsed, setCollapsed] = useState(defaultCollapsed);

  const toggle = () => {
    setCollapsed(!collapsed);
    // A cookie, so the server renders the right width and nothing jumps on load.
    document.cookie = `${SIDEBAR_COOKIE}=${collapsed ? "open" : "collapsed"}; path=/; max-age=31536000; samesite=lax`;
  };

  return (
    <aside
      className={cn(
        "sticky top-0 hidden h-dvh shrink-0 flex-col gap-5 overflow-x-hidden overflow-y-auto border-r bg-surface p-3 transition-[width] duration-300 ease-out-soft lg:flex",
        collapsed ? "w-16.5" : "w-64",
      )}
    >
      <div className="flex min-h-11 items-center justify-between">
        {collapsed ? null : <Logo className="animate-fade-in px-3" />}
        <Button
          variant="ghost"
          size="icon"
          className="size-10 text-muted-foreground"
          aria-label="Sidebar"
          aria-expanded={!collapsed}
          onClick={toggle}
        >
          <PanelLeft aria-hidden />
        </Button>
      </div>
      {collapsed ? null : (
        <p className="animate-fade-in truncate px-3 text-sm font-medium">{organisation}</p>
      )}
      <NavLinks workspace={workspace} collapsed={collapsed} />
      {collapsed ? null : <div className="mt-auto animate-fade-in border-t pt-3">{footer}</div>}
    </aside>
  );
}
