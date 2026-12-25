import Link from "next/link";
import type { ReactNode } from "react";
import { Logo } from "@/components/brand/logo";
import { Button } from "@/components/ui/button";

const links = [
  { href: "/product", label: "Product" },
  { href: "/features", label: "Features" },
  { href: "/security", label: "Security and privacy" },
] as const;

export default function MarketingLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="mx-auto flex w-full max-w-6xl flex-wrap items-center gap-x-6 gap-y-1 px-4 py-3 sm:px-6">
        <Logo />
        <nav
          aria-label="Main"
          className="order-last -mx-2 flex w-full sm:order-none sm:mx-0 sm:w-auto"
        >
          {links.map(({ href, label }) => (
            <Link
              key={href}
              href={href}
              className="flex min-h-10 items-center px-2 text-sm text-muted-foreground hover:text-foreground sm:px-3"
            >
              {label}
            </Link>
          ))}
        </nav>
        <Button asChild size="sm" className="ml-auto">
          <Link href="/sign-in">Sign in</Link>
        </Button>
      </header>
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 sm:px-6">{children}</main>
      <footer className="mx-auto w-full max-w-6xl px-4 py-8 text-sm text-muted-foreground sm:px-6">
        CONFPAY runs on BNB Smart Chain testnet. Test tokens have no value.
      </footer>
    </div>
  );
}
