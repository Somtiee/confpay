"use client";

import { ArrowLeftRight, Wallet } from "lucide-react";
import { type ReactNode, useState } from "react";
import { useConnection } from "wagmi";
import { ConnectWallet } from "@/blockchain/connect-wallet";
import { chain } from "@/blockchain/network";
import { NetworkStatus } from "@/blockchain/network-status";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { sameAddress, shortAddress } from "@/lib/address";
import { useHydrated } from "@/lib/use-hydrated";

/**
 * Shows its children only while one particular wallet is connected, on the right network, and
 * otherwise what to do about it. A convenience: what a wallet may really do is decided by its own
 * signature, by the server and by the network.
 */
export function WalletRequired({
  address,
  name,
  reason,
  before,
  children,
}: {
  address: string;
  /** What this wallet is to the reader, such as "the treasury wallet". */
  name: string;
  /** Completes "Connect the treasury wallet to …". */
  reason: string;
  /** Shown above what to do about it, while the wallet is not there. */
  before?: ReactNode;
  children: ReactNode;
}) {
  const hydrated = useHydrated();
  const { address: connected, chainId } = useConnection();
  const [open, setOpen] = useState(false);

  if (!hydrated) {
    return (
      <>
        {before}
        <div className="h-11" />
      </>
    );
  }
  if (connected && sameAddress(connected, address)) {
    if (chainId !== chain.id) return <NetworkStatus />;
    // Another account must never inherit what this one had opened.
    return <div key={connected}>{children}</div>;
  }
  return (
    <div className="space-y-3 text-sm">
      {before}
      {connected ? (
        <p className="flex gap-2.5">
          <ArrowLeftRight aria-hidden className="mt-0.5 size-4 shrink-0 text-warning" />
          <span>
            Your wallet is on <span className="font-mono text-xs">{shortAddress(connected)}</span>.
            Switch it to {name}, <span className="font-mono text-xs">{shortAddress(address)}</span>,
            to {reason}.
          </span>
        </p>
      ) : (
        <>
          <p className="text-muted-foreground">
            Connect {name}, <span className="font-mono text-xs">{shortAddress(address)}</span>, to{" "}
            {reason}.
          </p>
          <Button variant="outline" onClick={() => setOpen(true)}>
            <Wallet aria-hidden /> Connect wallet
          </Button>
        </>
      )}
      <Dialog open={open && !connected} onOpenChange={setOpen}>
        <DialogContent
          title="Connect a wallet"
          description={`Choose the one that holds ${shortAddress(address)}.`}
        >
          <ConnectWallet />
        </DialogContent>
      </Dialog>
    </div>
  );
}
