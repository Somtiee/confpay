import type { Metadata } from "next";
import Link from "next/link";
import { StepHeading } from "@/components/step-heading";
import { Button } from "@/components/ui/button";
import { ProgressBar } from "@/components/ui/progress-bar";
import { PayoutWallet } from "@/features/wallets/own-wallets";
import { getOwnWallets, getPayoutWallet } from "@/features/wallets/queries";
import { requireSession } from "@/server/auth/session";

export const metadata: Metadata = { title: "Your wallet" };

export default async function WelcomeWalletPage() {
  const { userId } = await requireSession();
  const [wallets, wallet] = await Promise.all([getOwnWallets(userId), getPayoutWallet(userId)]);
  return (
    <>
      <ProgressBar label="Step 2 of 3" value={2} max={3} className="mb-8" />
      <StepHeading title="Where should your pay go?">
        Choose one of your wallets, or add another. You need to choose before your first payment,
        not today.
      </StepHeading>
      <PayoutWallet wallets={wallets} saved={wallet} />
      <div className="mt-8 flex gap-3">
        <Button variant={wallet ? "accent" : "primary"} asChild>
          <Link href="/welcome/email">{wallet ? "Continue" : "Skip for now"}</Link>
        </Button>
        <Button variant="ghost" asChild>
          <Link href="/welcome">Back</Link>
        </Button>
      </div>
    </>
  );
}
