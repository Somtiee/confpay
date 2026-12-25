import type { Metadata } from "next";
import { BlockchainProviders } from "@/blockchain/providers";
import { ActionButton } from "@/components/action-button";
import { StepHeading } from "@/components/step-heading";
import { Card } from "@/components/ui/card";
import { continueFrom } from "@/features/organisation/actions";
import { requireOrganisationInSetup } from "@/features/organisation/queries";
import { LinkWallet } from "@/features/wallets/link-wallet";

export const metadata: Metadata = { title: "Payment wallet" };

export default async function WalletStep() {
  const { organisation } = await requireOrganisationInSetup();
  const { id } = organisation.details;
  return (
    <>
      <StepHeading title="Which wallet pays people?">
        Payroll will be paid from it, on BNB Smart Chain testnet. You can look around without one.
      </StepHeading>
      <Card className="p-5">
        <BlockchainProviders>
          <LinkWallet owner={{ kind: "organisation", id }} saved={organisation.wallet} />
        </BlockchainProviders>
      </Card>
      <ActionButton
        className="mt-6"
        action={continueFrom.bind(null, id, "wallet")}
        pendingLabel="Continuing…"
      >
        {organisation.wallet ? "Continue" : "Skip for now"}
      </ActionButton>
    </>
  );
}
