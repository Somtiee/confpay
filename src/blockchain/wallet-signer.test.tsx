import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { UserRejectedRequestError } from "viem";
import { expect, it, vi } from "vitest";
import { createConfig, createConnector, http, WagmiProvider } from "wagmi";
import { bsc, bscTestnet } from "wagmi/chains";
import { WalletSigner } from "./wallet-signer";

const FIRST = "0x52908400098527886E0F7030069857D2E4169EE7";
const SECOND = "0x8617E340B3D01FA5F11F306F4090FD50E238070D";

/** A wallet found in the browser, with its popup answered by the test. */
function fakeWallet({ chainId = 97, sign = async () => "0xsigned" } = {}) {
  let announce: (accounts: string[]) => void;
  const connector = createConnector((config) => ({
    id: "com.example",
    name: "Example Wallet",
    type: "injected",
    connect: async () => ({ accounts: [FIRST], chainId }) as never,
    disconnect: async () => {},
    getAccounts: async () => [FIRST],
    getChainId: async () => chainId,
    getProvider: async () => ({
      request: async ({ method }: { method: string }) => {
        if (method === "personal_sign") return sign();
        throw new Error(method);
      },
    }),
    isAuthorized: async () => false,
    onAccountsChanged: (accounts) => config.emitter.emit("change", { accounts: accounts as never }),
    onChainChanged: () => {},
    onDisconnect: () => {},
    setup: async () => {
      announce = (accounts) => config.emitter.emit("change", { accounts: accounts as never });
    },
  }));
  return { connector, switchTo: (account: string) => announce([account]) };
}

function show(
  wallet: ReturnType<typeof fakeWallet> | null,
  props: Partial<Parameters<typeof WalletSigner>[0]> = {},
) {
  const config = createConfig({
    chains: [bscTestnet, bsc],
    connectors: wallet ? [wallet.connector] : [],
    transports: { [bscTestnet.id]: http(), [bsc.id]: http() },
    multiInjectedProviderDiscovery: false,
    storage: null,
  });
  const prepare = vi.fn(async (address: string) => ({
    ok: true as const,
    data: { message: `for ${address}` },
  }));
  const submit = vi.fn(async () => ({ ok: true as const, data: undefined }));
  const onDone = vi.fn();
  render(
    <WagmiProvider config={config}>
      <QueryClientProvider client={new QueryClient()}>
        <WalletSigner
          label="Sign in"
          prepare={prepare}
          submit={submit as never}
          onDone={onDone}
          {...props}
        />
      </QueryClientProvider>
    </WagmiProvider>,
  );
  return { prepare, submit, onDone, user: userEvent.setup() };
}

it("connects, signs and hands the signature to the server", async () => {
  const { user, prepare, submit, onDone } = show(fakeWallet());
  await user.click(await screen.findByRole("button", { name: /Example Wallet/ }));
  expect(await screen.findByText(FIRST)).toBeVisible();
  expect(screen.getByText("BNB Smart Chain testnet")).toBeVisible();
  // Connecting alone tells the server nothing.
  expect(prepare).not.toHaveBeenCalled();
  await user.click(screen.getByRole("button", { name: "Sign in" }));
  await waitFor(() => expect(onDone).toHaveBeenCalled());
  expect(submit).toHaveBeenCalledWith({ message: `for ${FIRST}`, signature: "0xsigned" });
});

it("explains a declined signature and lets the person try again", async () => {
  const sign = async () => {
    throw new UserRejectedRequestError(new Error("no"));
  };
  const { user, submit } = show(fakeWallet({ sign }));
  await user.click(await screen.findByRole("button", { name: /Example Wallet/ }));
  await user.click(await screen.findByRole("button", { name: "Sign in" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("You declined it in your wallet.");
  expect(screen.getByRole("button", { name: "Sign in" })).toBeEnabled();
  expect(submit).not.toHaveBeenCalled();
});

it("shows what the server refused", async () => {
  const { user, onDone } = show(fakeWallet(), {
    submit: async () => ({ ok: false, message: "That request has expired." }),
  });
  await user.click(await screen.findByRole("button", { name: /Example Wallet/ }));
  await user.click(await screen.findByRole("button", { name: "Sign in" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("That request has expired.");
  expect(onDone).not.toHaveBeenCalled();
});

it("follows the wallet to another account", async () => {
  const wallet = fakeWallet();
  const { user, prepare } = show(wallet);
  await user.click(await screen.findByRole("button", { name: /Example Wallet/ }));
  await screen.findByText(FIRST);
  wallet.switchTo(SECOND);
  await screen.findByText(SECOND);
  await user.click(screen.getByRole("button", { name: "Sign in" }));
  await waitFor(() => expect(prepare).toHaveBeenCalledWith(SECOND));
});

it("points out another network without standing in the way", async () => {
  const { user } = show(fakeWallet({ chainId: 56 }));
  await user.click(await screen.findByRole("button", { name: /Example Wallet/ }));
  expect(await screen.findByText("Your wallet is on another network")).toBeVisible();
  expect(screen.getByRole("button", { name: "Switch to testnet" })).toBeEnabled();
  expect(screen.getByRole("button", { name: "Sign in" })).toBeEnabled();
});

it("does not offer to add a wallet twice, and can let go of it", async () => {
  const { user } = show(fakeWallet(), { known: [FIRST.toLowerCase()], knownNote: "Already yours" });
  await user.click(await screen.findByRole("button", { name: /Example Wallet/ }));
  expect(await screen.findByText("Already yours")).toBeVisible();
  expect(screen.queryByRole("button", { name: "Sign in" })).toBeNull();
  await user.click(screen.getByRole("button", { name: "Use another wallet" }));
  expect(await screen.findByRole("button", { name: /Example Wallet/ })).toBeVisible();
});

it("helps someone without a wallet", async () => {
  show(null);
  expect(await screen.findByText("No wallet found in this browser")).toBeVisible();
  expect(screen.getByRole("link", { name: "Get MetaMask" })).toHaveAttribute(
    "href",
    "https://metamask.io/download",
  );
});
