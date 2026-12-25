"use client";

import { ZamaProvider } from "@zama-fhe/react-sdk";
import { createConfig as createZamaConfig } from "@zama-fhe/react-sdk/wagmi";
import { web } from "@zama-fhe/sdk/web";
import type { ReactNode } from "react";
import { zamaChain } from "./network";
import { rpcUrl, wagmiConfig, WalletProviders } from "./wallet-providers";

// Module level on purpose: a new config on re-render would reset the SDK and its permits.
const zamaConfig = createZamaConfig({
  wagmiConfig,
  chains: [{ ...zamaChain, network: rpcUrl }],
  relayers: { [zamaChain.id]: web() },
});

/**
 * Wallet and encryption context, for screens that encrypt or decrypt amounts. The rest use
 * WalletProviders, which is much smaller.
 */
export function BlockchainProviders({ children }: { children: ReactNode }) {
  return (
    <WalletProviders>
      <ZamaProvider config={zamaConfig}>{children}</ZamaProvider>
    </WalletProviders>
  );
}
