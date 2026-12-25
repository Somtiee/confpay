"use client";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { type ReactNode, useState } from "react";
import { createConfig, http, injected, WagmiProvider } from "wagmi";
import { walletConnect } from "wagmi/connectors";
import { clientEnv } from "@/env/client";
import { chain, zamaChain } from "./network";

export const rpcUrl = clientEnv.NEXT_PUBLIC_BNB_TESTNET_RPC_URL ?? zamaChain.network;
const projectId = clientEnv.NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID;

/** Browser wallets announce themselves (EIP-6963), so each installed one appears by name. */
export const wagmiConfig = createConfig({
  chains: [chain],
  connectors: [
    injected(),
    ...(projectId
      ? [
          walletConnect({
            projectId,
            metadata: {
              name: "CONFPAY",
              description: "Confidential payroll on BNB Smart Chain testnet",
              url: clientEnv.NEXT_PUBLIC_SITE_URL,
              icons: [
                new URL("/brand/confpay-mark-light.png", clientEnv.NEXT_PUBLIC_SITE_URL).toString(),
              ],
            },
          }),
        ]
      : []),
  ],
  transports: { [chain.id]: http(rpcUrl) },
  ssr: true,
});

/** Everything needed to connect a wallet and ask it for a signature. */
export function WalletProviders({ children }: { children: ReactNode }) {
  const [queryClient] = useState(() => new QueryClient());
  return (
    <WagmiProvider config={wagmiConfig}>
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    </WagmiProvider>
  );
}
