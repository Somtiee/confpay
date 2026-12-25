"use client";

import { Menu } from "lucide-react";
import { motion } from "motion/react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { type ReactNode, useState } from "react";
import { Logo } from "@/components/brand/logo";
import { Sheet, SheetContent, SheetTrigger } from "@/components/ui/sheet";
import { type AppModule, bottomNavigation, isActive } from "@/config/modules";
import { cn } from "@/lib/utils";
import { NavLinks } from "./nav-links";

const itemStyles =
  "relative flex h-15 w-full flex-col items-center justify-center gap-1 text-[0.6875rem] font-medium text-muted-foreground";

/** Navigation on phones and tablets: daily destinations in reach of a thumb, the rest in a drawer. */
export function BottomNav({
  workspace,
  footer,
}: {
  workspace: keyof typeof bottomNavigation;
  footer: ReactNode;
}) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const items: AppModule[] = bottomNavigation[workspace];

  return (
    <nav
      aria-label="Quick navigation"
      className="fixed inset-x-0 bottom-0 z-30 border-t bg-surface pb-[env(safe-area-inset-bottom)] lg:hidden"
    >
      <ul className="mx-auto grid max-w-xl grid-cols-5">
        {items.map((module) => {
          const { href, label, shortLabel, icon: Icon } = module;
          const active = isActive(pathname, module);
          return (
            <li key={href}>
              <Link
                href={href}
                aria-current={active ? "page" : undefined}
                className={cn(itemStyles, active && "text-foreground")}
              >
                {active ? (
                  <motion.span
                    aria-hidden
                    layoutId="bottom-nav"
                    transition={{ type: "spring", bounce: 0.1, duration: 0.4 }}
                    className="absolute inset-x-4 top-0 h-0.5 rounded-full bg-accent"
                  />
                ) : null}
                <Icon aria-hidden className="size-5" />
                {shortLabel ?? label}
              </Link>
            </li>
          );
        })}
        <li>
          <Sheet open={open} onOpenChange={setOpen}>
            <SheetTrigger className={itemStyles}>
              <Menu aria-hidden className="size-5" />
              More
            </SheetTrigger>
            <SheetContent title="Menu" heading={<Logo />}>
              <NavLinks workspace={workspace} onNavigate={() => setOpen(false)} />
              <div className="mt-auto border-t pt-3">{footer}</div>
            </SheetContent>
          </Sheet>
        </li>
      </ul>
    </nav>
  );
}
