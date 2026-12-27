"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { z } from "zod";
import { type ActionResult, done, failed } from "@/lib/action-result";
import { requireSession } from "@/server/auth/session";
import { hashOf, mailConfigured, randomToken } from "@/server/mail/connection";
import { ADDRESS_CHECK, deliverSoon } from "@/server/mail/deliver";
import { sealMailSecret } from "@/server/sealed";
import { supabaseAdmin } from "@/server/supabase/admin";
import { requireSupabase } from "@/server/supabase/client";
import { databaseHas } from "@/server/supabase/upgrade";
import { placeholderEmail } from "@/server/wallet/account";
import { type EmailInput, emailSchema } from "./schema";

/**
 * Sends a confirmation link, from the mailbox of an organisation the person belongs to if one is
 * connected, and from Supabase otherwise. The address appears on the profile once it was opened.
 */
export async function saveEmail(input: EmailInput): Promise<ActionResult> {
  const parsed = emailSchema.safeParse(input);
  if (!parsed.success) return failed("Enter a valid email address.");
  await requireSession();
  const supabase = await requireSupabase();
  if (mailConfigured && (await databaseHas("mail_messages"))) {
    const token = randomToken();
    const checked = await supabase.rpc("begin_address_check", {
      new_address: parsed.data.email,
      given_token_hash: hashOf(token),
      sealed_token: sealMailSecret(ADDRESS_CHECK, token),
    });
    if (!checked.error) {
      after(deliverSoon);
      return done;
    }
    if (checked.error.message === "too_many_emails") {
      return failed("Too many emails. Try again tomorrow.");
    }
    if (checked.error.message === "bad_address") return failed("Enter a valid email address.");
    if (checked.error.message !== "no_mailbox") {
      console.error("[email] a check was not started", { code: checked.error.code });
    }
  }
  const { error } = await supabase.auth.updateUser({ email: parsed.data.email });
  if (!error) return done;
  if (error.status === 429) return failed("Too many emails. Wait an hour and try again.");
  if (error.code === "email_exists") return failed("That address cannot be used here.");
  if (error.code === "email_address_not_authorized" || error.code === "email_address_invalid") {
    return failed(
      "We cannot send email to that address yet. It works once your organisation connects Gmail.",
    );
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

/** Uses a link we sent ourselves, for whoever asked for it. Opening it signs nobody in either. */
export async function confirmAddress(token: string): Promise<ActionResult> {
  const expired = failed("This link has expired or was already used. Send yourself a new one.");
  const parsed = tokenSchema.safeParse(token);
  if (!parsed.success) return expired;
  const admin = supabaseAdmin();
  const { data } = await admin.rpc("take_address_check", {
    given_token_hash: hashOf(parsed.data),
  });
  const check = data?.[0];
  if (!check) return expired;
  const { error } = await admin.auth.admin.updateUserById(check.user_id, {
    email: check.address,
    email_confirm: true,
  });
  if (!error) return done;
  if (error.code === "email_exists") return failed("That address cannot be used here.");
  console.error("[email] confirming failed", { code: error.code });
  return failed("We could not save it. Send yourself a new link and try again.");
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
