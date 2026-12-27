import {
  EncryptionFailedError,
  SigningRejectedError,
  TransactionOutcomeUnknownError,
} from "@zama-fhe/sdk";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { CommandCentre } from "./command-centre";
import type { Attempt } from "./execution-state";
import { type Payee, toPayee } from "./payee";

/* The wallet and the server here are stand-ins. What is tested is what this screen does with their
   answers. The database tests cover the server's side, and docs/TESTNET_EVIDENCE.md the real thing. */

const TREASURY = "0x4e4714E22a38C002e52Da85215Cb3512fc8E915f";
const HASH = `0x${"1".repeat(64)}` as const;
const AMOUNT = `0x${"2".repeat(64)}` as const;
const world = vi.hoisted(() => ({
  connected: "0x4e4714E22a38C002e52Da85215Cb3512fc8E915f" as string | undefined,
  chainId: 97,
  wallet: {
    isUnlocked: vi.fn(),
    unlock: vi.fn(),
    balance: vi.fn(),
    pay: vi.fn(),
    transferredAmount: vi.fn(),
  },
  server: {
    startTransfer: vi.fn(),
    markTransfer: vi.fn(),
    recordTransfer: vi.fn(),
    settleTransfer: vi.fn(),
    releaseTransfer: vi.fn(),
    checkTransfer: vi.fn(),
    checkReadiness: vi.fn(),
  },
  refresh: vi.fn(),
}));
vi.mock("./actions", () => world.server);
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: world.refresh }) }));
vi.mock("wagmi", () => ({
  useConnection: () => ({ address: world.connected, chainId: world.chainId }),
}));
vi.mock("@/blockchain/connect-wallet", () => ({ ConnectWallet: () => null }));
vi.mock("@/blockchain/network-status", () => ({
  NetworkStatus: () => <p>Your wallet is on another network</p>,
}));
vi.mock("@/blockchain/use-confidential-money", () => ({
  useConfidentialWallet: () => world.wallet,
  useHoldings: () => ({ balance: {}, hasConfidential: true }),
}));
vi.mock("@/lib/use-hydrated", () => ({ useHydrated: () => true }));

const PEOPLE = {
  ada: { address: "0x55E8C6Be5731E430AB198BC76186fE5DE3D9E1C6", name: "Ada", amount: 2_000_000n },
  ben: { address: "0xe00EafC1008eA03a1f6CE079E23E9cEE243616B3", name: "Ben", amount: 3_000_000n },
};
const payee = (id: keyof typeof PEOPLE, attempts: Attempt[] = []): Payee => {
  const counts = attempts.findLast(({ status }) => status !== "released");
  return toPayee(
    { id: "request-1", status: "authorised", expiresAt: "2999-01-01T00:00:00Z" },
    {
      id,
      ...PEOPLE[id],
      transfer: counts
        ? {
            id: counts.id,
            status: counts.status,
            hash: counts.hash,
            encryptedAmount: AMOUNT,
            blockNumber: 7,
            startedAt: counts.startedAt,
            confirmedAt: counts.confirmedAt,
            checked: counts.checkedAt !== null,
          }
        : null,
    },
    { [id]: attempts },
    { key: id },
  );
};
const attempt = (more: Partial<Attempt>): Attempt => ({
  id: "attempt-1",
  number: 1,
  status: "sending",
  step: null,
  hash: null,
  startedAt: "2026-12-26T10:00:00Z",
  startedBy: "Olu",
  submittedAt: null,
  confirmedAt: null,
  checkedAt: null,
  endedAt: null,
  because: null,
  problem: null,
  sentBy: null,
  fee: null,
  lastSeen: null,
  confirmations: null,
  lookedAt: null,
  events: [],
  ...more,
});
const paid = attempt({
  status: "confirmed",
  hash: HASH,
  confirmedAt: "2027-01-02T10:01:00Z",
  checkedAt: "2027-01-02T10:01:10Z",
  fee: 55_651_600_000_000n,
});

const check = (id: string, ok = true) => ({ id, label: id, ok, detail: `${id} detail` });
const ready = {
  ok: true,
  data: {
    checks: [check("signer"), check("approval")],
    payments: 2,
    fee: { each: "58000000000000", total: "116000000000000", held: "28000000000000000" },
    neverFunded: false,
  },
};

