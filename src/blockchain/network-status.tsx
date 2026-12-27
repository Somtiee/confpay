"use client";

import { useConnection, useSwitchChain } from "wagmi";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { useHydrated } from "@/lib/use-hydrated";
import { chain } from "./network";
import { walletError } from "./wallet-error";

function Dot({ tone }: { tone: "good" | "warning" | "idle" }) {
  return (
    <span aria-hidden className="relative flex size-2">
      {tone === "good" ? (
        <span className="absolute inset-0 rounded-full bg-success motion-safe:animate-ping motion-safe:[animation-duration:2.6s]" />
      ) : null}
      <span
        className={cn(
          "relative size-2 rounded-full",
          { good: "bg-success", warning: "bg-warning", idle: "bg-input" }[tone],
        )}
      />
    </span>
  );
}

/** Which network the wallet is on. Signing in works on any; money only moves on the right one. */
export function NetworkStatus() {
  const { chainId } = useConnection();
  const switchChain = useSwitchChain();
  const right = chainId === chain.id;

  return (
    <div className="flex min-h-9 flex-wrap items-center justify-between gap-x-3 gap-y-1 text-sm">
      <span className="flex items-center gap-2">
        <Dot tone={right ? "good" : "warning"} />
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
          Signing in works from here. Moving money needs BNB Smart Chain testnet.
        </p>
      )}
    </div>
  );
}

/** The same in a line, for the frame around the app. A disconnected wallet is not a problem there. */
export function NetworkIndicator({ className }: { className?: string }) {
  const connection = useConnection();
  // A part of the page that arrives late may find the wallet already back.
  const chainId = useHydrated() ? connection.chainId : undefined;
  const [tone, label] =
    chainId === undefined
      ? (["idle", "Wallet not connected"] as const)
      : chainId === chain.id
        ? (["good", "BNB testnet"] as const)
        : (["warning", "Other network"] as const);
  return (
    <span className={cn("flex items-center gap-2 text-xs text-muted-foreground", className)}>
      <Dot tone={tone} /> {label}
    </span>
  );
}
