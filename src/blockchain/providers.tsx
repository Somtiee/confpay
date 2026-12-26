"use client";

import { ZamaProvider } from "@zama-fhe/react-sdk";
import { createConfig as createZamaConfig } from "@zama-fhe/react-sdk/wagmi";
import { web } from "@zama-fhe/sdk/web";
import type { ReactNode } from "react";
import { credentialStore } from "./credential-store";
import { zamaChain } from "./network";
import { rpcUrl, wagmiConfig } from "./wallet-providers";

// Module level on purpose: a new config on re-render would reset the SDK and its permits.
const zamaConfig = createZamaConfig({
  wagmiConfig,
  chains: [{ ...zamaChain, network: rpcUrl }],
  relayers: { [zamaChain.id]: web() },
  storage: credentialStore,
  // A day is the shortest a permission to decrypt can last. It rarely outlives the tab anyway.
  transportKeyPairTTL: 86_400,
  permitTTL: 1,
});

/**
 * Encryption, for the screens that move or decrypt confidential money. Goes inside WalletProviders,
 * and only around those screens: it is much larger.
 */
export function ConfidentialProvider({ children }: { children: ReactNode }) {
  return <ZamaProvider config={zamaConfig}>{children}</ZamaProvider>;
}
