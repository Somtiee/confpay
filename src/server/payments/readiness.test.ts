import { beforeEach, expect, it, vi } from "vitest";
import { payrollToken } from "@/blockchain/network";
import type * as Readiness from "./readiness";

const TREASURY = "0x4e4714E22a38C002e52Da85215Cb3512fc8E915f";
const PAYEE = "0x55E8C6Be5731E430AB198BC76186fE5DE3D9E1C6";
const HELD = `0x${"1".repeat(64)}`;
const chain = vi.hoisted(() => ({
  id: 97,
  paused: false,
  valid: true,
  underlying: "",
  held: "",
  gasMoney: 10n ** 16n,
  estimate: 383_241n as bigint | null,
  blocked: [] as string[],
  counts: { mined: 5, withPending: 5 },
  down: false,
}));
const records = vi.hoisted(() => ({
  intact: true,
  answer: {} as Record<string, unknown>,
  transfers: [] as { status: string }[],
}));
vi.mock("@/server/chain", () => {
  const read = async ({ functionName, args }: { functionName: string; args?: string[] }) => {
    if (chain.down) throw new Error("no answer");
    return {
      paused: chain.paused,
      supportsInterface: true,
      underlying: chain.underlying,
      isConfidentialTokenValid: chain.valid,
      isBlocked: chain.blocked.includes(args?.[0] ?? ""),
    }[functionName];
  };
  return {
    chainReader: {
      getChainId: async () => chain.id,
      readContract: read,
      getGasPrice: async () => 100_000_000n,
      getBalance: async () => chain.gasMoney,
      estimateContractGas: async () => {
        if (chain.estimate === null) throw new Error("reverted");
        return chain.estimate;
      },
    },
    bulkReader: { readContract: read },
  };
});
vi.mock("./chain-record", () => ({
  balancePointer: async () => chain.held,
  transactionCounts: async () => chain.counts,
}));
vi.mock("./authorisation", () => ({ findRequest: async () => (records.intact ? {} : null) }));
vi.mock("@/server/auth/session", () => ({ requireSession: async () => ({ userId: "me" }) }));
vi.mock("@/server/supabase/admin", () => ({
  supabaseAdmin: () => ({ rpc: async () => ({ data: records.answer, error: null }) }),
}));
vi.mock("@/server/supabase/client", () => ({
  requireSupabase: async () => ({
    from: () => ({
      select: () => ({
        eq: () => ({
          maybeSingle: async () => ({
            data: {
              id: "request-1",
              treasury_address: TREASURY,
              payment_items: [
                { id: "a", recipient_address: PAYEE, payment_transfers: records.transfers },
                { id: "b", recipient_address: PAYEE, payment_transfers: [{ status: "confirmed" }] },
                { id: "c", recipient_address: PAYEE, payment_transfers: [{ status: "released" }] },
              ],
            },
          }),
        }),
      }),
    }),
  }),
}));

let fresh: typeof Readiness;
beforeEach(async () => {
  Object.assign(chain, {
    id: 97,
    paused: false,
    valid: true,
    underlying: payrollToken.underlying,
    held: HELD,
    gasMoney: 10n ** 16n,
    estimate: 383_241n,
    blocked: [],
    counts: { mined: 5, withPending: 5 },
    down: false,
  });
  Object.assign(records, {
    intact: true,
    transfers: [],
    answer: {
      signer: true,
      authorised: true,
      in_time: true,
      approved: true,
      treasury: true,
      held: false,
      changed: [],
    },
  });
  // It remembers a token that was right.
  vi.resetModules();
  fresh = await import("./readiness");
});
const ask = async () => {
  const result = await fresh.getReadiness("request-1");
  if (!result.ok) throw new Error(result.message);
  return result.data;
};
const wrong = async () => (await ask()).checks.filter(({ ok }) => !ok).map(({ id }) => id);

it("finds everything in order, and counts and prices only who is still to be paid", async () => {
  const { checks, payments, fee } = await ask();
  expect(checks.filter(({ ok }) => !ok)).toEqual([]);
  expect(payments).toBe(2);
  // The network's estimate plus what checking a new encrypted amount costs, at 0.1 gwei.
  expect(fee).toEqual({
    each: "58324100000000",
    total: "116648200000000",
    held: "10000000000000000",
  });
});

it.each([
  ["signer", { signer: false }],
  ["approval", { approved: false }],
  ["approval", { authorised: false }],
  ["approval", { in_time: false }],
  ["approval", { held: true }],
  ["treasury", { treasury: false }],
  ["recipients", { changed: ["a"] }],
])("reports %s when the records say %o", async (id, answer) => {
  Object.assign(records.answer, answer);
  expect(await wrong()).toEqual([id]);
});

it("reports a list that is no longer the approved one", async () => {
  records.intact = false;
  expect(await wrong()).toEqual(["approval"]);
});

it.each([
  ["another network", { id: 56 }],
  ["a paused token", { paused: true }],
  ["a token Zama does not know", { valid: false }],
  ["a token for other money", { underlying: PAYEE }],
  ["a blocked recipient", { blocked: [PAYEE] }],
])("reports %s", async (_, state) => {
  Object.assign(chain, state);
  expect(await wrong()).toEqual(["token"]);
});

it("reports a treasury that is busy or has no money for the fees", async () => {
  chain.counts = { mined: 5, withPending: 6 };
  chain.gasMoney = 60_000_000_000_000n;
  expect(await wrong()).toEqual(["queue", "gas"]);
});

it("says so when the fee cannot be estimated, rather than making one up", async () => {
  chain.estimate = null;
  expect((await ask()).fee).toBeNull();
  expect(await wrong()).toEqual(["gas"]);
  chain.held = `0x${"0".repeat(64)}`;
  expect(await ask()).toMatchObject({ fee: null, neverFunded: true });
});

it("does not call a payment ready when the network cannot be reached", async () => {
  chain.down = true;
  expect(await wrong()).toEqual(["token"]);
});
