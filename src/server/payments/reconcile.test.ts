import { beforeEach, expect, it, vi } from "vitest";
import { POST } from "@/app/api/payments/reconcile/route";

const state = vi.hoisted(() => ({
  due: [] as { id: string }[],
  read: [] as string[],
  calls: [] as string[],
}));
const TICKET = "a".repeat(64);
vi.mock("@/server/supabase/admin", () => ({
  supabaseAdmin: () => ({
    rpc: async (name: string, args: Record<string, unknown>) => {
      state.calls.push(name);
      if (name !== "claim_reconciliation") return { data: null, error: null };
      return args.given_ticket === "a".repeat(64)
        ? { data: state.due, error: null }
        : { data: null, error: { message: "ticket_refused" } };
    },
  }),
}));
vi.mock("./chain-record", () => ({
  isSmartAccount: async () => false,
  readPayment: async (hash: string) => {
    state.read.push(hash);
    if (hash === "0x1") throw new Error("the RPC did not answer");
    return { found: "reverted", cost: { sentBy: "0xa", gasUsed: 1n, gasPrice: 1n } };
  },
}));

const ask = (authorization?: string) =>
  POST(
    new Request("https://confpay.example/api/payments/reconcile", {
      method: "POST",
      ...(authorization && { headers: { authorization } }),
    }),
  );
beforeEach(() => {
  Object.assign(state, { due: [], read: [], calls: [] });
  vi.spyOn(console, "warn").mockImplementation(() => {});
});

it("does nothing for anyone without a ticket from the database", async () => {
  for (const authorization of [undefined, TICKET, "Bearer guess", `Bearer ${"b".repeat(64)}`]) {
    expect((await ask(authorization)).status).toBe(401);
  }
  // Only the last one was worth asking the database about.
  expect(state.calls).toEqual(["claim_reconciliation"]);
});

it("looks at everything that is due, also after one that fails, and says only how many", async () => {
  const facts = { status: "submitted", started_at: new Date().toISOString() };
  state.due = [
    { id: "1", tx_hash: "0x1", ...facts },
    { id: "2", tx_hash: "0x2", ...facts },
  ] as never;
  const response = await ask(`Bearer ${TICKET}`);
  expect(response.status).toBe(200);
  expect(await response.json()).toEqual({ looked: 2 });
  expect(state.read).toEqual(["0x1", "0x2"]);
  expect(state.calls).toEqual(["claim_reconciliation", "settle_transfer"]);
});
