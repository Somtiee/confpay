"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { managesOrganisation } from "@/features/access/roles";
import { type ActionResult, done, failed } from "@/lib/action-result";
import { authoriseEmployer, requireSession } from "@/server/auth/session";
import { supabaseAdmin } from "@/server/supabase/admin";
import { requireSupabase } from "@/server/supabase/client";
import { prepareMessage, type SignedMessage, verifyMessage } from "@/server/wallet/challenge";

const REFUSALS: Record<string, string> = {
  not_allowed: "That is not one of your wallets.",
  sign_in_again:
    "For your safety, sign out and in again, then change your wallets within 15 minutes.",
  wallet_linked: "That wallet is already on your account.",
  wallet_taken: "That wallet belongs to another account. Remove it there first.",
  wallet_in_session: "You signed in with this wallet. Sign in with another one to remove it.",
  wallet_receives_pay: "You are paid to this wallet. Choose another one for your pay first.",
};
const NOT_MANAGER = failed("Only owners and administrators can change this.");

function outcome(action: string, error: { code?: string; message: string } | null): ActionResult {
  if (error) {
    const refusal = REFUSALS[error.message];
    if (!refusal) console.error(`[wallets] ${action} failed`, { code: error.code });
    return failed(refusal ?? "That did not work. Try again in a moment.");
  }
  revalidatePath("/", "layout");
  return done;
}

export async function prepareLink(address: string): Promise<ActionResult<{ message: string }>> {
  const { userId } = await requireSession();
  return prepareMessage(address, { purpose: "link_wallet", userId });
}

/** Adds a wallet that has just signed for this very account. */
export async function linkWallet(input: SignedMessage): Promise<ActionResult> {
  const { userId, sessionId } = await requireSession();
  const wallet = await verifyMessage(input, { purpose: "link_wallet", userId });
  if (!wallet.ok) return wallet;
  const { error } = await supabaseAdmin().rpc("link_wallet", {
    target_user: userId,
    target_session: sessionId,
    wallet_address: wallet.data.address,
    wallet_kind: wallet.data.kind,
  });
  return outcome("linking", error);
}

type OwnWalletChange = "set_primary_wallet" | "remove_wallet" | "set_payout_wallet";

async function changeOwnWallet(change: OwnWalletChange, walletId: string): Promise<ActionResult> {
  await requireSession();
  if (!z.uuid().safeParse(walletId).success) return failed(REFUSALS.not_allowed!);
  const { error } = await (await requireSupabase()).rpc(change, { target_wallet: walletId });
  return outcome(change, error);
}

export const setPrimaryWallet = async (id: string) => changeOwnWallet("set_primary_wallet", id);
export const removeWallet = async (id: string) => changeOwnWallet("remove_wallet", id);
export const setPayoutWallet = async (id: string) => changeOwnWallet("set_payout_wallet", id);

export async function prepareTreasury(
  organisationId: string,
  address: string,
): Promise<ActionResult<{ message: string }>> {
  const access = await authoriseEmployer(organisationId, managesOrganisation);
  if (!access) return NOT_MANAGER;
  return prepareMessage(address, {
    purpose: "treasury",
    userId: access.session.userId,
    subjectId: organisationId,
  });
}

/** Registers the wallet an organisation pays from. The database checks the role once more. */
export async function saveTreasury(
  organisationId: string,
  input: SignedMessage,
): Promise<ActionResult> {
  const access = await authoriseEmployer(organisationId, managesOrganisation);
  if (!access) return NOT_MANAGER;
  const { userId } = access.session;
  const wallet = await verifyMessage(input, {
    purpose: "treasury",
    userId,
    subjectId: organisationId,
  });
  if (!wallet.ok) return wallet;
  const { error } = await supabaseAdmin().rpc("save_treasury_wallet", {
    target_user: userId,
    target_organisation: organisationId,
    wallet_address: wallet.data.address,
    wallet_kind: wallet.data.kind,
  });
  return error?.message === "not_allowed" ? NOT_MANAGER : outcome("saving the treasury", error);
}
