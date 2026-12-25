"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { type ActionResult, done, failed } from "@/lib/action-result";
import { requireSession } from "@/server/auth/session";
import { supabaseAdmin } from "@/server/supabase/admin";
import { requireSupabase } from "@/server/supabase/client";
import { placeholderEmail } from "@/server/wallet/account";
import { type EmailInput, emailSchema } from "./schema";

/** Sends a confirmation link. The address appears on the profile once it has been opened. */
export async function saveEmail(input: EmailInput): Promise<ActionResult> {
  const parsed = emailSchema.safeParse(input);
  if (!parsed.success) return failed("Enter a valid email address.");
  await requireSession();
  const { error } = await (await requireSupabase()).auth.updateUser({ email: parsed.data.email });
  if (!error) return done;
  if (error.status === 429) return failed("Too many emails. Wait an hour and try again.");
  if (error.code === "email_exists") return failed("That address cannot be used here.");
  if (error.code === "email_address_not_authorized" || error.code === "email_address_invalid") {
    return failed("We cannot send email to that address from this deployment yet.");
  }
  console.error("[email] saving failed", { code: error.code });
  return failed("We could not send the email. Try again later. Nothing else depends on it.");
}

export async function removeEmail(): Promise<ActionResult> {
  const { userId } = await requireSession();
  const { error } = await supabaseAdmin().auth.admin.updateUserById(userId, {
    email: placeholderEmail(userId),
    email_confirm: true,
  });
  if (error) {
    console.error("[email] removing failed", { code: error.code });
    return failed("We could not remove it. Try again in a moment.");
  }
  revalidatePath("/app", "layout");
  return done;
}

const tokenSchema = z.string().min(1).max(200);

/**
 * Uses a link from a confirmation email. It takes a button press rather than a visit, because mail
 * scanners open links. Supabase answers with a session, which is dropped: an inbox signs nobody in.
 */
export async function confirmEmail(token: string): Promise<ActionResult> {
  const parsed = tokenSchema.safeParse(token);
  const expired = failed("This link has expired or was already used. Send yourself a new one.");
  if (!parsed.success) return expired;
  const admin = supabaseAdmin();
  const { error } = await admin.auth.verifyOtp({ type: "email_change", token_hash: parsed.data });
  if (error) return expired;
  await admin.auth.signOut({ scope: "local" });
  return done;
}
