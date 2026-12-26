"use client";

import { Menu } from "lucide-react";
import { motion } from "motion/react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { type ReactNode, useState } from "react";
import { Logo } from "@/components/brand/logo";
import { glide } from "@/components/motion/transitions";
import { Sheet, SheetContent, SheetTrigger } from "@/components/ui/sheet";
import { type AppModule, bottomNavigation, isActive } from "@/config/modules";
import { cn } from "@/lib/utils";
import { NavLinks } from "./nav-links";

const itemStyles =
  "group relative flex h-16 w-full flex-col items-center justify-center gap-1 rounded-md text-[0.6875rem] font-medium text-muted-foreground transition-colors";

/** Navigation on phones and tablets: daily destinations in reach of a thumb, the rest in a drawer. */
export function MobileNavigation({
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
      className="fixed inset-x-0 bottom-0 z-30 border-t bg-surface/95 px-2 pb-[env(safe-area-inset-bottom)] shadow-overlay backdrop-blur-md lg:hidden"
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
                <span className="relative flex h-7 w-13 items-center justify-center">
                  {active ? (
                    <motion.span
                      aria-hidden
                      layoutId="mobile-navigation"
                      transition={glide}
                      className="absolute inset-0 rounded-full bg-accent shadow-accent"
                    />
                  ) : null}
                  <Icon
                    aria-hidden
                    className={cn(
                      "relative size-5 transition-transform duration-200 group-active:scale-90",
                      active && "text-accent-foreground",
                    )}
                  />
                </span>
                {shortLabel ?? label}
              </Link>
            </li>
          );
        })}
        <li>
          <Sheet open={open} onOpenChange={setOpen}>
            <SheetTrigger className={itemStyles}>
              <span className="flex h-7 items-center">
                <Menu aria-hidden className="size-5" />
              </span>
              More
            </SheetTrigger>
            <SheetContent title="Menu" heading={<Logo />}>
              <NavLinks workspace={workspace} onNavigate={() => setOpen(false)} />
              <div className="mt-auto border-t pt-4">{footer}</div>
            </SheetContent>
          </Sheet>
        </li>
      </ul>
    </nav>
  );
}