function show(payees: Payee[], more: Partial<Parameters<typeof CommandCentre>[0]> = {}) {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <CommandCentre
        name="January"
        payees={payees}
        treasury={TREASURY}
        requestId="request-1"
        sendable
        maySign
        current
        lookedAt={null}
        {...more}
      />
    </QueryClientProvider>,
  );
  return userEvent.setup();
}
const button = (name: string | RegExp) => screen.findByRole("button", { name });
async function payEveryone(user: ReturnType<typeof userEvent.setup>) {
  await user.click(await button(/Review and pay/));
  const go = await button("Continue to my wallet");
  await waitFor(() => expect(go).toBeEnabled());
  await user.click(go);
}

beforeEach(() => {
  window.location.hash = "";
  Object.assign(world, { connected: TREASURY, chainId: 97 });
  const { wallet, server } = world;
  vi.resetAllMocks();
  vi.spyOn(console, "warn").mockImplementation(() => {});
  wallet.isUnlocked.mockResolvedValue(true);
  wallet.balance.mockResolvedValue(10_000_000n);
  // A wallet that agrees, and a transfer that moves what it was told to.
  let moved = 0n;
  wallet.pay.mockImplementation(async ({ amount }, onStep) => {
    onStep({ step: "encrypting" });
    onStep({ step: "signing" });
    onStep({ step: "confirming", hash: HASH });
    moved = amount;
    return { hash: HASH, encryptedAmount: AMOUNT };
  });
  wallet.transferredAmount.mockImplementation(async () => moved);
  server.startTransfer.mockImplementation(async (id: keyof typeof PEOPLE) => ({
    ok: true,
    data: {
      id: `transfer-${id}`,
      from: TREASURY,
      to: PEOPLE[id].address,
      amount: String(PEOPLE[id].amount),
    },
  }));
  server.settleTransfer.mockResolvedValue({ ok: true, data: { state: "confirmed" } });
  server.checkReadiness.mockResolvedValue(ready);
  for (const name of ["markTransfer", "recordTransfer", "releaseTransfer", "checkTransfer"]) {
    server[name as "markTransfer"].mockResolvedValue({ ok: true, data: undefined });
  }
});

