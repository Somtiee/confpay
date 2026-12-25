import Link from "next/link";
import type { ReactNode } from "react";
import { Logo } from "@/components/brand/logo";
import { SiteHeader } from "@/components/marketing/site-header";
import { siteLinks } from "@/components/marketing/site-links";

const footerLinks = [
  ...siteLinks,
  { href: "/terms", label: "Terms" },
  { href: "/sign-in", label: "Connect wallet" },
] as const;

export default function MarketingLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col">
      <a
        href="#content"
        className="sr-only z-50 rounded-md bg-surface p-3 focus:not-sr-only focus:fixed focus:top-2 focus:left-2"
      >
        Skip to content
      </a>
      <SiteHeader />
      <main id="content" className="flex-1">
        {children}
      </main>
      <footer className="border-t bg-subtle">
        <div className="container-page flex flex-col gap-8 py-12 lg:flex-row lg:items-start lg:justify-between">
          <div>
            <Logo size="lg" />
            <p className="mt-5 max-w-sm text-sm text-muted-foreground">
              Runs on BNB Smart Chain testnet and has not been audited. Test tokens have no value.
            </p>
          </div>
          <nav aria-label="Footer">
            <ul className="-mx-3 flex flex-wrap">
              {footerLinks.map(({ href, label }) => (
                <li key={href}>
                  <Link
                    href={href}
                    className="flex h-11 items-center px-3 text-sm text-muted-foreground transition-colors hover:text-foreground"
                  >
                    {label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        </div>
      </footer>
    </div>
  );
}
