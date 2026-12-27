"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { after } from "next/server";
import { z } from "zod";
import { managesOrganisation } from "@/features/access/roles";
import { type ActionResult, done, failed } from "@/lib/action-result";
import { authoriseEmployer, requireSession } from "@/server/auth/session";
import { MAILBOX_PLACES, type MailboxPlace } from "@/server/google/places";
import {
  accessTo,
  disconnect,
  mailConfigured,
  STATE_COOKIE,
  startConnecting,
} from "@/server/mail/connection";
import { deliverSoon } from "@/server/mail/deliver";
import { queueInvitations } from "@/server/mail/invitations";
import { requireSupabase } from "@/server/supabase/client";
import type { MailState } from "@/server/supabase/database.types";
import {
  type InvitationAddress,
  invitationAddressSchema,
  type MailRules,
  mailRulesSchema,
} from "./schema";
import { reasonOf, REFUSALS } from "./words";

/*
 * What a person does with their organisation's mailbox. Each action checks the role, and the
 * database checks it again.
 */

const refused = failed(REFUSALS.not_allowed!);
const NOT_SET_UP = failed("This site is not set up for Gmail yet.");
const isId = (value: unknown): value is string => z.uuid().safeParse(value).success;

function outcome(what: string, error: { code?: string; message: string } | null): ActionResult {
  if (error) {
    const refusal = REFUSALS[error.message];
    if (!refusal) console.error(`[mail] ${what} failed`, { code: error.code });
    return failed(refusal ?? "That did not work. Try again in a moment.");
  }
  revalidatePath("/app/employer", "layout");
  return done;
}

/** Answers with Google's page. Coming back from it is /api/google/callback. */
export async function connectMailbox(
  organisationId: string,
  from: MailboxPlace,
): Promise<ActionResult<string>> {
  if (!mailConfigured) return NOT_SET_UP;
  if (!MAILBOX_PLACES.includes(from)) return refused;
  if (!(await authoriseEmployer(organisationId, managesOrganisation))) return refused;
  const started = await startConnecting(organisationId);
  if (!started.ok) return failed(REFUSALS[started.reason] ?? "That did not work. Try again.");
  (await cookies()).set(STATE_COOKIE.name, `${started.state}.${from}`, STATE_COOKIE.options);
  return { ok: true, data: started.url };
}

export async function disconnectMailbox(
  organisationId: string,
): Promise<ActionResult<{ endedAtGoogle: boolean }>> {
  const access = await authoriseEmployer(organisationId, managesOrganisation);
  if (!access) return refused;
  const ended = await disconnect(access.session.userId, organisationId);
  if (!ended.ok) return failed(REFUSALS[ended.reason] ?? "That did not work. Try again.");
  revalidatePath("/app/employer", "layout");
  return { ok: true, data: { endedAtGoogle: ended.endedAtGoogle } };
}

/** Asks Google whether the access still stands. What it learns shows on the page. */
export async function checkMailbox(
  organisationId: string,
): Promise<ActionResult<"works" | "lost" | "unknown">> {
  if (!mailConfigured) return NOT_SET_UP;
  if (!(await authoriseEmployer(organisationId, managesOrganisation))) return refused;
  const access = await accessTo(organisationId, { fresh: true });
  revalidatePath("/app/employer", "layout");
  return {
    ok: true,
    data: access.state === "ready" ? "works" : access.state === "none" ? "lost" : "unknown",
  };
}

/** Sends a test to the connected account itself, and waits to hear how it went. */
export async function sendTestMail(organisationId: string): Promise<ActionResult<MailState>> {
  if (!mailConfigured) return NOT_SET_UP;
  if (!(await authoriseEmployer(organisationId, managesOrganisation))) return refused;
  const supabase = await requireSupabase();
  const { data: id, error } = await supabase.rpc("send_test_mail", {
    target_organisation: organisationId,
  });
  const queued = outcome("a test", error);
  if (!queued.ok) return queued;
  await deliverSoon();
  const { data } = await supabase
    .from("mail_messages")
    .select("status, error_code")
    .eq("id", id!)
    .maybeSingle();
  if (data?.status === "failed") {
    return failed(`It was not sent. ${reasonOf(data.status, data.error_code) ?? ""}`.trim());
  }
  return { ok: true, data: data?.status ?? "waiting" };
}

export async function saveMailRules(
  organisationId: string,
  input: MailRules,
): Promise<ActionResult> {
  const parsed = mailRulesSchema.safeParse(input);
  if (!parsed.success) return failed("Check the highlighted details.");
  if (!(await authoriseEmployer(organisationId, managesOrganisation))) return refused;
  const { senders, days, note } = parsed.data;
  const { error } = await (
    await requireSupabase()
  ).rpc("change_mail_rules", {
    target_organisation: organisationId,
    senders,
    days: Number(days),
    note,
  });
  return outcome("saving the rules", error);
}

const mailSetting = z.enum([
  "email_invitations",
  "email_reminders",
  "email_approvals",
  "email_payments",
  "email_payslips",
  "email_documents",
  "email_people",
  "email_announcements",
]);

export async function saveMailSetting(
  organisationId: string,
  setting: z.infer<typeof mailSetting>,
  enabled: boolean,
): Promise<ActionResult> {
  const parsed = mailSetting.safeParse(setting);
  if (!parsed.success || typeof enabled !== "boolean") return refused;
  if (!(await authoriseEmployer(organisationId, managesOrganisation))) return refused;
  const { error } = await (
    await requireSupabase()
  ).rpc("change_organisation_setting", {
    target_organisation: organisationId,
    setting: parsed.data,
    enabled,
  });
  return outcome("saving a setting", error);
}

/** Tells everyone in a pay run about its date now, instead of when it is due. Once per run. */
export async function remindNow(runId: string): Promise<ActionResult> {
  await requireSession();
  if (!isId(runId)) return refused;
  const { error } = await (await requireSupabase()).rpc("remind_of_payday", { target_run: runId });
  const result = outcome("a reminder", error);
  if (result.ok) after(deliverSoon);
  return result;
}

export async function retryMail(messageId: string): Promise<ActionResult> {
  await requireSession();
  if (!isId(messageId)) return refused;
  const { error } = await (
    await requireSupabase()
  ).rpc("retry_mail", { target_message: messageId });
  const result = outcome("another try", error);
  if (result.ok) after(deliverSoon);
  return result;
}

/** Emails an invitation. The invited wallet still has to accept it, whoever reads the email. */
export async function emailInvitation(
  invitationId: string,
  input: InvitationAddress,
): Promise<ActionResult> {
  await requireSession();
  const parsed = invitationAddressSchema.safeParse(input);
  if (!isId(invitationId)) return refused;
  if (!parsed.success) return failed(REFUSALS.bad_address!);
  const [problem] = await queueInvitations([{ id: invitationId, address: parsed.data.address }]);
  if (problem) return failed(problem);
  revalidatePath("/app/employer", "layout");
  revalidatePath("/onboarding/team");
  return done;
}
