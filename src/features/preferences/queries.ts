import "server-only";
import { cache } from "react";
import { mailConfigured } from "@/server/mail/connection";
import { requireSupabase } from "@/server/supabase/client";
import { databaseHas } from "@/server/supabase/upgrade";
import type { UserSettings } from "@/server/supabase/database.types";

/** Mirrors the defaults in the database, for people who have never changed anything. */
const DEFAULTS: UserSettings = {
  theme: null,
  session_hours: 24,
  app_payments: true,
  app_people: true,
  app_documents: true,
  app_announcements: true,
  app_reminders: true,
  app_approvals: true,
  app_payslips: true,
  email_enabled: false,
  email_reminders: true,
  email_approvals: true,
  email_payments: true,
  email_payslips: true,
  email_documents: true,
  email_people: true,
  email_announcements: true,
  email_security: false,
};

export const getOwnSettings = cache(async (userId: string): Promise<UserSettings> => {
  const { data, error } = await (
    await requireSupabase()
  )
    .from("user_settings")
    .select()
    .eq("user_id", userId)
    .maybeSingle();
  if (error) throw new Error("Could not load your settings", { cause: error });
  // A database that is one update behind lacks the newest choices.
  return { ...DEFAULTS, ...data };
});

/** Whether email can reach people here, who sends it, and how an address can be confirmed. */
export async function getEmailReach() {
  const ready = await databaseHas("mail_messages");
  if (!ready) return { ready, mailbox: null, ways: { google: mailConfigured, mailbox: null } };
  const { data, error } = await (await requireSupabase()).rpc("my_mailbox");
  if (error) throw new Error("Could not look for a mailbox", { cause: error });
  return { ready, mailbox: data, ways: { google: mailConfigured, mailbox: data } };
}

/** The theme alone, for every page. The theme works without it, so it never fails a page. */
export const getSavedTheme = (userId: string) =>
  getOwnSettings(userId).then(
    ({ theme }) => theme,
    () => null,
  );

export type Device = { sessionId: string; wallet: string; since: string; until: string };

/** Everywhere someone is signed in now, this browser included. */
export async function getDevices(userId: string): Promise<Device[]> {
  const { data, error } = await (
    await requireSupabase()
  )
    .from("wallet_sessions")
    .select("session_id, signed_in_at, expires_at, wallets(address)")
    .eq("user_id", userId)
    .is("revoked_at", null)
    .gt("expires_at", new Date().toISOString())
    .order("signed_in_at", { ascending: false });
  if (error) throw new Error("Could not load your sign-ins", { cause: error });
  return data.map((row) => ({
    sessionId: row.session_id,
    wallet: row.wallets.address,
    since: row.signed_in_at,
    until: row.expires_at,
  }));
}
