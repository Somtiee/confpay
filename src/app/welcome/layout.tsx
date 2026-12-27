import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { WalletProviders } from "@/blockchain/wallet-providers";
import { FocusedLayout } from "@/components/focused-layout";
import { SignedInAs } from "@/components/signed-in-as";
import { ToastProvider } from "@/components/ui/toast";
import { requireSession } from "@/server/auth/session";

/** What an employee does after joining: a profile, where they are paid, and an email if they like. */
export default async function WelcomeLayout({ children }: { children: ReactNode }) {
  const session = await requireSession();
  if (!session.memberships.some(({ workspace }) => workspace === "employee")) redirect("/app");
  return (
    <WalletProviders>
      <ToastProvider>
        <FocusedLayout>
          {children}
          <SignedInAs session={session} />
        </FocusedLayout>
      </ToastProvider>
    </WalletProviders>
  );
}
