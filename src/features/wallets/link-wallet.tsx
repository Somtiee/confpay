"use client";

import { useState, useTransition } from "react";
import { useConnection, useSignMessage } from "wagmi";
import { WalletButton } from "@/blockchain/wallet-button";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { submitAction } from "@/lib/submit-action";
import { linkOrganisationWallet, linkPersonalWallet } from "./actions";
import { walletMessage, type WalletOwner } from "./message";

/** Connects a browser wallet and saves its address, once the wallet has signed for it. */
export function LinkWallet({ owner, saved }: { owner: WalletOwner; saved: string | null }) {
  const { address } = useConnection();
  const sign = useSignMessage();
  const [message, setMessage] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const isSaved = address !== undefined && address.toLowerCase() === saved?.toLowerCase();

  const link = () =>
    startTransition(async () => {
      setMessage(null);
      const issuedAt = new Date().toISOString();
      let signature: string;
      try {
        signature = await sign.mutateAsync({ message: walletMessage(owner, issuedAt) });
      } catch {
        setMessage("Your wallet did not sign. Nothing was saved.");
        return;
      }
      const proof = { address: address!, issuedAt, signature };
      const result = await submitAction(
        owner.kind === "person"
          ? linkPersonalWallet(proof)
          : linkOrganisationWallet(owner.id, proof),
      );
      if (result && !result.ok) setMessage(result.message);
    });

  return (
    <div className="space-y-4">
      {saved ? (
        <div className="rounded-md bg-muted px-4 py-3 text-sm">
          <p className="font-medium">Saved wallet</p>
          <p className="font-mono text-xs break-all text-muted-foreground">{saved}</p>
        </div>
      ) : null}
      {message ? (
        <Alert role="alert" variant="danger">
          {message}
        </Alert>
      ) : null}
      <div className="flex flex-wrap items-center gap-3">
        <WalletButton />
        {address && !isSaved ? (
          <Button size="sm" onClick={link} disabled={pending}>
            {pending
              ? "Check your wallet…"
              : saved
                ? "Use this wallet instead"
                : "Save this wallet"}
          </Button>
        ) : null}
      </div>
      <p className="text-sm text-muted-foreground">
        Your wallet will ask for a signature. It costs nothing and moves no funds. We never ask for
        a recovery phrase.
      </p>
    </div>
  );
}
