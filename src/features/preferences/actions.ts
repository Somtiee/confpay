"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { type ActionResult, done, failed } from "@/lib/action-result";
import { authoriseEmployer, requireSession } from "@/server/auth/session";
import { requireSupabase } from "@/server/supabase/client";
import type { OrganisationSettings } from "@/server/supabase/database.types";

const NOT_SAVED = failed("We could not save this. Try again in a moment.");

/** One of someone's own settings at a time: each takes effect as it is changed. */
const settingSchema = z
  .strictObject({
    theme: z.enum(["light", "dark", "system"]),
    session_hours: z.union([z.literal(1), z.literal(8), z.literal(24)]),
    app_reminders: z.boolean(),
    app_approvals: z.boolean(),
    app_payments: z.boolean(),
    app_payslips: z.boolean(),
    app_people: z.boolean(),
    app_documents: z.boolean(),
    app_announcements: z.boolean(),
    email_enabled: z.boolean(),
    email_reminders: z.boolean(),
    email_approvals: z.boolean(),
    email_payments: z.boolean(),
    email_payslips: z.boolean(),
    email_people: z.boolean(),
    email_documents: z.boolean(),
    email_announcements: z.boolean(),
    email_security: z.boolean(),
  })
  .partial();
export type SettingChange = z.infer<typeof settingSchema>;

export async function saveSetting(change: SettingChange): Promise<ActionResult> {
  const { userId } = await requireSession();
  const parsed = settingSchema.safeParse(change);
  if (!parsed.success || Object.keys(parsed.data).length === 0) return NOT_SAVED;
  const { error } = await (
    await requireSupabase()
  )
    .from("user_settings")
    .upsert({ user_id: userId, ...parsed.data });
  if (error) {
    console.error("[preferences] saving failed", { code: error.code });
    return NOT_SAVED;
  }
  if (!("theme" in parsed.data)) revalidatePath("/app", "layout");
  return done;
}

export async function endDevice(sessionId: string): Promise<ActionResult> {
  await requireSession();
  if (!z.uuid().safeParse(sessionId).success) return NOT_SAVED;
  const { error } = await (
    await requireSupabase()
  ).rpc("end_wallet_session", { target_session: sessionId });
  if (error) return NOT_SAVED;
  revalidatePath("/app", "layout");
  return done;
}

const organisationSetting = z.enum([
  "admins_read_pay",
  "auditors_read_pay",
  "approve_payout_wallets",
  "notify_approvers",
  "notify_wallet_changes",
]);

export async function saveOrganisationSetting(
  organisationId: string,
  setting: keyof OrganisationSettings,
  enabled: boolean,
): Promise<ActionResult> {
  const parsed = organisationSetting.safeParse(setting);
  if (!parsed.success || typeof enabled !== "boolean") return NOT_SAVED;
  if (!(await authoriseEmployer(organisationId, () => true))) return NOT_SAVED;
  const { error } = await (
    await requireSupabase()
  ).rpc("change_organisation_setting", {
    target_organisation: organisationId,
    setting: parsed.data,
    enabled,
  });
  if (error) {
    return error.message === "not_allowed" ? failed("Your role does not allow this.") : NOT_SAVED;
  }
  revalidatePath("/app/employer", "layout");
  return done;
}
