"use client";

import { Wallet } from "lucide-react";
import { useSyncExternalStore } from "react";
import { useConnect, useConnection, useConnectors, useDisconnect, useSwitchChain } from "wagmi";
import { Button } from "@/components/ui/button";
import { chain } from "./network";

const subscribe = () => () => {};

export function WalletButton() {
  // The server cannot know about a browser wallet, so the first render must not depend on one.
  const hydrated = useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  );
  const connection = useConnection();
  const connectors = useConnectors();
  const connect = useConnect();
  const disconnect = useDisconnect();
  const switchChain = useSwitchChain();

  if (!hydrated) {
    return (
      <Button variant="outline" size="sm" disabled>
        <Wallet aria-hidden /> Connect wallet
      </Button>
    );
  }

  const error = connect.error ?? switchChain.error;
  const connector = connectors[0];

  return (
    <div className="flex items-center gap-3">
      <p role="status" className="max-w-56 truncate text-sm text-danger empty:hidden">
        {error ? describeError(error) : null}
      </p>
      {!connection.address ? (
        <Button
          variant="outline"
          size="sm"
          disabled={connect.isPending || !connector}
          onClick={() => connector && connect.mutate({ connector, chainId: chain.id })}
        >
          <Wallet aria-hidden /> {connect.isPending ? "Connecting…" : "Connect wallet"}
        </Button>
      ) : connection.chainId !== chain.id ? (
        <Button
          size="sm"
          disabled={switchChain.isPending}
          onClick={() => switchChain.mutate({ chainId: chain.id })}
        >
          Switch to {chain.name}
        </Button>
      ) : (
        <Button
          variant="outline"
          size="sm"
          onClick={() => disconnect.mutate({})}
          aria-label={`Disconnect wallet ${connection.address}`}
        >
          <Wallet aria-hidden />
          <span className="font-mono">
            {connection.address.slice(0, 6)}…{connection.address.slice(-4)}
          </span>
        </Button>
      )}
    </div>
  );
}

function describeError(error: Error) {
  if (error.name === "ConnectorNotFoundError" || error.name === "ProviderNotFoundError") {
    return "No browser wallet found";
  }
  if (error.name === "UserRejectedRequestError") return "Request declined in your wallet";
  return "Your wallet could not connect";
}
