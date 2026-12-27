"use client";

import { Menu } from "lucide-react";
import { motion, useMotionValueEvent, useScroll } from "motion/react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { Logo } from "@/components/brand/logo";
import { glide } from "@/components/motion/transitions";
import { ThemeToggle } from "@/components/theme/theme-toggle";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTrigger } from "@/components/ui/sheet";
import { useVisitor } from "@/features/visitor/visitor-provider";
import { cn } from "@/lib/utils";
import { siteLinks } from "./site-links";
import { VisitorMenu } from "./visitor-menu";
import { WalletConnectionButton } from "./wallet-connection-button";

export function SiteHeader() {
  const pathname = usePathname();
  const visitor = useVisitor();
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const { scrollY } = useScroll();
  useMotionValueEvent(scrollY, "change", (y) => setScrolled(y > 12));

  return (
    <header className="sticky top-0 z-40 px-2 pt-2 sm:px-4">
      <div
        className={cn(
          "mx-auto flex h-16 max-w-6xl items-center gap-2 rounded-lg border px-3 transition-[background-color,border-color,box-shadow,max-width] duration-500 ease-out-soft sm:px-4",
          scrolled ? "bg-surface/92 shadow-raised backdrop-blur-md" : "border-transparent",
        )}
      >
        <Logo className="mr-4" />
        <nav aria-label="Main" className="hidden md:block">
          <ul className="flex">
            {siteLinks.map(({ href, label }) => {
              const active = pathname === href;
              return (
                <li key={href}>
                  <Link
                    href={href}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "relative flex h-10 items-center rounded-sm px-3.5 text-sm text-muted-foreground transition-colors hover:text-foreground",
                      active && "text-foreground",
                    )}
                  >
                    {active ? (
                      <motion.span
                        aria-hidden
                        layoutId="site-nav"
                        transition={glide}
                        className="absolute inset-0 rounded-sm bg-muted"
                      />
                    ) : null}
                    <span className="relative">{label}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
        <div className="ml-auto flex items-center gap-1 sm:gap-2">
          <ThemeToggle />
          <WalletConnectionButton
            variant="primary"
            size="sm"
            arrow={false}
            className={cn("hidden sm:inline-flex", visitor && "sm:hidden lg:inline-flex")}
          />
          {visitor ? <VisitorMenu visitor={visitor} /> : null}
          <Sheet open={open} onOpenChange={setOpen}>
            <SheetTrigger asChild>
              <Button variant="ghost" size="icon" aria-label="Open menu" className="md:hidden">
                <Menu aria-hidden className="size-5" />
              </Button>
            </SheetTrigger>
            <SheetContent title="Menu" heading={<Logo />}>
              <nav aria-label="Main">
                <ul>
                  {siteLinks.map(({ href, label }) => (
                    <li key={href}>
                      <Link
                        href={href}
                        onClick={() => setOpen(false)}
                        aria-current={pathname === href ? "page" : undefined}
                        className={cn(
                          "flex min-h-13 items-center rounded-md px-3 font-display text-xl font-medium",
                          pathname === href && "bg-muted",
                        )}
                      >
                        {label}
                      </Link>
                    </li>
                  ))}
                </ul>
              </nav>
              <div className="mt-auto grid gap-2">
                <WalletConnectionButton arrow={false} />
              </div>
            </SheetContent>
          </Sheet>
        </div>
      </div>
    </header>
  );
}
