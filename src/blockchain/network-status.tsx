"use client";

import { useConnection, useSwitchChain } from "wagmi";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { chain } from "./network";
import { walletError } from "./wallet-error";

/** Which network the wallet is on. Signing works on any; payments will need the right one. */
export function NetworkStatus() {
  const { chainId } = useConnection();
  const switchChain = useSwitchChain();
  const right = chainId === chain.id;

  return (
    <div className="flex min-h-9 flex-wrap items-center justify-between gap-x-3 gap-y-1 text-sm">
      <span className="flex items-center gap-2">
        <span
          aria-hidden
          className={cn("size-2 rounded-full", right ? "bg-success" : "bg-warning")}
        />
        {right ? "BNB Smart Chain testnet" : "Your wallet is on another network"}
      </span>
      {right ? null : (
        <Button
          variant="outline"
          size="sm"
          disabled={switchChain.isPending}
          onClick={() => switchChain.mutate({ chainId: chain.id })}
        >
          {switchChain.isPending ? "Check your wallet…" : "Switch to testnet"}
        </Button>
      )}
      {right ? null : (
        <p role="status" className="basis-full text-muted-foreground">
          {switchChain.error ? `${walletError(switchChain.error).title}. ` : ""}
          You can sign now and switch later. Payments will need BNB Smart Chain testnet.
        </p>
      )}
    </div>
  );
}
