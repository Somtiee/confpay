"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { type ActionResult, done, failed } from "@/lib/action-result";
import { payrollToken } from "@/blockchain/network";
import { parseTokenAmount } from "@/lib/token-amount";
import { authoriseEmployer } from "@/server/auth/session";
import * as authorisation from "@/server/payments/authorisation";
import { getReadiness } from "@/server/payments/readiness";
import { preparePayment } from "@/server/payments/request";
import * as transfers from "@/server/payments/transfers";
import { requireSupabase } from "@/server/supabase/client";
import { mayPrepare } from "./roles";
import { type PaymentInput, paymentSchema, type PolicyInput, policySchema } from "./schema";

const REFUSALS: Record<string, string> = {
  not_allowed: "Only owners can change how payments are controlled.",
  executor_wallet_unverified:
    "They no longer hold the wallet they joined with. Invite their new one first.",
};

function outcome(error: { code?: string; message: string } | null): ActionResult {
  if (error) {
    const refusal = REFUSALS[error.message];
    if (!refusal) console.error("[payments] change failed", { code: error.code });
    return failed(refusal ?? "That did not work. Try again in a moment.");
  }
  revalidatePath("/app/employer", "layout");
  return done;
}

const isOwner = (organisationId: string) =>
  authoriseEmployer(organisationId, (role) => role === "owner");

export async function savePolicy(
  organisationId: string,
  input: PolicyInput,
): Promise<ActionResult> {
  const parsed = policySchema.safeParse(input);
  if (!parsed.success) return failed("Check the highlighted details.");
  if (!(await isOwner(organisationId))) return failed(REFUSALS.not_allowed!);
  const { error } = await (
    await requireSupabase()
  ).rpc("set_payment_policy", {
    target_organisation: organisationId,
    approvals: Number(parsed.data.approvals),
    requester_approves: parsed.data.requesterMayApprove === "yes",
  });
  return outcome(error);
}

export async function setExecutor(
  organisationId: string,
  userId: string,
  allowed: boolean,
): Promise<ActionResult> {
  if (!z.uuid().safeParse(userId).success || typeof allowed !== "boolean") {
    return failed(REFUSALS.not_allowed!);
  }
  if (!(await isOwner(organisationId))) return failed(REFUSALS.not_allowed!);
  const { error } = await (
    await requireSupabase()
  ).rpc("set_payment_executor", {
    target_organisation: organisationId,
    target_user: userId,
    allowed,
  });
  return outcome(error);
}

const DECISIONS: Record<string, string> = {
  not_allowed: "Your role cannot do that with this payment.",
  payment_decided: "This payment has already been decided. Reload the page.",
  payment_expired: "This payment has expired. Prepare it again.",
  payment_sent: "This payment has been sent or is being sent, so it can no longer be cancelled.",
  own_payment: "Your policy asks someone else to approve a payment you prepared.",
};

function decided(error: { code?: string; message: string } | null): ActionResult {
  if (error) {
    const refusal = DECISIONS[error.message];
    if (!refusal) console.error("[payments] decision failed", { code: error.code });
    return failed(refusal ?? "That did not work. Try again in a moment.");
  }
  revalidatePath("/app/employer", "layout");
  return done;
}

const isId = (value: unknown): value is string => z.uuid().safeParse(value).success;
const UNKNOWN = "We cannot find that payment.";

/** Prepares a payment to one person and leaves it waiting for approval. */
export async function requestPayment(
  organisationId: string,
  input: PaymentInput,
): Promise<ActionResult<{ id: string }>> {
  const parsed = paymentSchema.safeParse(input);
  if (!parsed.success) return failed("Check the highlighted details.");
  if (!(await authoriseEmployer(organisationId, mayPrepare))) {
    return failed("Your role cannot prepare payments.");
  }
  const { recipientId, amount, reference } = parsed.data;
  const prepared = await preparePayment({
    organisationId,
    reference,
    payees: [{ userId: recipientId, amount: parseTokenAmount(amount, payrollToken.decimals)! }],
  });
  if (prepared.ok) revalidatePath("/app/employer", "layout");
  return prepared;
}

export async function decidePayment(requestId: string, approve: boolean): Promise<ActionResult> {
  if (!isId(requestId) || typeof approve !== "boolean") return failed(UNKNOWN);
  const { error } = await (
    await requireSupabase()
  ).rpc("decide_payment", { target_request: requestId, approve });
  return decided(error);
}

export async function cancelPayment(requestId: string): Promise<ActionResult> {
  if (!isId(requestId)) return failed(UNKNOWN);
  const { error } = await (
    await requireSupabase()
  ).rpc("cancel_payment", { target_request: requestId });
  return decided(error);
}

/*
 * The steps of authorising and sending, for the browser. src/server/payments decides and records;
 * these only check that what arrived has the right shape.
 */

export async function prepareAuthorisation(requestId: string) {
  return isId(requestId) ? authorisation.preparePaymentAuthorisation(requestId) : failed(UNKNOWN);
}

export async function authorisePayment(
  requestId: string,
  signature: string,
): Promise<ActionResult> {
  if (!isId(requestId) || typeof signature !== "string") return failed(UNKNOWN);
  const result = await authorisation.authorisePayment(requestId, signature);
  if (result.ok) revalidatePath("/app/employer", "layout");
  return result;
}

export async function startTransfer(itemId: string) {
  return isId(itemId) ? transfers.startTransfer(itemId) : failed(UNKNOWN);
}

export async function recordTransfer(transferId: string, hash: string): Promise<ActionResult> {
  return isId(transferId) ? transfers.recordTransfer(transferId, hash) : failed(UNKNOWN);
}

const STEPS = ["encrypting", "signing"] as const;
export async function markTransfer(
  transferId: string,
  reached: (typeof STEPS)[number],
): Promise<ActionResult> {
  return isId(transferId) && STEPS.includes(reached)
    ? transfers.markTransfer(transferId, reached)
    : failed(UNKNOWN);
}

export async function checkReadiness(requestId: string) {
  return isId(requestId) ? getReadiness(requestId) : failed(UNKNOWN);
}

export async function settleTransfer(transferId: string, hash?: string) {
  return isId(transferId) ? transfers.settleTransfer(transferId, hash) : failed(UNKNOWN);
}

const stoppedSchema = z
  .object({
    because: z.enum(["declined", "not_asked", "replaced"]),
    /** A code of ours or of Zama's SDK. Anything longer could hold what must not be stored. */
    problem: z
      .string()
      .regex(/^[a-z_]{1,40}$/)
      .optional(),
  })
  .nullable();

export async function releaseTransfer(
  transferId: string,
  stopped: z.input<typeof stoppedSchema>,
): Promise<ActionResult> {
  const parsed = stoppedSchema.safeParse(stopped);
  if (!isId(transferId) || !parsed.success) return failed(UNKNOWN);
  const seen = parsed.data;
  return transfers.releaseTransfer(
    transferId,
    seen && { because: seen.because, ...(seen.problem && { problem: seen.problem }) },
  );
}

export async function checkTransfer(transferId: string, inFull: boolean): Promise<ActionResult> {
  return isId(transferId) && typeof inFull === "boolean"
    ? transfers.checkTransfer(transferId, inFull)
    : failed(UNKNOWN);
}
