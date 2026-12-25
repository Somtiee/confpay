"use server";

import { redirect } from "next/navigation";
import type { ActionResult } from "@/lib/action-result";
import { createSupabaseClient } from "@/server/supabase/client";
import { type SignInInput, signInSchema } from "./schema";

export async function signIn(input: SignInInput): Promise<ActionResult> {
  // Server actions are public endpoints: the form's own validation proves nothing here.
  const parsed = signInSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: "Check your email and password." };

  const supabase = await createSupabaseClient();
  if (!supabase) return { ok: false, message: "Sign-in is not available on this deployment." };

  const { error } = await supabase.auth.signInWithPassword(parsed.data);
  if (!error) redirect("/workspace");

  if (error.code === "email_not_confirmed") {
    return { ok: false, message: "Confirm your email address first, using the link we sent you." };
  }
  if (error.status === 429) {
    return { ok: false, message: "Too many attempts. Wait a minute and try again." };
  }
  if (error.code === "invalid_credentials") {
    return { ok: false, message: "That email and password do not match an account." };
  }
  console.error("[auth] sign-in failed", { code: error.code, status: error.status });
  return { ok: false, message: "We could not sign you in. Try again in a moment." };
}

export async function signOut() {
  const supabase = await createSupabaseClient();
  // This device only: other sessions stay signed in.
  await supabase?.auth.signOut({ scope: "local" });
  redirect("/sign-in");
}
