"use server";

import type { SupabaseClient } from "@supabase/supabase-js";
import { redirect } from "next/navigation";
import { clientEnv } from "@/env/client";
import { type ActionResult, done, failed } from "@/lib/action-result";
import { safeNextPath } from "@/lib/safe-path";
import { hasFreshProof } from "@/server/auth/proof";
import { requireSession } from "@/server/auth/session";
import { createSupabaseClient, requireSupabase } from "@/server/supabase/client";
import {
  type ChangePasswordInput,
  changePasswordSchema,
  type EmailOnlyInput,
  emailOnlySchema,
  type RegisterInput,
  registerSchema,
  type ResetPasswordInput,
  resetPasswordSchema,
  type SignInInput,
  signInSchema,
} from "./schema";

// Server actions are public endpoints: each one validates its input again, whatever the form did.

const UNAVAILABLE = failed("Accounts are not available on this deployment.");
const TOO_MANY = failed("Too many attempts. Wait a minute and try again.");
const callbackUrl = () => new URL("/auth/callback", clientEnv.NEXT_PUBLIC_SITE_URL).toString();

type AuthFailure = { code?: string; status?: number };

/** For failures nobody can act on: keeps the reason in the log and out of the page. */
function unexpected(action: string, { code, status }: AuthFailure, message: string) {
  console.error(`[auth] ${action} failed`, { code, status });
  return failed(message);
}

export async function signIn(next: string | null, input: SignInInput): Promise<ActionResult> {
  const parsed = signInSchema.safeParse(input);
  if (!parsed.success) return failed("Check your email and password.");
  const supabase = await createSupabaseClient();
  if (!supabase) return UNAVAILABLE;

  const { error } = await supabase.auth.signInWithPassword(parsed.data);
  if (!error) redirect(safeNextPath(next));

  if (error.status === 429) return TOO_MANY;
  if (error.code === "invalid_credentials") {
    return failed("That email and password do not match an account.");
  }
  if (error.code === "email_not_confirmed") {
    return failed("Confirm your email address first. You can ask for a new link below.");
  }
  return unexpected("sign-in", error, "We could not sign you in. Try again in a moment.");
}

/** Creates an account and nothing else: no organisation and no role come with it. */
export async function registerAccount(input: RegisterInput): Promise<ActionResult> {
  const parsed = registerSchema.safeParse(input);
  if (!parsed.success) return failed("Check your details and try again.");
  const { fullName, email, password } = parsed.data;
  const supabase = await createSupabaseClient();
  if (!supabase) return UNAVAILABLE;

  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: { data: { full_name: fullName }, emailRedirectTo: callbackUrl() },
  });
  if (data.session) redirect("/app");
  // With confirmation on, Supabase answers the same for an address that is already registered, so
  // this page does not reveal who has an account.
  if (!error) return done;

  if (error.status === 429) return TOO_MANY;
  if (error.code === "weak_password") return failed("Choose a stronger password.");
  if (error.code === "user_already_exists" || error.code === "email_exists") {
    return failed("We could not create this account. Try signing in instead.");
  }
  return unexpected(
    "registration",
    error,
    "We could not create your account. Try again in a moment.",
  );
}

export async function resendConfirmation(input: EmailOnlyInput): Promise<ActionResult> {
  const parsed = emailOnlySchema.safeParse(input);
  if (!parsed.success) return failed("Enter a valid email address.");
  const supabase = await createSupabaseClient();
  if (!supabase) return UNAVAILABLE;

  const { error } = await supabase.auth.resend({
    type: "signup",
    email: parsed.data.email,
    options: { emailRedirectTo: callbackUrl() },
  });
  return error?.status === 429 ? TOO_MANY : done;
}

export async function signInWithGoogle() {
  const supabase = await requireSupabase();
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: { redirectTo: callbackUrl() },
  });
  if (error) redirect("/sign-in?notice=link");
  // A Google address, built by the library. Typed routes only know our own.
  redirect(data.url as never);
}

/** Always answers the same, whether or not the address has an account. */
export async function requestPasswordReset(input: EmailOnlyInput): Promise<ActionResult> {
  const parsed = emailOnlySchema.safeParse(input);
  if (!parsed.success) return failed("Enter a valid email address.");
  const supabase = await createSupabaseClient();
  if (!supabase) return UNAVAILABLE;

  const { error } = await supabase.auth.resetPasswordForEmail(parsed.data.email, {
    redirectTo: callbackUrl(),
  });
  if (error?.status === 429) return TOO_MANY;
  if (error) console.error("[auth] password reset failed", { code: error.code });
  return done;
}

/** Sets a password without the old one, for someone who has just opened a link from their inbox. */
export async function resetPassword(input: ResetPasswordInput): Promise<ActionResult> {
  const parsed = resetPasswordSchema.safeParse(input);
  if (!parsed.success) return failed("Choose a password of at least 10 characters.");
  const supabase = await createSupabaseClient();
  if (!supabase) return UNAVAILABLE;
  const { data } = await supabase.auth.getClaims();
  if (!data || !hasFreshProof(data.claims)) {
    return failed("This link has expired. Ask for a new one.");
  }
  const problem = await setPassword(supabase, parsed.data.password);
  if (problem) return problem;
  redirect("/app");
}

/** Changes the password of someone who knows the current one. */
export async function changePassword(input: ChangePasswordInput): Promise<ActionResult> {
  const parsed = changePasswordSchema.safeParse(input);
  if (!parsed.success) return failed("Check both passwords and try again.");
  const { email } = await requireSession();

  // Signing in again proves the current password and gives this browser a new session, which is the
  // only one to survive the change below.
  const supabase = await requireSupabase();
  const { error } = await supabase.auth.signInWithPassword({
    email,
    password: parsed.data.currentPassword,
  });
  if (error?.status === 429) return TOO_MANY;
  if (error) return failed("Your current password is not right.");
  return (await setPassword(supabase, parsed.data.password)) ?? done;
}

/** Returns what went wrong, or null. */
async function setPassword(
  supabase: Pick<SupabaseClient, "auth">,
  password: string,
): Promise<ActionResult | null> {
  const { error } = await supabase.auth.updateUser({ password });
  if (error?.code === "same_password") return failed("Choose a password you have not used here.");
  if (error?.code === "weak_password") return failed("Choose a stronger password.");
  if (error) return unexpected("password change", error, "We could not change your password.");
  // Whoever knew the old password may still be signed in somewhere.
  await supabase.auth.signOut({ scope: "others" });
  return null;
}

/** Signs out of this device only. */
export async function signOut() {
  await (await createSupabaseClient())?.auth.signOut({ scope: "local" });
  redirect("/sign-in");
}

export async function signOutEverywhere() {
  await (await createSupabaseClient())?.auth.signOut({ scope: "global" });
  redirect("/sign-in");
}
