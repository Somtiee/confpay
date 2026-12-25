import "server-only";
import { createHmac, randomBytes } from "node:crypto";
import { cookies, headers } from "next/headers";
import { type Address, getAddress, type Hex, hashMessage, isAddress, isHex } from "viem";
import { z } from "zod";
import { chain } from "@/blockchain/network";
import { clientEnv } from "@/env/client";
import { serverEnv } from "@/env/server";
import { type ActionResult, failed } from "@/lib/action-result";
import { supabaseAdmin } from "@/server/supabase/admin";
import { buildMessage, type MessageProblem, messageProblem, type MessagePurpose } from "./message";
import { signingWallet, type WalletKind } from "./signature";

/** Ties a challenge to the browser that asked, so a signature is no use anywhere else. */
const COOKIE = "confpay-challenge";
const origin = new URL(clientEnv.NEXT_PUBLIC_SITE_URL).origin;
const site = { origin, chainId: chain.id };

export type SignedMessage = { message: string; signature: string };
export type VerifiedWallet = { address: Address; kind: WalletKind };
type About = { purpose: MessagePurpose; userId?: string; subjectId?: string };

const signedSchema = z.object({
  message: z.string().max(2000),
  // A contract wallet with several owners sends several signatures at once.
  signature: z
    .string()
    .max(20_000)
    .refine((value) => isHex(value)),
});

const TRY_AGAIN = "Try again, and sign the new request.";
const PROBLEMS: Record<MessageProblem, string> = {
  malformed: `Your wallet returned something we could not read. ${TRY_AGAIN}`,
  domain: "That signature was made for another website, so we did not accept it.",
  uri: "That signature was made for another website, so we did not accept it.",
  chain: "That signature was made for another network. CONFPAY uses BNB Smart Chain testnet.",
  nonce: `That signature belongs to another request. ${TRY_AGAIN}`,
  address: `Another wallet signed than the one you chose. ${TRY_AGAIN}`,
  expired: `That request has expired. ${TRY_AGAIN}`,
  altered: `The message was changed before it was signed. ${TRY_AGAIN}`,
};
const REFUSALS: Record<string, string> = {
  challenge_used: `That request has already been used. ${TRY_AGAIN}`,
  challenge_expired: PROBLEMS.expired,
  challenge_invalid: PROBLEMS.nonce,
  too_many_challenges: "Too many attempts. Wait five minutes and try again.",
};

/** A keyed hash, so the database never holds an IP address. */
async function visitor() {
  const address = (await headers()).get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
  return createHmac("sha256", serverEnv.SUPABASE_SECRET_KEY!).update(address).digest("hex");
}

/** Stores a single-use nonce and remembers it in this browser. */
export async function issueChallenge(
  address: Address,
  {
    purpose,
    userId,
    subjectId,
  }: Omit<About, "purpose"> & { purpose: About["purpose"] | "payment" },
): Promise<ActionResult<{ nonce: string; issuedAt: Date; expiresAt: Date }>> {
  const nonce = randomBytes(24).toString("hex");
  const { data, error } = await supabaseAdmin().rpc("issue_wallet_challenge", {
    challenge_nonce: nonce,
    challenge_purpose: purpose,
    wallet_address: address,
    visitor: await visitor(),
    target_user: userId ?? null,
    target_subject: subjectId ?? null,
  });
  if (error) {
    if (!REFUSALS[error.message]) console.error("[wallet] issuing failed", { code: error.code });
    return failed(REFUSALS[error.message] ?? "We could not prepare a request. Try again shortly.");
  }
  const row = data[0]!;
  (await cookies()).set(COOKIE, row.id, {
    httpOnly: true,
    sameSite: "strict",
    secure: origin.startsWith("https://"),
    path: "/",
    maxAge: 5 * 60,
  });
  return {
    ok: true,
    data: { nonce, issuedAt: new Date(row.issued_at), expiresAt: new Date(row.expires_at) },
  };
}

/** Uses up this browser's challenge. Null when there is none, with the reason. */
export async function consumeChallenge(purpose: MessagePurpose | "payment") {
  const store = await cookies();
  const id = store.get(COOKIE)?.value;
  store.delete(COOKIE);
  if (!z.uuid().safeParse(id).success) return { problem: PROBLEMS.expired };
  const { data, error } = await supabaseAdmin().rpc("consume_wallet_challenge", {
    challenge_id: id!,
    challenge_purpose: purpose,
  });
  if (error) {
    if (!REFUSALS[error.message]) console.error("[wallet] consuming failed", { code: error.code });
    return { problem: REFUSALS[error.message] ?? "We could not check that. Try again shortly." };
  }
  return { challenge: data[0]! };
}

/** The message for a wallet to sign. */
export async function prepareMessage(
  address: string,
  about: About,
): Promise<ActionResult<{ message: string }>> {
  if (!isAddress(address, { strict: false })) return failed("That is not a wallet address.");
  // A wallet warns when the site asking is not the site named in the message, and it is right to.
  if ((await headers()).get("host") !== new URL(origin).host) {
    return failed(`Open CONFPAY at ${origin} to use your wallet.`);
  }
  const checksummed = getAddress(address);
  const issued = await issueChallenge(checksummed, about);
  if (!issued.ok) return issued;
  const { nonce, issuedAt, expiresAt } = issued.data;
  const message = buildMessage(
    {
      nonce,
      issuedAt,
      expiresAt,
      purpose: about.purpose,
      address: checksummed,
      subjectId: about.subjectId ?? null,
    },
    site,
  );
  return { ok: true, data: { message } };
}

/**
 * The wallet behind a signed message. Uses up the nonce before anything else, so each one gets a
 * single attempt whether it succeeds or not.
 */
export async function verifyMessage(
  input: SignedMessage,
  { purpose, userId, subjectId }: About,
): Promise<ActionResult<VerifiedWallet>> {
  const signed = signedSchema.safeParse(input);
  const { challenge, problem } = await consumeChallenge(purpose);
  if (!challenge) return failed(problem);
  if (!signed.success) return failed(PROBLEMS.malformed);
  if (challenge.user_id !== (userId ?? null) || challenge.subject_id !== (subjectId ?? null)) {
    return failed(PROBLEMS.nonce);
  }

  const { message, signature } = signed.data;
  const wrong = messageProblem(
    message,
    {
      nonce: challenge.nonce,
      purpose,
      address: challenge.address,
      subjectId: challenge.subject_id,
      issuedAt: new Date(challenge.issued_at),
      expiresAt: new Date(challenge.expires_at),
    },
    site,
  );
  if (wrong) return failed(PROBLEMS[wrong]);
  return verifySigner(challenge.address, hashMessage(message), signature as Hex);
}

export async function verifySigner(
  address: string,
  hash: Hex,
  signature: Hex,
): Promise<ActionResult<VerifiedWallet>> {
  try {
    const kind = await signingWallet(address as Address, hash, signature);
    if (!kind) return failed("That signature does not match the wallet. Try again.");
    return { ok: true, data: { address: address as Address, kind } };
  } catch {
    console.error("[wallet] BNB testnet could not be reached to check a contract wallet");
    return failed("We could not reach BNB testnet to check your wallet. Try again in a moment.");
  }
}
