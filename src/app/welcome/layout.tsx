import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { FocusedLayout } from "@/components/focused-layout";
import { SignedInAs } from "@/components/signed-in-as";
import { ToastProvider } from "@/components/ui/toast";
import { requireSession } from "@/server/auth/session";

/** The two things an employee does after joining: a profile, and a wallet if they have one. */
export default async function WelcomeLayout({ children }: { children: ReactNode }) {
  const { email, memberships } = await requireSession();
  if (!memberships.some(({ workspace }) => workspace === "employee")) redirect("/app");
  return (
    <ToastProvider>
      <FocusedLayout>
        {children}
        <SignedInAs email={email} />
      </FocusedLayout>
    </ToastProvider>
  );
}
