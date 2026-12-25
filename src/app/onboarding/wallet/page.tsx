import type { Metadata } from "next";
import { ActionButton } from "@/components/action-button";
import { StepHeading } from "@/components/step-heading";
import { Card } from "@/components/ui/card";
import { continueFrom } from "@/features/organisation/actions";
import { requireOrganisationInSetup } from "@/features/organisation/queries";
import { TreasuryWallet } from "@/features/wallets/treasury-wallet";

export const metadata: Metadata = { title: "Treasury wallet" };

export default async function WalletStep() {
  const { organisation } = await requireOrganisationInSetup();
  const { id } = organisation.details;
  return (
    <>
      <StepHeading title="Which wallet pays people?">
        Your treasury, on BNB Smart Chain testnet. It can be the wallet you signed in with or a
        separate one, but it always needs its own signature. You can do this later.
      </StepHeading>
      <Card className="p-5">
        <TreasuryWallet organisationId={id} treasury={organisation.treasury} />
      </Card>
      <ActionButton
        className="mt-6"
        action={continueFrom.bind(null, id, "wallet")}
        pendingLabel="Continuing…"
      >
        {organisation.treasury ? "Continue" : "Skip for now"}
      </ActionButton>
    </>
  );
}
