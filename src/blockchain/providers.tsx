"use client";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ZamaProvider } from "@zama-fhe/react-sdk";
import { createConfig as createZamaConfig } from "@zama-fhe/react-sdk/wagmi";
import { web } from "@zama-fhe/sdk/web";
import { type ReactNode, useState } from "react";
import { createConfig, http, injected, WagmiProvider } from "wagmi";
import { clientEnv } from "@/env/client";
import { chain, zamaChain } from "./network";

const rpcUrl = clientEnv.NEXT_PUBLIC_BNB_TESTNET_RPC_URL ?? zamaChain.network;

const wagmiConfig = createConfig({
  chains: [chain],
  connectors: [injected()],
  transports: { [chain.id]: http(rpcUrl) },
  ssr: true,
});

// Module level on purpose: a new config on re-render would reset the SDK and its permits.
const zamaConfig = createZamaConfig({
  wagmiConfig,
  chains: [{ ...zamaChain, network: rpcUrl }],
  relayers: { [zamaChain.id]: web() },
});

/** Wallet and encryption context. Mounted by the signed-in workspaces only. */
export function BlockchainProviders({ children }: { children: ReactNode }) {
  const [queryClient] = useState(() => new QueryClient());

  return (
    <WagmiProvider config={wagmiConfig}>
      <QueryClientProvider client={queryClient}>
        <ZamaProvider config={zamaConfig}>{children}</ZamaProvider>
      </QueryClientProvider>
    </WagmiProvider>
  );
}
