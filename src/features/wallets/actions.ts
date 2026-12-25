"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { managesOrganisation } from "@/features/access/roles";
import { type ActionResult, done, failed } from "@/lib/action-result";
import { authoriseEmployer, requireSession } from "@/server/auth/session";
import { requireSupabase } from "@/server/supabase/client";
import { verifyWalletProof, type WalletProof } from "./verify";

const proofSchema = z.object({
  address: z.string().max(42),
  issuedAt: z.iso.datetime(),
  signature: z.string().max(1000),
});

const NOT_VERIFIED = failed("We could not verify that signature. Try again.");

export async function linkPersonalWallet(input: WalletProof): Promise<ActionResult> {
  const { userId } = await requireSession();
  const proof = proofSchema.safeParse(input);
  if (!proof.success) return NOT_VERIFIED;
  const address = await verifyWalletProof({ kind: "person", id: userId }, proof.data);
  if (!address) return NOT_VERIFIED;

  const { error } = await (
    await requireSupabase()
  )
    .from("personal_wallets")
    .upsert({ user_id: userId, address });
  return saved(error);
}

export async function linkOrganisationWallet(
  organisationId: string,
  input: WalletProof,
): Promise<ActionResult> {
  if (!(await authoriseEmployer(organisationId, managesOrganisation))) {
    return failed("Only owners and administrators can change this.");
  }
  const proof = proofSchema.safeParse(input);
  if (!proof.success) return NOT_VERIFIED;
  const address = await verifyWalletProof({ kind: "organisation", id: organisationId }, proof.data);
  if (!address) return NOT_VERIFIED;

  const { error } = await (
    await requireSupabase()
  )
    .from("organisation_wallets")
    .upsert({ organisation_id: organisationId, address });
  return saved(error);
}

function saved(error: { code?: string } | null): ActionResult {
  if (error) {
    console.error("[wallets] linking failed", { code: error.code });
    return failed("We could not save the wallet. Try again in a moment.");
  }
  revalidatePath("/", "layout");
  return done;
}
