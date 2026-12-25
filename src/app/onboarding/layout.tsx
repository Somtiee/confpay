import type { ReactNode } from "react";
import { WalletProviders } from "@/blockchain/wallet-providers";
import { Logo } from "@/components/brand/logo";
import { SignedInAs } from "@/components/signed-in-as";
import { ThemeToggle } from "@/components/theme/theme-toggle";
import { ToastProvider } from "@/components/ui/toast";
import { WorkspaceSwitcher } from "@/components/workspace/workspace-switcher";
import { findOrganisationInSetup, getOrganisation } from "@/features/organisation/queries";
import { ProgressRail } from "@/features/organisation/progress-rail";

export default async function OnboardingLayout({ children }: { children: ReactNode }) {
  const { session, membership } = await findOrganisationInSetup();
  const organisation = membership ? await getOrganisation(membership.organisationId) : null;

  return (
    <WalletProviders>
      <ToastProvider>
        <div className="mx-auto flex min-h-dvh max-w-5xl flex-col px-gutter py-4">
          <header className="flex items-center justify-between gap-3">
            <Logo />
            <div className="flex min-w-0 items-center gap-1">
              {membership && session.memberships.length > 1 ? (
                <WorkspaceSwitcher current={membership} memberships={session.memberships} />
              ) : null}
              <ThemeToggle />
            </div>
          </header>
          <div className="grid flex-1 content-start gap-8 pt-8 pb-12 lg:grid-cols-[14rem_1fr] lg:gap-16 lg:pt-20">
            <ProgressRail reached={organisation?.details.onboarding_step ?? null} />
            <main className="w-full max-w-lg">
              {children}
              <SignedInAs session={session} />
            </main>
          </div>
        </div>
      </ToastProvider>
    </WalletProviders>
  );
}
