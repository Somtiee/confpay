import { cookies } from "next/headers";
import type { ReactNode } from "react";
import { WalletProviders } from "@/blockchain/wallet-providers";
import { ThemeToggle } from "@/components/theme/theme-toggle";
import { ToastProvider } from "@/components/ui/toast";
import { employerModules } from "@/config/modules";
import { WalletWatcher } from "@/features/auth/wallet-watcher";
import { getOwnWallets } from "@/features/wallets/queries";
import type { Membership } from "@/features/access/access";
import type { Session } from "@/server/auth/session";
import { AccountWallet } from "./account-wallet";
import { BottomNav } from "./bottom-nav";
import { Sidebar } from "./sidebar";
import { SIDEBAR_COOKIE } from "./sidebar-cookie";
import { SignOutButton } from "./sign-out-button";
import { SkipLink } from "./skip-link";
import { WorkspaceSwitcher } from "./workspace-switcher";

/** Operations: every tool in a sidebar, a wide canvas and the wallet you signed in with at hand. */
export async function EmployerShell({
  membership,
  session,
  children,
}: {
  membership: Membership;
  session: Session;
  children: ReactNode;
}) {
  const sidebar = (await cookies()).get(SIDEBAR_COOKIE)?.value;
  const wallets = await getOwnWallets(session.userId);
  const footer = <SignOutButton session={session} />;
  const switcher = { current: membership, memberships: session.memberships };

  return (
    <WalletProviders>
      <ToastProvider>
        <SkipLink />
        <div className="flex min-h-dvh">
          <Sidebar
            workspace="employer"
            switcher={<WorkspaceSwitcher {...switcher} className="w-full" />}
            defaultCollapsed={sidebar === "collapsed"}
            footer={footer}
          />
          <div className="flex min-w-0 flex-1 flex-col">
            <header className="sticky top-0 z-20 flex h-16 items-center gap-2 border-b bg-surface px-4 sm:px-6">
              <WorkspaceSwitcher {...switcher} className="-ml-3 lg:hidden" />
              <div className="ml-auto flex shrink-0 items-center gap-1">
                <ThemeToggle />
                <AccountWallet address={session.wallet} href={employerModules.account.href} />
              </div>
            </header>
            <WalletWatcher ownWallets={wallets.map(({ address }) => address)} />
            <main
              id="content"
              className="mx-auto w-full max-w-6xl flex-1 px-4 pt-8 pb-28 sm:px-6 lg:pb-12"
            >
              {children}
            </main>
          </div>
        </div>
        <BottomNav workspace="employer" footer={footer} />
      </ToastProvider>
    </WalletProviders>
  );
}
