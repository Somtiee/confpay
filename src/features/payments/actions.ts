"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { type ActionResult, done, failed } from "@/lib/action-result";
import { authoriseEmployer } from "@/server/auth/session";
import { requireSupabase } from "@/server/supabase/client";
import { type PolicyInput, policySchema } from "./schema";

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