describe("paying", () => {
  it("shows who, where, how much and what is public before the wallet is asked", async () => {
    const user = show([payee("ada"), payee("ben")]);
    await user.click(await button("Review and pay 2 people"));
    const dialog = await screen.findByRole("dialog");
    for (const text of [PEOPLE.ada.address, PEOPLE.ben.address, TREASURY, /5\.00/]) {
      expect(within(dialog).getByText(text)).toBeInTheDocument();
    }
    expect(dialog).toHaveTextContent("2 separate transactions, not one");
    expect(dialog).toHaveTextContent("Everyone can see both wallet addresses");
    expect(dialog).toHaveTextContent("It has no value");
    expect(world.server.startTransfer).not.toHaveBeenCalled();
  });

  it("pays people one after another, reports every step and compares every amount", async () => {
    await payEveryone(show([payee("ada"), payee("ben")]));
    await waitFor(() => expect(world.server.checkTransfer).toHaveBeenCalledTimes(2));
    expect(world.wallet.pay.mock.calls.map(([payment]) => payment)).toEqual([
      { from: TREASURY, to: PEOPLE.ada.address, amount: 2_000_000n },
      { from: TREASURY, to: PEOPLE.ben.address, amount: 3_000_000n },
    ]);
    expect(world.server.markTransfer.mock.calls).toEqual([
      ["transfer-ada", "encrypting"],
      ["transfer-ada", "signing"],
      ["transfer-ben", "encrypting"],
      ["transfer-ben", "signing"],
    ]);
    expect(world.server.recordTransfer).toHaveBeenCalledWith("transfer-ada", HASH);
    expect(world.server.checkTransfer.mock.calls).toEqual([
      ["transfer-ada", true],
      ["transfer-ben", true],
    ]);
  });

  it("turns to the page of whoever is being paid", async () => {
    // Twenty to a page, so Ben is on the second.
    const others = Array.from({ length: 24 }, (_, index) => {
      const one = payee("ada", [paid]);
      return { ...one, key: `p${index}`, item: { ...one.item, id: `p${index}`, name: "Paid" } };
    });
    // A wallet that waits for its owner, as they do.
    world.wallet.pay.mockReturnValue(new Promise(() => {}));
    const user = show([...others, payee("ben")]);
    expect(screen.queryByText("Ben")).not.toBeInTheDocument();
    await payEveryone(user);
    expect(await screen.findByText("21 to 25 of 25")).toBeInTheDocument();
    const list = screen.getByRole("list", { name: "People to pay" });
    expect(within(list).getByText("Ben")).toBeInTheDocument();
  });

  it("asks once, however often the button is pressed", async () => {
    const user = show([payee("ada")]);
    await user.click(await button("Review and pay Ada"));
    const go = await button("Continue to my wallet");
    await waitFor(() => expect(go).toBeEnabled());
    await user.dblClick(go);
    await waitFor(() => expect(world.server.checkTransfer).toHaveBeenCalled());
    expect(world.server.startTransfer).toHaveBeenCalledTimes(1);
    expect(world.wallet.pay).toHaveBeenCalledTimes(1);
  });

  it("stops at a declined signature, and frees that payment only", async () => {
    world.wallet.pay.mockImplementation(async (_, onStep) => {
      onStep({ step: "encrypting" });
      onStep({ step: "signing" });
      throw new SigningRejectedError("no");
    });
    await payEveryone(show([payee("ada"), payee("ben")]));
    expect(await screen.findByText("Declined in your wallet")).toBeInTheDocument();
    expect(world.server.releaseTransfer.mock.calls).toEqual([
      ["transfer-ada", { because: "declined", problem: "signing_rejected" }],
    ]);
    expect(world.server.startTransfer).toHaveBeenCalledTimes(1);
    expect(world.server.checkTransfer).not.toHaveBeenCalled();
  });

  it("frees a payment that could not be encrypted, as the wallet was never asked", async () => {
    world.wallet.pay.mockImplementation(async (_, onStep) => {
      onStep({ step: "encrypting" });
      throw new EncryptionFailedError("the relayer is down");
    });
    await payEveryone(show([payee("ada")]));
    await screen.findByText("The amount could not be encrypted");
    expect(world.server.releaseTransfer).toHaveBeenCalledWith("transfer-ada", {
      because: "not_asked",
      problem: "encryption_failed",
    });
  });

  it("frees nothing when it cannot know whether the wallet sent it", async () => {
    world.wallet.pay.mockImplementation(async (_, onStep) => {
      onStep({ step: "encrypting" });
      onStep({ step: "signing" });
      throw new Error("the wallet closed the connection");
    });
    await payEveryone(show([payee("ada"), payee("ben")]));
    await screen.findByRole("alert");
    expect(world.server.releaseTransfer).not.toHaveBeenCalled();
    expect(world.server.startTransfer).toHaveBeenCalledTimes(1);
  });

  it("lets the server find out about a transaction whose result it did not see", async () => {
    world.wallet.pay.mockImplementation(async (_, onStep) => {
      onStep({ step: "signing" });
      onStep({ step: "confirming", hash: HASH });
      throw new TransactionOutcomeUnknownError("timed out", HASH);
    });
    await payEveryone(show([payee("ada")]));
    await screen.findByText("The result is not known yet");
    expect(world.server.settleTransfer).toHaveBeenCalledWith("transfer-ada", HASH);
    expect(world.server.releaseTransfer).not.toHaveBeenCalled();
  });

  it("does not call it paid when another amount moved, and stops", async () => {
    world.wallet.transferredAmount.mockResolvedValue(0n);
    await payEveryone(show([payee("ada"), payee("ben")]));
    expect(await screen.findByText("Another amount moved")).toBeInTheDocument();
    expect(world.server.checkTransfer.mock.calls).toEqual([["transfer-ada", false]]);
    expect(world.server.startTransfer).toHaveBeenCalledTimes(1);
  });

  it("sends nothing when the treasury cannot cover everyone", async () => {
    world.wallet.balance.mockResolvedValue(4_000_000n);
    await payEveryone(show([payee("ada"), payee("ben")]));
    expect(await screen.findByText(/It is 1\.00 cUSDCMock short/)).toBeInTheDocument();
    expect(world.server.startTransfer).not.toHaveBeenCalled();
  });

  it("does not send something else than what is on the page", async () => {
    world.server.startTransfer.mockResolvedValue({
      ok: true,
      data: { id: "t", from: TREASURY, to: PEOPLE.ben.address, amount: "2000000" },
    });
    await payEveryone(show([payee("ada")]));
    await screen.findByText("This payment changed");
    expect(world.wallet.pay).not.toHaveBeenCalled();
    expect(world.server.releaseTransfer).toHaveBeenCalledWith("t", {
      because: "not_asked",
      problem: "payment_changed",
    });
  });

  it("cannot go ahead while something on the checklist is wrong", async () => {
    world.server.checkReadiness.mockResolvedValue({
      ok: true,
      data: { ...ready.data, checks: [check("gas", false)] },
    });
    const user = show([payee("ada")]);
    await user.click(await button("Review and pay Ada"));
    const dialog = await screen.findByRole("dialog");
    expect(await within(dialog).findByRole("alert")).toHaveTextContent("gas detail");
    expect(within(dialog).getByRole("button", { name: "Continue to my wallet" })).toBeDisabled();
  });
});

