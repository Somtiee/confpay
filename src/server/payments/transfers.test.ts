import { beforeEach, describe, expect, it, vi } from "vitest";
import { releaseTransfer, settleTransfer, startTransfer } from "./transfers";

const state = vi.hoisted(() => ({
  row: {} as object | null,
  intact: true,
  nothingSent: true,
  record: { found: "waiting", seen: "pending", confirmations: 0, nonce: 5 } as object,
  tokenWrong: null as string | null,
  busy: false,
  smart: false,
  counts: { mined: 5, withPending: 5 },
  pointer: "0xa",
  earlier: [] as object[],
  search: {} as object,
  searches: 0,
  searchedAsSmart: false,
  refuse: {} as Record<string, string>,
  calls: [] as [string, Record<string, unknown>][],
}));
vi.mock("@/server/auth/session", () => ({ requireSession: async () => ({ userId: "me" }) }));
vi.mock("@/server/supabase/client", () => ({
  requireSupabase: async () => ({
    from: () => ({
      select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: state.row }) }) }),
    }),
  }),
}));
vi.mock("@/server/supabase/admin", () => ({
  supabaseAdmin: () => ({
    rpc: async (name: string, args: Record<string, unknown>) => {
      if (name === "earlier_attempts") return { data: state.earlier, error: null };
      state.calls.push([name, args]);
      const message = state.refuse[name];
      return message ? { data: null, error: { message } } : { data: "transfer-1", error: null };
    },
  }),
}));
vi.mock("./authorisation", () => ({ findRequest: async () => (state.intact ? {} : null) }));
vi.mock("./readiness", () => ({ tokenProblem: async () => state.tokenWrong }));
vi.mock("./chain-record", () => {
  class TreasuryBusyError extends Error {}
  return {
    TreasuryBusyError,
    FAR: 20_000,
    chainBefore: async () => {
      if (state.busy) throw new TreasuryBusyError();
      return { nonce: 5, recipientBalance: "0xa", block: 100 };
    },
    nothingWasSent: async () => state.nothingSent,
    readPayment: async () => state.record,
    balancePointer: async () => state.pointer,
    isSmartAccount: async () => state.smart,
    transactionCounts: async () => state.counts,
    searchBlocks: async (_: object, __: number, how?: { smart: boolean }) => {
      state.searches++;
      state.searchedAsSmart = how?.smart ?? false;
      return state.search;
    },
  };
});

const hash = `0x${"1".repeat(64)}`;
const late = `0x${"2".repeat(64)}`;
const item = {
  id: "item-1",
  request_id: "request-1",
  recipient_address: "0xb",
  amount: 1_500_000,
  payment_requests: { treasury_address: "0xa" },
};
const minutesAgo = (minutes: number) => new Date(Date.now() - minutes * 60_000).toISOString();
const transfer = (more: object = {}) => ({
  id: "transfer-1",
  status: "sending",
  tx_hash: null,
  tx_nonce: null,
  started_at: minutesAgo(3),
  treasury_nonce: 5,
  recipient_balance: "0xa",
  searched_block: 100,
  ended_because: null,
  payment_items: item,
  ...more,
});
/** An attempt that was given up, as the database describes it. */
const givenUp = {
  id: "transfer-0",
  status: "released",
  tx_hash: null,
  tx_nonce: null,
  started_at: minutesAgo(30),
  treasury_nonce: 5,
  recipient_balance: "0xa",
  searched_block: 100,
  ended_because: "given_up",
  payer: "0xa",
  recipient: "0xb",
};
const arrived = {
  found: "transfer",
  encryptedAmount: "0xc",
  logIndex: 1,
  blockNumber: 120n,
  confirmedAt: new Date(),
  cost: { sentBy: "0xa", gasUsed: 560_000n, gasPrice: 100_000_000n },
};
const nothingFound = { payments: [], others: new Map(), searchedTo: 200, complete: true };
const names = () => state.calls.map(([name]) => name);

beforeEach(() => {
  Object.assign(state, {
    row: item,
    intact: true,
    nothingSent: true,
    record: { found: "waiting", seen: "pending", confirmations: 0, nonce: 5 },
    tokenWrong: null,
    busy: false,
    smart: false,
    counts: { mined: 5, withPending: 5 },
    pointer: "0xa",
    earlier: [],
    search: nothingFound,
    searches: 0,
    refuse: {},
    calls: [],
  });
});

