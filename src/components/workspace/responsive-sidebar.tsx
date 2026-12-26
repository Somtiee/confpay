"use client";

import { PanelLeft } from "lucide-react";
import { motion } from "motion/react";
import { type ReactNode, useState } from "react";
import { NetworkIndicator } from "@/blockchain/network-status";
import { Logo } from "@/components/brand/logo";
import { Button } from "@/components/ui/button";
import type { navigation } from "@/config/modules";
import { cn } from "@/lib/utils";
import { NavLinks } from "./nav-links";
import { SIDEBAR_COOKIE } from "./sidebar-cookie";

/** The employer's frame on wide screens. Smaller ones get MobileNavigation instead. */
export function ResponsiveSidebar({
  workspace,
  switcher,
  defaultCollapsed,
  footer,
}: {
  workspace: keyof typeof navigation;
  switcher: ReactNode;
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
      aria-label="Sidebar"
      className={cn(
        "sticky top-0 hidden h-dvh shrink-0 flex-col gap-4 overflow-x-hidden overflow-y-auto border-r bg-subtle p-3 transition-[width] duration-300 ease-out-soft lg:flex",
        collapsed ? "w-16.5" : "w-66",
      )}
    >
      <div className="flex min-h-13 items-center justify-between">
        {collapsed ? null : <Logo className="animate-fade-in px-2" />}
        <Button
          variant="ghost"
          size="icon"
          className="size-10 text-muted-foreground"
          aria-label="Sidebar"
          aria-expanded={!collapsed}
          onClick={toggle}
        >
          <motion.span initial={false} animate={{ rotate: collapsed ? 180 : 0 }}>
            <PanelLeft aria-hidden />
          </motion.span>
        </Button>
      </div>
      {collapsed ? null : (
        <div className="animate-fade-in rounded-md border bg-surface shadow-card">{switcher}</div>
      )}
      <NavLinks workspace={workspace} collapsed={collapsed} />
      {collapsed ? null : (
        <div className="mt-auto animate-fade-in space-y-3 rounded-md border bg-surface p-3 shadow-card">
          <NetworkIndicator className="border-b pb-3" />
          {footer}
        </div>
      )}
    </aside>
  );
}
