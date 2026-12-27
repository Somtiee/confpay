import { cookies } from "next/headers";
import type { ReactNode } from "react";
import { WalletProviders } from "@/blockchain/wallet-providers";
import { ThemeToggle } from "@/components/theme/theme-toggle";
import { ToastProvider } from "@/components/ui/toast";
import { employerModules } from "@/config/modules";
import { WalletWatcher } from "@/features/auth/wallet-watcher";
import { getWaitingInvitations } from "@/features/invitations/preview";
import { getOrganisation } from "@/features/organisation/queries";
import { getSavedTheme } from "@/features/preferences/queries";
import { ThemeSync } from "@/features/preferences/theme-sync";
import { getOwnWallets } from "@/features/wallets/queries";
import type { Membership } from "@/features/access/access";
import type { Session } from "@/server/auth/session";
import { AccountWallet } from "./account-wallet";
import { CurrentPage } from "./current-page";
import { MobileNavigation } from "./mobile-navigation";
import { NotificationBell } from "./notification-bell";
import { ResponsiveSidebar } from "./responsive-sidebar";
import { SIDEBAR_COOKIE } from "./sidebar-cookie";
import { SignOutButton } from "./sign-out-button";
import { SkipLink } from "./skip-link";
import { WorkspaceSwitcher } from "./workspace-switcher";

const { notifications } = employerModules;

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
  const [wallets, { treasury }, theme, invitations] = await Promise.all([
    getOwnWallets(session.userId),
    getOrganisation(membership.organisationId),
    getSavedTheme(session.userId),
    getWaitingInvitations(),
  ]);
  // Paying takes the treasury's wallet, so switching to it here is nothing to warn about.
  const expected = [...wallets, ...(treasury ? [treasury] : [])].map(({ address }) => address);
  const footer = <SignOutButton session={session} />;
  const switcher = { current: membership, memberships: session.memberships, invitations };

  return (
    <WalletProviders>
      <ToastProvider>
        <ThemeSync saved={theme} />
        <SkipLink />
        <div className="flex min-h-dvh">
          <ResponsiveSidebar
            workspace="employer"
            switcher={<WorkspaceSwitcher {...switcher} className="w-full" />}
            defaultCollapsed={sidebar === "collapsed"}
            footer={footer}
          />
          <div className="flex min-w-0 flex-1 flex-col">
            <header className="sticky top-0 z-20 flex h-16 items-center gap-2 border-b bg-background/90 px-4 backdrop-blur-md sm:px-6 lg:px-8">
              <WorkspaceSwitcher {...switcher} className="-ml-3 lg:hidden" />
              <CurrentPage />
              <div className="ml-auto flex shrink-0 items-center gap-1">
                <NotificationBell
                  organisationId={membership.organisationId}
                  href={notifications.href}
                />
                <ThemeToggle />
                <AccountWallet address={session.wallet} href={employerModules.account.href} />
              </div>
            </header>
            <WalletWatcher ownWallets={expected} />
            <main
              id="content"
              className="mx-auto w-full max-w-7xl flex-1 px-4 pt-6 pb-28 sm:px-6 sm:pt-8 lg:px-8 lg:pb-14"
            >
              {children}
            </main>
          </div>
        </div>
        <MobileNavigation workspace="employer" footer={footer} />
      </ToastProvider>
    </WalletProviders>
  );
}