describe("starting", () => {
  it("says exactly what to send, from the stored payment", async () => {
    expect(await startTransfer("item-1")).toEqual({
      ok: true,
      data: { id: "transfer-1", from: "0xa", to: "0xb", amount: "1500000" },
    });
    expect(state.calls[0]![1]).toMatchObject({ target_user: "me", sender_nonce: 5, at_block: 100 });
  });

  it("refuses a payment that is no longer what was signed for", async () => {
    state.intact = false;
    expect((await startTransfer("item-1")).ok).toBe(false);
    expect(state.calls).toEqual([]);
  });

  it("refuses while the token is not the right one, or the treasury is busy", async () => {
    state.tokenWrong = "Zama has paused the test token.";
    expect(await startTransfer("item-1")).toEqual({ ok: false, message: state.tokenWrong });
    state.tokenWrong = null;
    state.busy = true;
    expect((await startTransfer("item-1")).ok).toBe(false);
    expect(state.calls).toEqual([]);
  });

  it("passes on what the database refuses, such as a second click", async () => {
    state.refuse = { start_transfer: "transfer_exists" };
    expect(await startTransfer("item-1")).toMatchObject({
      ok: false,
      message: expect.stringContaining("already being sent"),
    });
  });

  it("goes ahead after an earlier attempt that sent nothing, without reading blocks", async () => {
    state.earlier = [givenUp];
    expect((await startTransfer("item-1")).ok).toBe(true);
    expect(state.searches).toBe(0);
  });

  it("does not pay again when an earlier attempt went through after all", async () => {
    state.earlier = [givenUp];
    state.pointer = "0xnew";
    state.counts = { mined: 6, withPending: 6 };
    state.search = { ...nothingFound, payments: [{ hash: late, nonce: 5 }] };
    state.record = arrived;
    expect(await startTransfer("item-1")).toMatchObject({
      ok: false,
      message: expect.stringContaining("went through after all"),
    });
    expect(names()).toEqual(["record_transfer", "settle_transfer"]);
    expect(state.calls[0]![1]).toMatchObject({
      target_transfer: "transfer-0",
      transaction_hash: late,
    });
  });

  it("does not pay again from a smart account whose earlier attempt went through", async () => {
    // Its count of transactions stays the same, because someone else handed it in.
    Object.assign(state, { smart: true, earlier: [givenUp], pointer: "0xnew", record: arrived });
    state.search = { ...nothingFound, payments: [{ hash: late, nonce: null }] };
    expect((await startTransfer("item-1")).ok).toBe(false);
    expect(state.searchedAsSmart).toBe(true);
    expect(names()).toEqual(["record_transfer", "settle_transfer"]);
    state.search = { ...nothingFound, complete: false };
    expect((await startTransfer("item-1")).ok).toBe(false);
    state.search = nothingFound;
    expect((await startTransfer("item-1")).ok).toBe(true);
  });

  it("waits while blocks are still being read, and goes ahead once they held nothing", async () => {
    state.earlier = [givenUp];
    state.pointer = "0xnew";
    state.counts = { mined: 6, withPending: 6 };
    state.search = { ...nothingFound, complete: false };
    expect((await startTransfer("item-1")).ok).toBe(false);
    expect(names()).toEqual(["note_look"]);
    state.search = nothingFound;
    expect((await startTransfer("item-1")).ok).toBe(true);
  });

  it("does not mistake someone else's payment to the same person for an earlier attempt", async () => {
    state.earlier = [givenUp];
    state.pointer = "0xnew";
    state.counts = { mined: 6, withPending: 6 };
    state.search = { ...nothingFound, payments: [{ hash: late, nonce: 5 }] };
    state.refuse = { record_transfer: "transaction_used" };
    expect((await startTransfer("item-1")).ok).toBe(true);
    expect(names()).not.toContain("settle_transfer");
  });
});

