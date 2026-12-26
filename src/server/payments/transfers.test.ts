import { beforeEach, expect, it, vi } from "vitest";
import { releaseTransfer, settleTransfer, startTransfer } from "./transfers";

const state = vi.hoisted(() => ({
  row: {} as object | null,
  intact: true,
  nothingSent: true,
  record: { found: "waiting" } as object,
  calls: [] as unknown[][],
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
    rpc: async (...call: unknown[]) => {
      state.calls.push(call);
      return { data: "transfer-1", error: null };
    },
  }),
}));
vi.mock("./authorisation", () => ({ findRequest: async () => (state.intact ? {} : null) }));
vi.mock("./chain-record", () => ({
  chainBefore: async () => ({ nonce: 5, recipientBalance: "0xa" }),
  nothingWasSent: async () => state.nothingSent,
  readPayment: async () => state.record,
}));

const hash = `0x${"1".repeat(64)}`;
const item = {
  id: "item-1",
  request_id: "request-1",
  recipient_address: "0xb",
  amount: 1_500_000,
  payment_requests: { treasury_address: "0xa" },
};
const transfer = (more: object = {}) => ({
  id: "transfer-1",
  status: "sending",
  tx_hash: null,
  started_at: new Date(Date.now() - 3 * 60_000).toISOString(),
  treasury_nonce: 5,
  recipient_balance: "0xa",
  payment_items: item,
  ...more,
});
beforeEach(() => {
  Object.assign(state, {
    row: item,
    intact: true,
    nothingSent: true,
    record: { found: "waiting" },
    calls: [],
  });
});

it("says exactly what to send, from the stored payment", async () => {
  expect(await startTransfer("item-1")).toEqual({
    ok: true,
    data: { id: "transfer-1", from: "0xa", to: "0xb", amount: "1500000" },
  });
});

it("does not start a payment that is no longer what was signed for", async () => {
  state.intact = false;
  expect((await startTransfer("item-1")).ok).toBe(false);
  expect(state.calls).toEqual([]);
});

it("lets go only when enough time has passed and the chain agrees", async () => {
  state.row = transfer({ started_at: new Date().toISOString() });
  expect((await releaseTransfer("transfer-1", false)).ok).toBe(false);
  state.row = transfer({ tx_hash: hash, status: "submitted" });
  expect((await releaseTransfer("transfer-1", false)).ok).toBe(false);
  state.row = transfer();
  state.nothingSent = false;
  // The browser's word alone is not enough.
  expect((await releaseTransfer("transfer-1", true)).ok).toBe(false);
  expect(state.calls).toEqual([]);
  state.nothingSent = true;
  expect((await releaseTransfer("transfer-1", false)).ok).toBe(true);
  expect(state.calls).toHaveLength(1);
});

it("never lets go of a payment that has arrived", async () => {
  state.row = transfer({ status: "confirmed", tx_hash: hash });
  expect((await releaseTransfer("transfer-1", true)).ok).toBe(false);
  expect(state.calls).toEqual([]);
});

it("records nothing for a transaction that is not this payment, or not final", async () => {
  state.row = transfer();
  expect(await settleTransfer("transfer-1", hash)).toEqual({ ok: true, data: "waiting" });
  state.record = { found: "something-else" };
  expect((await settleTransfer("transfer-1", hash)).ok).toBe(false);
  expect((await settleTransfer("transfer-1", "0x12")).ok).toBe(false);
  expect(state.calls).toEqual([]);
});
