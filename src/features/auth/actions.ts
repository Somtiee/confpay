"use server";

import { redirect } from "next/navigation";
import { clientEnv } from "@/env/client";
import type { ActionResult } from "@/lib/action-result";
import { createSupabaseClient } from "@/server/supabase/client";
import {
  type OrganisationInput,
  organisationSchema,
  type RegisterInput,
  registerSchema,
  type SignInInput,
  signInSchema,
} from "./schema";

const UNAVAILABLE = {
  ok: false,
  message: "Accounts are not available on this deployment.",
} as const;
const TOO_MANY = { ok: false, message: "Too many attempts. Wait a minute and try again." } as const;

export async function signIn(input: SignInInput): Promise<ActionResult> {
  // Server actions are public endpoints: the form's own validation proves nothing here.
  const parsed = signInSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: "Check your email and password." };

  const supabase = await createSupabaseClient();
  if (!supabase) return UNAVAILABLE;

  const { error } = await supabase.auth.signInWithPassword(parsed.data);
  if (!error) redirect("/workspace");

  if (error.code === "email_not_confirmed") {
    return { ok: false, message: "Confirm your email address first, using the link we sent you." };
  }
  if (error.status === 429) return TOO_MANY;
  if (error.code === "invalid_credentials") {
    return { ok: false, message: "That email and password do not match an account." };
  }
  console.error("[auth] sign-in failed", { code: error.code, status: error.status });
  return { ok: false, message: "We could not sign you in. Try again in a moment." };
}

/** Creates an account. Succeeds without a session when the address has to be confirmed first. */
export async function registerAccount(input: RegisterInput): Promise<ActionResult> {
  const parsed = registerSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: "Check your details and try again." };
  const { fullName, email, password } = parsed.data;

  const supabase = await createSupabaseClient();
  if (!supabase) return UNAVAILABLE;

  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      data: { full_name: fullName },
      emailRedirectTo: new URL("/auth/confirm", clientEnv.NEXT_PUBLIC_SITE_URL).toString(),
    },
  });
  if (data.session) redirect("/workspace");
  // With confirmation on, Supabase answers the same for an address that is already registered, so
  // this page does not reveal who has an account.
  if (!error) return { ok: true, data: undefined };

  if (error.status === 429) return TOO_MANY;
  if (error.code === "weak_password") {
    return { ok: false, message: "Choose a stronger password." };
  }
  if (error.code === "user_already_exists" || error.code === "email_exists") {
    return { ok: false, message: "We could not create this account. Try signing in instead." };
  }
  console.error("[auth] registration failed", { code: error.code, status: error.status });
  return { ok: false, message: "We could not create your account. Try again in a moment." };
}

/** Creates an organisation owned by the signed-in person. The database checks who is calling. */
export async function createOrganisation(input: OrganisationInput): Promise<ActionResult> {
  const parsed = organisationSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: "Check the name and try again." };

  const supabase = await createSupabaseClient();
  if (!supabase) return UNAVAILABLE;

  const { error } = await supabase.rpc("create_organisation", {
    organisation_name: parsed.data.name,
  });
  if (!error) redirect("/employer");

  if (error.code === "42501") redirect("/sign-in");
  console.error("[auth] creating an organisation failed", { code: error.code });
  return { ok: false, message: "We could not create the organisation. Try again in a moment." };
}

export async function signOut() {
  const supabase = await createSupabaseClient();
  // This device only: other sessions stay signed in.
  await supabase?.auth.signOut({ scope: "local" });
  redirect("/sign-in");
}