describe("giving up", () => {
  it("lets go only when enough time has passed and the chain agrees", async () => {
    state.row = transfer({ started_at: new Date().toISOString() });
    expect((await releaseTransfer("transfer-1", null)).ok).toBe(false);
    state.row = transfer({ tx_hash: hash, status: "submitted" });
    expect((await releaseTransfer("transfer-1", null)).ok).toBe(false);
    state.row = transfer();
    state.nothingSent = false;
    // The browser's word alone is not enough.
    expect((await releaseTransfer("transfer-1", { because: "declined" })).ok).toBe(false);
    expect(state.calls).toEqual([]);
    state.nothingSent = true;
    expect((await releaseTransfer("transfer-1", null)).ok).toBe(true);
    expect(state.calls.at(-1)).toEqual([
      "release_transfer",
      { target_user: "me", target_transfer: "transfer-1", because: "given_up" },
    ]);
  });

  it("keeps why it stopped, as a code", async () => {
    state.row = transfer();
    await releaseTransfer("transfer-1", { because: "not_asked", problem: "no_gas" });
    expect(state.calls.at(-1)![1]).toMatchObject({ because: "not_asked", what_happened: "no_gas" });
  });

  it("records the payment instead when the wallet did send it", async () => {
    state.row = transfer();
    state.counts = { mined: 6, withPending: 6 };
    state.search = { ...nothingFound, payments: [{ hash: late, nonce: 5 }] };
    state.record = arrived;
    expect((await releaseTransfer("transfer-1", null)).ok).toBe(false);
    expect(names()).toEqual(["record_transfer", "settle_transfer"]);
  });

  it("never lets go of a payment that has arrived", async () => {
    state.row = transfer({ status: "confirmed", tx_hash: hash });
    expect((await releaseTransfer("transfer-1", { because: "declined" })).ok).toBe(false);
    expect(state.calls).toEqual([]);
  });
});

describe("settling", () => {
  it("records nothing for a transaction that is not this payment, or not final", async () => {
    state.row = transfer();
    expect(await settleTransfer("transfer-1", hash)).toMatchObject({
      ok: true,
      data: { state: "waiting", seen: "pending" },
    });
    state.record = { found: "something-else" };
    expect((await settleTransfer("transfer-1", hash)).ok).toBe(false);
    expect((await settleTransfer("transfer-1", "0x12")).ok).toBe(false);
    expect(names()).toEqual(["note_look"]);
  });

  it("writes down what it cost, and who paid the fee", async () => {
    state.row = transfer({ tx_hash: hash, status: "submitted" });
    state.record = arrived;
    expect(await settleTransfer("transfer-1")).toEqual({ ok: true, data: { state: "confirmed" } });
    expect(state.calls[0]).toMatchObject([
      "settle_transfer",
      {
        // Looking is for everyone who may see it, so nobody is named as having done it.
        target_user: null,
        cost: { sent_by: "0xa", gas_used: 560_000, gas_price: 100_000_000 },
      },
    ]);
  });

  it("knows a refused transaction from one that is only late", async () => {
    state.row = transfer({ tx_hash: hash, status: "submitted" });
    state.record = { found: "reverted", cost: arrived.cost };
    expect(await settleTransfer("transfer-1")).toEqual({ ok: true, data: { state: "reverted" } });
    expect(state.calls[0]![1]).not.toHaveProperty("proof");
  });

  describe("a transaction the network no longer knows", () => {
    const missing = { found: "waiting", seen: "missing", confirmations: 0, nonce: null };
    beforeEach(() => {
      state.record = missing;
      state.row = transfer({ tx_hash: hash, status: "submitted", tx_nonce: 5 });
      state.counts = { mined: 6, withPending: 6 };
    });

    it("is given up once another one has used its place", async () => {
      state.search = { ...nothingFound, others: new Map([[5, late]]) };
      expect(await settleTransfer("transfer-1")).toEqual({ ok: true, data: { state: "replaced" } });
      expect(state.calls.at(-1)).toMatchObject(["release_transfer", { because: "replaced" }]);
    });

    it("is not given up while its place is free, unknown or could be anyone's", async () => {
      state.counts = { mined: 5, withPending: 5 };
      expect(await settleTransfer("transfer-1")).toMatchObject({ data: { state: "waiting" } });
      state.counts = { mined: 6, withPending: 6 };
      state.row = transfer({ tx_hash: hash, status: "submitted", tx_nonce: null });
      expect(await settleTransfer("transfer-1")).toMatchObject({ data: { state: "waiting" } });
      state.smart = true;
      state.row = transfer({ tx_hash: hash, status: "submitted", tx_nonce: 5 });
      expect(await settleTransfer("transfer-1")).toMatchObject({ data: { state: "waiting" } });
      expect(names()).not.toContain("release_transfer");
    });
  });
});