describe("who may pay", () => {
  it("offers nothing to someone who was not appointed", () => {
    show([payee("ada")], { maySign: false });
    expect(screen.queryByRole("button", { name: /Review and pay/ })).toBeNull();
    expect(world.server.checkReadiness).not.toHaveBeenCalled();
  });

  it("asks for the right wallet and the right network", async () => {
    world.connected = PEOPLE.ada.address;
    show([payee("ada")]);
    expect((await screen.findAllByText(/Switch it to/)).length).toBeGreaterThan(0);
    expect(screen.queryByRole("button", { name: /Review and pay/ })).toBeNull();
  });

  it("asks for BNB testnet", async () => {
    world.chainId = 56;
    show([payee("ada")]);
    expect(await screen.findByText("Your wallet is on another network")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Review and pay/ })).toBeNull();
  });

  it("sends nothing while the database cannot keep track of attempts", async () => {
    show([payee("ada")], { current: false });
    expect(screen.getByText("CONFPAY is being updated")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Review and pay/ })).toBeNull();
  });
});

describe("after a partial success", () => {
  const declined = attempt({ id: "attempt-2", status: "released", because: "declined" });

  it("asks only for whoever was not paid", async () => {
    await payEveryone(show([payee("ada", [paid]), payee("ben", [declined])]));
    await waitFor(() => expect(world.server.checkTransfer).toHaveBeenCalled());
    expect(world.server.startTransfer.mock.calls).toEqual([["ben"]]);
    expect(screen.getByText("Partly paid")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "1 of 2 paid" })).toBeInTheDocument();
  });

  it("explains what to do for one person, and shows a receipt for the other", async () => {
    const user = show([payee("ada", [paid]), payee("ben", [declined])]);
    await user.click(await button("Details of Ben"));
    expect(await screen.findByText(/Nothing was sent. Pay this person again/)).toBeInTheDocument();
    await user.click(await button("Close"));
    await user.click(await button("Details of Ada"));
    const sheet = await screen.findByRole("dialog");
    expect(within(sheet).getByText("Arrived in full")).toBeInTheDocument();
    expect(within(sheet).getByRole("link", { name: /0x11111111/ })).toHaveAttribute(
      "href",
      expect.stringContaining(HASH),
    );
    expect(within(sheet).queryByRole("button", { name: /Pay/ })).toBeNull();
  });

  it("warns about a second transaction for the same payment", async () => {
    const user = show([payee("ada", [paid, attempt({ id: "x", number: 2, status: "extra" })])]);
    await user.click(await button("Details of Ada"));
    expect(await screen.findByText("They may have been paid twice")).toBeInTheDocument();
  });
});

it("asks whether the wallet still has a request open before a lost payment is given up", async () => {
  world.server.settleTransfer.mockResolvedValue({ ok: true, data: { state: "waiting" } });
  const user = show([payee("ada", [attempt({ step: "signing" })])]);
  expect(await screen.findAllByText("Being looked for")).not.toEqual([]);
  // The page looks on its own.
  await waitFor(() => expect(world.server.settleTransfer).toHaveBeenCalledWith("attempt-1"));
  await user.click(await button("Details of Ada"));
  await user.click(await button("No, nothing was sent"));
  expect(world.server.releaseTransfer).not.toHaveBeenCalled();
  await user.click(await button("My wallet has no open request"));
  expect(world.server.releaseTransfer).toHaveBeenCalledWith("attempt-1", null);
});
