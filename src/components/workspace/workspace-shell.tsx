import type { ReactNode } from "react";
import { BlockchainProviders } from "@/blockchain/providers";
import { WalletButton } from "@/blockchain/wallet-button";
import { Logo } from "@/components/brand/logo";
import { Button } from "@/components/ui/button";
import { signOut } from "@/features/auth/actions";
import type { Membership, Workspace } from "@/server/auth/access";
import type { Session } from "@/server/auth/session";
import { MobileNav } from "./mobile-nav";
import { NavLinks } from "./nav-links";

export function WorkspaceShell({
  workspace,
  membership,
  session,
  children,
}: {
  workspace: Workspace;
  membership: Membership;
  session: Session;
  children: ReactNode;
}) {
  return (
    <BlockchainProviders>
      <a
        href="#content"
        className="sr-only z-50 rounded-md bg-surface p-3 focus:not-sr-only focus:fixed focus:top-2 focus:left-2"
      >
        Skip to content
      </a>
      <div className="flex min-h-dvh">
        <aside className="sticky top-0 hidden h-dvh w-64 shrink-0 flex-col gap-6 overflow-y-auto border-r bg-surface p-4 lg:flex">
          <div className="px-3 pt-1">
            <Logo />
            <p className="mt-3 truncate text-sm text-muted-foreground">
              {membership.organisationName}
            </p>
          </div>
          <NavLinks workspace={workspace} />
          <form action={signOut} className="mt-auto border-t px-3 pt-4">
            <p className="truncate text-sm font-medium">{session.fullName || session.email}</p>
            <button className="min-h-8 text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline">
              Sign out
            </button>
          </form>
        </aside>
        <div className="flex min-w-0 flex-1 flex-col">
          <header className="flex h-16 items-center gap-2 border-b bg-surface px-4 sm:px-6">
            <MobileNav workspace={workspace} />
            <div className="ml-auto flex items-center gap-2">
              <WalletButton />
              <form action={signOut} className="lg:hidden">
                <Button variant="ghost" size="sm">
                  Sign out
                </Button>
              </form>
            </div>
          </header>
          <main id="content" className="w-full max-w-6xl flex-1 px-4 py-8 sm:px-6">
            {children}
          </main>
        </div>
      </div>
    </BlockchainProviders>
  );
}
