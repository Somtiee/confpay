import type { Route } from "next";
import Link from "next/link";
import { Reveal } from "@/components/motion/reveal";
import { Button } from "@/components/ui/button";
import { WalletConnectionButton } from "./wallet-connection-button";

export function ClosingCall({
  title,
  secondary = { href: "/product", label: "Explore the product" },
  children,
}: {
  title: string;
  /** Where to go instead of connecting a wallet. */
  secondary?: { href: Route; label: string };
  children: string;
}) {
  return (
    <section className="container-page py-section">
      <Reveal>
        <div className="relative isolate overflow-hidden rounded-xl border bg-surface px-6 py-16 text-center shadow-overlay sm:px-12 sm:py-24">
          <span
            aria-hidden
            className="absolute inset-0 -z-1 bg-[radial-gradient(44rem_18rem_at_50%_115%,color-mix(in_oklab,var(--accent),transparent_45%),transparent_75%)]"
          />
          <span aria-hidden className="absolute inset-0 -z-1 ledger-lines opacity-60" />
          <h2 className="mx-auto max-w-2xl text-title">{title}</h2>
          <p className="mx-auto mt-5 max-w-xl text-lead text-muted-foreground">{children}</p>
          <div className="mt-9 flex flex-wrap justify-center gap-3">
            <WalletConnectionButton />
            <Button asChild variant="outline" size="lg">
              <Link href={secondary.href}>{secondary.label}</Link>
            </Button>
          </div>
        </div>
      </Reveal>
    </section>
  );
}
