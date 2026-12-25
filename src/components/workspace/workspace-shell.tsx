import { LogOut } from "lucide-react";
import { cookies } from "next/headers";
import type { ReactNode } from "react";
import { BlockchainProviders } from "@/blockchain/providers";
import { WalletButton } from "@/blockchain/wallet-button";
import { ThemeToggle } from "@/components/theme/theme-toggle";
import { ToastProvider } from "@/components/ui/toast";
import { signOut } from "@/features/auth/actions";
import type { Membership, Workspace } from "@/server/auth/access";
import type { Session } from "@/server/auth/session";
import { BottomNav } from "./bottom-nav";
import { Sidebar } from "./sidebar";
import { SIDEBAR_COOKIE } from "./sidebar-cookie";

export async function WorkspaceShell({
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
  const sidebar = (await cookies()).get(SIDEBAR_COOKIE)?.value;
  const footer = (
    <form action={signOut} className="px-3">
      <p className="truncate text-sm font-medium">{session.fullName || session.email}</p>
      <button className="-mx-2 mt-1 flex h-10 items-center gap-2 rounded-sm px-2 text-sm text-muted-foreground transition-colors hover:text-foreground">
        <LogOut aria-hidden className="size-4" />
        Sign out
      </button>
    </form>
  );

  return (
    <BlockchainProviders>
      <ToastProvider>
        <a
          href="#content"
          className="sr-only z-50 rounded-md bg-surface p-3 focus:not-sr-only focus:fixed focus:top-2 focus:left-2"
        >
          Skip to content
        </a>
        <div className="flex min-h-dvh">
          <Sidebar
            workspace={workspace}
            organisation={membership.organisationName}
            defaultCollapsed={sidebar === "collapsed"}
            footer={footer}
          />
          <div className="flex min-w-0 flex-1 flex-col">
            <header className="sticky top-0 z-20 flex h-16 items-center gap-2 border-b bg-surface px-4 sm:px-6">
              <p className="min-w-0 truncate text-sm font-medium lg:invisible">
                {membership.organisationName}
              </p>
              <div className="ml-auto flex shrink-0 items-center gap-1">
                <ThemeToggle />
                <WalletButton />
              </div>
            </header>
            <main
              id="content"
              className="mx-auto w-full max-w-6xl flex-1 px-4 pt-8 pb-28 sm:px-6 lg:pb-12"
            >
              {children}
            </main>
          </div>
        </div>
        <BottomNav workspace={workspace} footer={footer} />
      </ToastProvider>
    </BlockchainProviders>
  );
}
