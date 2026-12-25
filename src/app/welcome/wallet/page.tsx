import type { Metadata } from "next";
import Link from "next/link";
import { BlockchainProviders } from "@/blockchain/providers";
import { ActionButton } from "@/components/action-button";
import { StepHeading } from "@/components/step-heading";
import { Button } from "@/components/ui/button";
import { ProgressBar } from "@/components/ui/progress-bar";
import { completeWelcome } from "@/features/profile/actions";
import { LinkWallet } from "@/features/wallets/link-wallet";
import { getPersonalWallet } from "@/features/wallets/queries";
import { requireSession } from "@/server/auth/session";

export const metadata: Metadata = { title: "Your wallet" };

export default async function WelcomeWalletPage() {
  const { userId } = await requireSession();
  const wallet = await getPersonalWallet(userId);
  return (
    <>
      <ProgressBar label="Step 2 of 2" value={2} max={2} className="mb-8" />
      <StepHeading title="Where should your pay go?">
        Connect the wallet you want to be paid to. You need one before your first payment, not
        today.
      </StepHeading>
      <BlockchainProviders>
        <LinkWallet owner={{ kind: "person", id: userId }} saved={wallet} />
      </BlockchainProviders>
      <div className="mt-8 flex gap-3">
        <ActionButton
          variant={wallet ? "accent" : "primary"}
          action={completeWelcome}
          pendingLabel="Opening…"
        >
          {wallet ? "Go to my portal" : "Skip for now"}
        </ActionButton>
        <Button variant="ghost" asChild>
          <Link href="/welcome">Back</Link>
        </Button>
      </div>
    </>
  );
}
