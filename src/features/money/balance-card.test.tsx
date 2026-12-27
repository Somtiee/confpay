import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, it, vi } from "vitest";
import { BalanceCard } from "./balance-card";

/* The wallet is a stand-in. What is tested is what the card shows for each of its answers. */

const MINE = "0x55E8C6Be5731E430AB198BC76186fE5DE3D9E1C6";
const world = vi.hoisted(() => ({
  connected: undefined as string | undefined,
  unlock: vi.fn(),
  holdings: {} as Record<string, unknown>,
}));
vi.mock("wagmi", () => ({
  useConnection: () => ({ address: world.connected, chainId: 97 }),
}));
vi.mock("@/blockchain/connect-wallet", () => ({ ConnectWallet: () => <button>Connect</button> }));
vi.mock("@/blockchain/network-status", () => ({ NetworkStatus: () => null }));
vi.mock("@/blockchain/providers", () => ({
  ConfidentialProvider: ({ children }: { children: React.ReactNode }) => children,
}));
vi.mock("@/blockchain/use-confidential-money", () => ({
  useConfidentialWallet: () => ({ isUnlocked: async () => false, unlock: world.unlock }),
  useHoldings: (_owner: string, open: boolean) => ({
    unreachable: false,
    refresh: async () => undefined,
    ...world.holdings,
    balance: open ? world.holdings.balance : { refetch: async () => undefined },
  }),
}));
vi.mock("@/lib/use-hydrated", () => ({ useHydrated: () => true }));

const page = () => document.body.textContent;
const open = async () => {
  render(<BalanceCard address={MINE} />);
  await userEvent.click(screen.getByRole("button", { name: "Open balance" }));
};

beforeEach(() => {
  world.connected = MINE;
  world.unlock.mockReset().mockResolvedValue(undefined);
  world.holdings = { hasConfidential: true, balance: { data: 1_250_500_000n } };
});

it("shows nothing until it is asked, then the balance, then nothing again", async () => {
  await open();
  expect(await screen.findByText("Balance available.")).toBeVisible();
  expect(page()).toContain("1,250.50");
  await userEvent.click(screen.getByRole("button", { name: "Hide balance" }));
  expect(screen.getByText("Balance encrypted.")).toBeVisible();
  expect(page()).not.toContain("1,250.50");
});

it("says that it asks for access, and that it is decrypting", async () => {
  let agree = () => undefined as void;
  world.unlock.mockReturnValue(new Promise<void>((resolve) => (agree = resolve)));
  world.holdings.balance = {};
  await open();
  expect(await screen.findByText("Requesting authorized access.")).toBeVisible();
  await act(async () => agree());
  expect(await screen.findByText("Decrypting.")).toBeVisible();
});

it("shows no figure when the wallet or the network refuses", async () => {
  world.unlock.mockRejectedValueOnce(new Error("no"));
  await open();
  expect(await screen.findByText("Access unavailable.")).toBeVisible();
  expect(screen.getByRole("alert")).toBeVisible();
  expect(page()).not.toContain("1,250.50");

  // The signature is given now, and the decryption itself is refused, with a stale figure around.
  world.holdings.balance = {
    isError: true,
    error: new Error("not authorized"),
    data: 1_250_500_000n,
    refetch: async () => undefined,
  };
  await userEvent.click(screen.getByRole("button", { name: "Try again" }));
  expect(await screen.findByText("Access unavailable.")).toBeVisible();
  expect(page()).not.toContain("1,250.50");
});

it("tells never having held any from being unable to open it", async () => {
  world.holdings = { hasConfidential: false, balance: {} };
  await open();
  expect(await screen.findByText("Nothing yet")).toBeVisible();
  expect(world.unlock).not.toHaveBeenCalled();
});

it("covers the balance when its reader leaves the tab", async () => {
  await open();
  await screen.findByText("Balance available.");
  const state = vi.spyOn(document, "visibilityState", "get").mockReturnValue("hidden");
  act(() => void document.dispatchEvent(new Event("visibilitychange")));
  state.mockRestore();
  expect(screen.getByText("Balance encrypted.")).toBeVisible();
  expect(page()).not.toContain("1,250.50");
});

it("offers nothing to open to another wallet, or without one", () => {
  world.connected = "0xe00EafC1008eA03a1f6CE079E23E9cEE243616B3";
  const { rerender } = render(<BalanceCard address={MINE} />);
  expect(screen.queryByRole("button", { name: "Open balance" })).toBeNull();
  rerender(<BalanceCard address={null} />);
  expect(screen.getByRole("link", { name: /Choose a wallet/ })).toHaveAttribute(
    "href",
    "/app/employee/wallet",
  );
});
