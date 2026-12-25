import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";
import { beforeEach, expect, it, vi } from "vitest";
import { prepareMessage, verifyMessage } from "./challenge";

const state = vi.hoisted(() => ({
  host: "confpay.example",
  jar: new Map<string, string>(),
  challenges: new Map<string, Record<string, unknown>>(),
}));

vi.mock("@/env/client", () => ({
  clientEnv: { NEXT_PUBLIC_SITE_URL: "https://confpay.example" },
  supabaseConfig: null,
}));
vi.mock("@/env/server", () => ({ serverEnv: { SUPABASE_SECRET_KEY: "secret" } }));
vi.mock("next/headers", () => ({
  headers: async () => new Headers({ host: state.host, "x-forwarded-for": "203.0.113.9" }),
  cookies: async () => ({
    get: (name: string) => {
      const value = state.jar.get(name);
      return value ? { value } : undefined;
    },
    set: (name: string, value: string) => state.jar.set(name, value),
    delete: (name: string) => state.jar.delete(name),
  }),
}));
// Stands in for the two database functions, which tests/database covers.
vi.mock("@/server/supabase/admin", () => ({
  supabaseAdmin: () => ({
    rpc: async (name: string, args: Record<string, string>) => {
      if (name === "issue_wallet_challenge") {
        const row = {
          id: crypto.randomUUID(),
          nonce: args.challenge_nonce,
          purpose: args.challenge_purpose,
          address: args.wallet_address,
          user_id: args.target_user,
          subject_id: args.target_subject,
          issued_at: new Date().toISOString(),
          expires_at: new Date(Date.now() + 300_000).toISOString(),
        };
        state.challenges.set(row.id, row);
        return { data: [row], error: null };
      }
      const row = state.challenges.get(args.challenge_id!);
      state.challenges.delete(args.challenge_id!);
      return row?.purpose === args.challenge_purpose
        ? { data: [row], error: null }
        : { data: null, error: { message: "challenge_used" } };
    },
  }),
}));

const wallet = privateKeyToAccount(generatePrivateKey());
const signIn = { purpose: "sign_in" } as const;

async function prepare(about: Parameters<typeof prepareMessage>[1] = signIn) {
  const result = await prepareMessage(wallet.address.toLowerCase(), about);
  if (!result.ok) throw new Error(result.message);
  return result.data.message;
}
const sign = async (message: string) => ({
  message,
  signature: await wallet.signMessage({ message }),
});

beforeEach(() => {
  state.host = "confpay.example";
  state.jar.clear();
  state.challenges.clear();
});

it("accepts a wallet that signs the message it was given", async () => {
  expect(await verifyMessage(await sign(await prepare()), signIn)).toEqual({
    ok: true,
    data: { address: wallet.address, kind: "externally_owned" },
  });
});

it("accepts each signature once", async () => {
  const signed = await sign(await prepare());
  const jar = new Map(state.jar);
  expect((await verifyMessage(signed, signIn)).ok).toBe(true);
  // Even with the cookie put back.
  state.jar = jar;
  expect(await verifyMessage(signed, signIn)).toMatchObject({ ok: false });
});

it("is no use in a browser that did not ask for it", async () => {
  const signed = await sign(await prepare());
  state.jar.clear();
  expect(await verifyMessage(signed, signIn)).toMatchObject({ ok: false });
});

it("refuses a message made for another website, and says so", async () => {
  const message = (await prepare()).replaceAll("confpay.example", "confpay.evil");
  expect(await verifyMessage(await sign(message), signIn)).toEqual({
    ok: false,
    message: expect.stringContaining("another website"),
  });
});

it("uses up the request when the signature is wrong", async () => {
  const message = await prepare();
  const jar = new Map(state.jar);
  expect(await verifyMessage({ message, signature: "not a signature" }, signIn)).toMatchObject({
    ok: false,
  });
  state.jar = jar;
  expect(await verifyMessage(await sign(message), signIn)).toMatchObject({ ok: false });
});

it("keeps a signature to its purpose, person and organisation", async () => {
  const about = { purpose: "treasury", userId: "me", subjectId: crypto.randomUUID() } as const;
  for (const other of [
    signIn,
    { ...about, userId: "someone else" },
    { ...about, subjectId: crypto.randomUUID() },
  ]) {
    expect(await verifyMessage(await sign(await prepare(about)), other)).toMatchObject({
      ok: false,
    });
  }
  expect((await verifyMessage(await sign(await prepare(about)), about)).ok).toBe(true);
});

it("will not ask for a signature on any other host", async () => {
  state.host = "confpay-git-preview.example";
  expect(await prepareMessage(wallet.address, signIn)).toEqual({
    ok: false,
    message: "Open CONFPAY at https://confpay.example to use your wallet.",
  });
});
