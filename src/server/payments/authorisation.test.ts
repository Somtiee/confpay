import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";
import { beforeEach, expect, it, vi } from "vitest";
import { authorisePayment, preparePaymentAuthorisation } from "./authorisation";

const wallet = privateKeyToAccount(generatePrivateKey());
const stranger = privateKeyToAccount(generatePrivateKey());
const request = {
  id: "8c1c6bd4-6a3b-4a53-9d7f-0c8f7a1f8f10",
  reference: "December payroll",
  contents_hash: `0x${"ab".repeat(32)}`,
  payee_count: 12,
  treasury_address: stranger.address,
};
const state = vi.hoisted(() => ({
  wallet: "",
  found: null as object | null,
  challenge: null as object | null,
  calls: [] as object[],
}));

vi.mock("@/server/auth/session", () => ({
  requireSession: async () => ({ userId: "me", wallet: state.wallet }),
}));
vi.mock("@/server/supabase/client", () => ({
  requireSupabase: async () => ({
    from: () => ({
      select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: state.found }) }) }),
    }),
  }),
}));
vi.mock("@/server/supabase/admin", () => ({
  supabaseAdmin: () => ({
    rpc: async (_name: string, args: object) => {
      state.calls.push(args);
      return { error: null };
    },
  }),
}));
vi.mock("@/server/wallet/challenge", async () => {
  const { signingWallet } = await import("@/server/wallet/signature");
  return {
    issueChallenge: async (address: string, about: { userId: string; subjectId: string }) => {
      const expiresAt = new Date(Date.now() + 300_000);
      state.challenge = {
        nonce: "n".repeat(48),
        address,
        user_id: about.userId,
        subject_id: about.subjectId,
        expires_at: expiresAt.toISOString(),
      };
      return { ok: true, data: { nonce: "n".repeat(48), issuedAt: new Date(), expiresAt } };
    },
    consumeChallenge: async () => {
      const challenge = state.challenge;
      state.challenge = null;
      return challenge ? { challenge } : { problem: "used" };
    },
    verifySigner: async (...args: Parameters<typeof signingWallet>) => {
      const kind = await signingWallet(...args).catch(() => null);
      return kind ? { ok: true, data: { address: args[0], kind } } : { ok: false, message: "no" };
    },
  };
});

beforeEach(() => {
  Object.assign(state, { wallet: wallet.address, found: request, challenge: null, calls: [] });
  vi.stubGlobal("fetch", async () => {
    throw new Error("offline");
  });
});

async function prepare() {
  const prepared = await preparePaymentAuthorisation(request.id);
  if (!prepared.ok) throw new Error(prepared.message);
  return prepared.data;
}

it("records an authorisation signed by the wallet that is signed in", async () => {
  const signature = await wallet.signTypedData(await prepare());
  expect(await authorisePayment(request.id, signature)).toMatchObject({ ok: true });
  expect(state.calls).toEqual([
    expect.objectContaining({ target_request: request.id, wallet_address: wallet.address }),
  ]);
  // The same signature again finds no open request.
  expect((await authorisePayment(request.id, signature)).ok).toBe(false);
});

it("shows the payer what they authorise", async () => {
  const { message, domain } = await prepare();
  expect(domain.chainId).toBe(97);
  expect(message).toMatchObject({
    reference: "December payroll",
    payees: 12n,
    treasury: request.treasury_address,
  });
});

it("refuses another wallet's signature, and one for different contents", async () => {
  const typedData = await prepare();
  expect((await authorisePayment(request.id, await stranger.signTypedData(typedData))).ok).toBe(
    false,
  );
  const changed = await prepare();
  const signature = await wallet.signTypedData({
    ...changed,
    message: { ...changed.message, payees: 1n },
  });
  expect((await authorisePayment(request.id, signature)).ok).toBe(false);
  expect(state.calls).toEqual([]);
});

it("refuses a request the person cannot see, or a session that switched wallet", async () => {
  const signature = await wallet.signTypedData(await prepare());
  state.wallet = stranger.address;
  expect((await authorisePayment(request.id, signature)).ok).toBe(false);
  state.found = null;
  expect((await preparePaymentAuthorisation(request.id)).ok).toBe(false);
  expect(state.calls).toEqual([]);
});
