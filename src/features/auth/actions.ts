"use server";

import { redirect } from "next/navigation";
import { type ActionResult, failed } from "@/lib/action-result";
import { safeNextPath } from "@/lib/safe-path";
import { signInConfigured } from "@/server/supabase/admin";
import { createSupabaseClient } from "@/server/supabase/client";
import { endSession, startSession } from "@/server/wallet/account";
import { prepareMessage, type SignedMessage, verifyMessage } from "@/server/wallet/challenge";

// Server actions are public endpoints: each one checks its input again, whatever the page did.

const UNAVAILABLE = failed("Sign-in is not available on this deployment.");

export async function prepareSignIn(address: string): Promise<ActionResult<{ message: string }>> {
  if (!signInConfigured) return UNAVAILABLE;
  return prepareMessage(address, { purpose: "sign_in" });
}

/** Signs in whoever owns the wallet. A new wallet gets an account and nothing else: no role. */
export async function signIn(next: string | null, input: SignedMessage): Promise<ActionResult> {
  if (!signInConfigured) return UNAVAILABLE;
  const wallet = await verifyMessage(input, { purpose: "sign_in" });
  if (!wallet.ok) return wallet;
  try {
    await startSession(wallet.data);
  } catch (error) {
    console.error("[auth] sign-in failed", error instanceof Error ? error.message : error);
    return failed("Your signature is fine, but we could not sign you in. Try again in a moment.");
  }
  redirect(safeNextPath(next));
}

async function end(everywhere: boolean) {
  const supabase = await createSupabaseClient();
  if (supabase) await endSession(supabase, everywhere);
}

export async function signOut() {
  await end(false);
  redirect("/sign-in");
}

export async function signOutEverywhere() {
  await end(true);
  redirect("/sign-in");
}

/** Signs out to continue here with another wallet, for example on an invitation. */
export async function signOutTo(path: string) {
  await end(false);
  redirect(safeNextPath(path));
}
