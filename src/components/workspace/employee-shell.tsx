import type { ReactNode } from "react";
import { WalletProviders } from "@/blockchain/wallet-providers";
import { Logo } from "@/components/brand/logo";
import { ThemeToggle } from "@/components/theme/theme-toggle";
import { ToastProvider } from "@/components/ui/toast";
import { employeeModules } from "@/config/modules";
import type { Membership } from "@/features/access/access";
import { WalletWatcher } from "@/features/auth/wallet-watcher";
import { getWaitingInvitations } from "@/features/invitations/preview";
import { getSavedTheme } from "@/features/preferences/queries";
import { ThemeSync } from "@/features/preferences/theme-sync";
import { getOwnWallets } from "@/features/wallets/queries";
import type { Session } from "@/server/auth/session";
import { AccountWallet } from "./account-wallet";
import { MobileNavigation } from "./mobile-navigation";
import { NotificationBell } from "./notification-bell";
import { SignOutButton } from "./sign-out-button";
import { SkipLink } from "./skip-link";
import { TopNav } from "./top-nav";
import { WorkspaceSwitcher } from "./workspace-switcher";

/** Personal finances: one narrow column, a handful of places, no organisation tools. */
export async function EmployeeShell({
  membership,
  session,
  children,
}: {
  membership: Membership;
  session: Session;
  children: ReactNode;
}) {
  const [wallets, theme, invitations] = await Promise.all([
    getOwnWallets(session.userId),
    getSavedTheme(session.userId),
    getWaitingInvitations(),
  ]);
  return (
    <WalletProviders>
      <ToastProvider>
        <ThemeSync saved={theme} />
        <div className="relative isolate min-h-dvh">
          <SkipLink />
          {/* Daylight at the top of the page: the portal should not feel like a control room. */}
          <span
            aria-hidden
            className="pointer-events-none absolute inset-x-0 top-0 -z-1 h-120 bg-[radial-gradient(60rem_22rem_at_50%_-12%,var(--glow),transparent)]"
          />
          <header className="sticky top-0 z-20 bg-background/85 backdrop-blur-md">
            <div className="mx-auto flex h-18 max-w-5xl items-center gap-2 px-4 sm:px-6">
              <Logo className="mr-3" />
              <TopNav />
              <div className="ml-auto flex shrink-0 items-center gap-1">
                <NotificationBell
                  organisationId={membership.organisationId}
                  href={employeeModules.notifications.href}
                />
                <ThemeToggle />
                <AccountWallet address={session.wallet} href={employeeModules.settings.href} />
              </div>
            </div>
          </header>
          <WalletWatcher ownWallets={wallets.map(({ address }) => address)} />
          <div className="border-y bg-surface/60">
            <div className="mx-auto max-w-5xl px-1 sm:px-3">
              <WorkspaceSwitcher
                current={membership}
                memberships={session.memberships}
                invitations={invitations}
              />
            </div>
          </div>
          <main
            id="content"
            className="mx-auto w-full max-w-5xl px-4 pt-6 pb-28 sm:px-6 lg:pt-10 lg:pb-20"
          >
            {children}
          </main>
          <MobileNavigation workspace="employee" footer={<SignOutButton session={session} />} />
        </div>
      </ToastProvider>
    </WalletProviders>
  );
}
