"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { after } from "next/server";
import { z } from "zod";
import { type ActionResult, done, failed } from "@/lib/action-result";
import { requireSession } from "@/server/auth/session";
import { ADDRESS_PLACES, type AddressPlace } from "@/server/google/places";
import { mailConfigured } from "@/server/mail/connection";
import { ADDRESS_CHECK, deliverSoon } from "@/server/mail/deliver";
import {
  codeHash,
  newCode,
  PROOF_COOKIE,
  setAddress,
  startProving,
} from "@/server/mail/own-address";
import { sealMailSecret } from "@/server/sealed";
import { supabaseAdmin } from "@/server/supabase/admin";
import { requireSupabase } from "@/server/supabase/client";
import { databaseHas } from "@/server/supabase/upgrade";
import { placeholderEmail } from "@/server/wallet/account";
import {
  ADDRESS_OUTCOMES,
  type CodeInput,
  codeSchema,
  type EmailInput,
  emailSchema,
} from "./schema";

/**
 * Sends a code, from the mailbox of an organisation the person belongs to if one is connected, and
 * otherwise a link from Supabase. The address appears on the profile once either was used.
 */
export async function saveEmail(input: EmailInput): Promise<ActionResult<"code" | "link">> {
  const parsed = emailSchema.safeParse(input);
  if (!parsed.success) return failed("Enter a valid email address.");
  const { userId } = await requireSession();
  const supabase = await requireSupabase();
  if (mailConfigured && (await databaseHas("mail_messages"))) {
    const code = newCode();
    const checked = await supabase.rpc("begin_address_check", {
      new_address: parsed.data.email,
      given_token_hash: codeHash(userId, code),
      sealed_token: sealMailSecret(ADDRESS_CHECK, code),
    });
    if (!checked.error) {
      after(deliverSoon);
      return { ok: true, data: "code" };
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
  if (!error) return { ok: true, data: "link" };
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

/** Uses the code from an email we sent. It works only for the account that asked for it. */
export async function confirmCode(input: CodeInput): Promise<ActionResult> {
  const wrong = failed(
    "That code is not right, or it is older than an hour. Check it or get a new one.",
  );
  const parsed = codeSchema.safeParse(input);
  if (!parsed.success) return wrong;
  const { userId } = await requireSession();
  const { data } = await supabaseAdmin().rpc("take_address_check", {
    given_token_hash: codeHash(userId, parsed.data.code),
  });
  const check = data?.[0];
  if (!check || check.user_id !== userId) return wrong;
  const outcome = await setAddress(userId, check.address);
  if (outcome !== "confirmed") return failed(ADDRESS_OUTCOMES[outcome]!);
  revalidatePath("/", "layout");
  return done;
}

/** Answers with Google's page, which only asks who someone is. Back from it: /api/google/callback. */
export async function confirmWithGoogle(place: AddressPlace): Promise<ActionResult<string>> {
  if (!mailConfigured) return failed("This site is not set up for Google yet.");
  if (!ADDRESS_PLACES.includes(place)) return failed("That did not work. Try again.");
  const { userId } = await requireSession();
  const { url, cookie } = await startProving(userId, place);
  (await cookies()).set(PROOF_COOKIE.name, cookie, PROOF_COOKIE.options);
  return { ok: true, data: url };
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
