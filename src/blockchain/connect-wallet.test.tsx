import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import { expect, it } from "vitest";
import { createConfig, createConnector, http, WagmiProvider } from "wagmi";
import { bscTestnet } from "wagmi/chains";
import { ConnectWallet } from "./connect-wallet";

const wallet = (id: string, name: string) =>
  createConnector(() => ({
    id,
    name,
    type: "injected",
    connect: async () => ({ accounts: [], chainId: 97 }) as never,
    disconnect: async () => {},
    getAccounts: async () => [],
    getChainId: async () => 97,
    getProvider: async () => ({}),
    isAuthorized: async () => false,
    onAccountsChanged: () => {},
    onChainChanged: () => {},
    onDisconnect: () => {},
  }));

it("lists a wallet once, also when it announces itself twice", () => {
  const config = createConfig({
    chains: [bscTestnet],
    connectors: [
      wallet("io.metamask", "MetaMask"),
      wallet("io.metamask", "MetaMask"),
      wallet("com.other", "Other Wallet"),
    ],
    transports: { [bscTestnet.id]: http() },
  });
  render(
    <WagmiProvider config={config} reconnectOnMount={false}>
      <QueryClientProvider client={new QueryClient()}>
        <ConnectWallet />
      </QueryClientProvider>
    </WagmiProvider>,
  );
  expect(screen.getAllByRole("button").map((b) => b.textContent)).toEqual([
    "MetaMaskFound in this browser",
    "Other WalletFound in this browser",
  ]);
});
