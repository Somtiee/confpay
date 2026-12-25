"use client";

import { Wallet } from "lucide-react";
import { useSyncExternalStore } from "react";
import { useConnect, useConnection, useConnectors, useDisconnect, useSwitchChain } from "wagmi";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";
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
  const toast = useToast();
  const onError = (error: Error) => toast({ tone: "danger", ...describeError(error) });
  const connect = useConnect({ mutation: { onError } });
  const switchChain = useSwitchChain({ mutation: { onError } });
  const disconnect = useDisconnect();

  if (!hydrated) {
    return (
      <Button variant="outline" size="sm" disabled>
        <Wallet aria-hidden /> Connect wallet
      </Button>
    );
  }

  const connector = connectors[0];

  if (!connection.address) {
    return (
      <Button
        variant="outline"
        size="sm"
        disabled={connect.isPending || !connector}
        onClick={() => connector && connect.mutate({ connector, chainId: chain.id })}
      >
        <Wallet aria-hidden /> {connect.isPending ? "Connecting…" : "Connect wallet"}
      </Button>
    );
  }
  if (connection.chainId !== chain.id) {
    return (
      <Button
        size="sm"
        disabled={switchChain.isPending}
        onClick={() => switchChain.mutate({ chainId: chain.id })}
      >
        Switch network
      </Button>
    );
  }
  return (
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
  );
}

function describeError(error: Error) {
  if (error.name === "ConnectorNotFoundError" || error.name === "ProviderNotFoundError") {
    return {
      title: "No browser wallet found",
      description: "Install a wallet extension such as MetaMask, then reload this page.",
    };
  }
  if (error.name === "UserRejectedRequestError") {
    return { title: "Request declined", description: "You declined it in your wallet." };
  }
  return { title: "Your wallet could not connect", description: "Unlock it and try again." };
}
