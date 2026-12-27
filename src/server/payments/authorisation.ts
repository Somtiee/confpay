import "server-only";
import { type Address, getAddress, type Hash, hashTypedData, type Hex, isHex } from "viem";
import { chain } from "@/blockchain/network";
import { type ActionResult, done, failed } from "@/lib/action-result";
import { sameAddress } from "@/lib/address";
import { requireSession } from "@/server/auth/session";
import { supabaseAdmin } from "@/server/supabase/admin";
import { requireSupabase } from "@/server/supabase/client";
import { consumeChallenge, issueChallenge, verifySigner } from "@/server/wallet/challenge";
import { hashContents } from "./contents";

/*
 * The last gate before a payment leaves the treasury. Signing in is not consent to pay, and neither
 * is approving: someone an owner has appointed signs this for one approved request, once. Payroll
 * must call authorisePayment() and see it succeed before it submits anything.
 */

type PaymentRequest = {
  id: string;
  reference: string;
  contents_hash: string;
  payee_count: number;
  treasury_address: string;
};

/** EIP-712, so a wallet shows each field by name. */
export function paymentAuthorisation(
  request: PaymentRequest,
  { nonce, expiresAt }: { nonce: string; expiresAt: Date },
) {
  return {
    domain: { name: "CONFPAY", version: "1", chainId: chain.id },
    types: {
      PaymentAuthorisation: [
        { name: "purpose", type: "string" },
        { name: "request", type: "string" },
        { name: "reference", type: "string" },
        { name: "payees", type: "uint256" },
        { name: "contents", type: "bytes32" },
        { name: "treasury", type: "address" },
        { name: "nonce", type: "string" },
        { name: "expiresAt", type: "uint256" },
      ],
    },
    primaryType: "PaymentAuthorisation",
    message: {
      purpose: "Authorise this approved payment from the organisation's treasury",
      request: request.id,
      reference: request.reference,
      payees: BigInt(request.payee_count),
      contents: request.contents_hash as Hash,
      treasury: request.treasury_address as Address,
      nonce,
      expiresAt: BigInt(Math.floor(expiresAt.getTime() / 1000)),
    },
  } as const;
}

const REFUSALS: Record<string, string> = {
  run_on_hold: "The pay run this belongs to is on hold or cancelled.",
  not_allowed: "Your wallet has not been appointed to authorise payments.",
  payment_not_approved: "This payment does not have the approvals it needs.",
  payment_expired: "This payment request has expired. Prepare it again.",
  recipient_changed:
    "Someone in this payment has changed the wallet they are paid to. Prepare it again.",
  treasury_changed: "The treasury wallet has changed since this was approved. Prepare it again.",
};

/**
 * Read as the signed-in person, so only the employer side of the organisation finds it. Also null
 * when what it would pay is not what its hash, and so its approval, stands for.
 */
export async function findRequest(requestId: string): Promise<PaymentRequest | null> {
  const { data } = await (
    await requireSupabase()
  )
    .from("payment_requests")
    .select(
      "id, reference, contents_hash, contents_salt, payee_count, treasury_address, payment_items(recipient_address, amount)",
    )
    .eq("id", requestId)
    .maybeSingle();
  if (!data?.contents_salt) return null;
  const items = data.payment_items.map(({ recipient_address, amount }) => ({
    address: recipient_address,
    amount: BigInt(amount),
  }));
  const intact =
    items.length === data.payee_count &&
    hashContents(data.treasury_address, items, data.contents_salt) === data.contents_hash;
  if (!intact) console.error("[payments] contents do not match their hash", { id: data.id });
  return intact ? data : null;
}

/** What the appointed wallet has to sign. */
export async function preparePaymentAuthorisation(
  requestId: string,
): Promise<ActionResult<ReturnType<typeof paymentAuthorisation>>> {
  const { userId, wallet } = await requireSession();
  const request = await findRequest(requestId);
  if (!request) return failed(REFUSALS.not_allowed!);
  const issued = await issueChallenge(getAddress(wallet), {
    purpose: "payment",
    userId,
    subjectId: request.id,
  });
  return issued.ok ? { ok: true, data: paymentAuthorisation(request, issued.data) } : issued;
}

export async function authorisePayment(
  requestId: string,
  signature: string,
): Promise<ActionResult> {
  const { userId, wallet } = await requireSession();
  const { challenge, problem } = await consumeChallenge("payment");
  if (!challenge) return failed(problem);
  const request = await findRequest(requestId);
  if (
    !request ||
    !isHex(signature) ||
    challenge.subject_id !== request.id ||
    challenge.user_id !== userId ||
    !sameAddress(challenge.address, wallet)
  ) {
    return failed(REFUSALS.not_allowed!);
  }
  const typedData = paymentAuthorisation(request, {
    nonce: challenge.nonce,
    expiresAt: new Date(challenge.expires_at),
  });
  const signer = await verifySigner(challenge.address, hashTypedData(typedData), signature as Hex);
  if (!signer.ok) return signer;

  const { error } = await supabaseAdmin().rpc("authorise_payment", {
    target_user: userId,
    target_request: request.id,
    wallet_address: signer.data.address,
    signed_nonce: challenge.nonce,
    signed: signature,
  });
  if (!error) return done;
  if (!REFUSALS[error.message])
    console.error("[payments] authorising failed", { code: error.code });
  return failed(REFUSALS[error.message] ?? "We could not authorise this payment. Try again.");
}
