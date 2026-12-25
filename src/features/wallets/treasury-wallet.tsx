"use client";

import { useState } from "react";
import { WalletSigner } from "@/blockchain/wallet-signer";
import { StatusBadge } from "@/components/ui/status-badge";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";
import { formatDate } from "@/lib/format-date";
import { prepareTreasury, saveTreasury } from "./actions";

export type Treasury = { address: string; verifiedAt: string | null };

export function TreasuryAddress({ treasury }: { treasury: Treasury }) {
  return (
    <div className="space-y-2 text-sm">
      <p className="font-mono text-xs break-all">{treasury.address}</p>
      {treasury.verifiedAt ? (
        <StatusBadge tone="success">Verified {formatDate(treasury.verifiedAt)}</StatusBadge>
      ) : (
        <StatusBadge tone="warning">Needs a signature before it can be used</StatusBadge>
      )}
    </div>
  );
}

/** Registers the wallet an organisation pays from, by its own signature. */
export function TreasuryWallet({
  organisationId,
  treasury,
}: {
  organisationId: string;
  treasury: Treasury | null;
}) {
  const [changing, setChanging] = useState(treasury === null);
  const toast = useToast();

  return (
    <div className="space-y-5">
      {treasury ? <TreasuryAddress treasury={treasury} /> : null}
      {changing ? (
        <WalletSigner
          label="Register as treasury"
          prepare={prepareTreasury.bind(null, organisationId)}
          submit={saveTreasury.bind(null, organisationId)}
          onDone={() => {
            setChanging(false);
            toast({ tone: "success", title: "Treasury wallet registered" });
          }}
          known={treasury?.verifiedAt ? [treasury.address] : []}
          knownNote="This wallet is already the treasury. Switch accounts in your wallet to register another."
        />
      ) : (
        <Button variant="outline" onClick={() => setChanging(true)}>
          {treasury?.verifiedAt ? "Change treasury" : "Verify a treasury"}
        </Button>
      )}
    </div>
  );
}
