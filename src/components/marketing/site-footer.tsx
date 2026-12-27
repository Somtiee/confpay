import Link from "next/link";
import { Logo } from "@/components/brand/logo";
import { FooterWayIn } from "./footer-way-in";
import { siteLinks } from "./site-links";

const COLUMNS = [
  { title: "Explore", links: siteLinks },
  {
    title: "Start",
    links: [
      { href: "/sign-in", label: "Connect wallet" },
      { href: "/terms", label: "Testnet terms" },
      { href: "/privacy", label: "Privacy policy" },
    ],
  },
] as const;

const LINK =
  "flex min-h-11 items-center text-muted-foreground transition-colors hover:text-foreground";

export function SiteFooter() {
  return (
    <footer className="border-t bg-subtle">
      <div className="container-page grid gap-12 pt-14 pb-10 md:grid-cols-[1.6fr_1fr_1fr]">
        <div>
          <Logo size="lg" />
          <p className="mt-6 font-display text-heading font-semibold">
            Confidential Payroll. <br />
            Intelligent Payouts.
          </p>
        </div>
        {COLUMNS.map(({ title, links }) => (
          <nav key={title} aria-label={title}>
            <p className="text-sm font-semibold">{title}</p>
            <ul className="mt-2">
              {links.map(({ href, label }) => (
                <li key={href}>
                  {href === "/sign-in" ? (
                    <FooterWayIn className={LINK} />
                  ) : (
                    <Link href={href} className={LINK}>
                      {label}
                    </Link>
                  )}
                </li>
              ))}
            </ul>
          </nav>
        ))}
      </div>
      <div className="container-page pb-10">
        <p className="border-t pt-6 text-sm text-muted-foreground">
          CONFPAY runs on BNB Smart Chain testnet and has not been audited. Test tokens have no
          value. People, companies and payments shown on this site are invented.
        </p>
      </div>
    </footer>
  );
}
