import "server-only";
import { cache } from "react";
import { requireSupabase } from "@/server/supabase/client";
import type { UserSettings } from "@/server/supabase/database.types";

/** Mirrors the defaults in the database, for people who have never changed anything. */
const DEFAULTS: UserSettings = {
  theme: null,
  session_hours: 24,
  app_payments: true,
  app_people: true,
  app_documents: true,
  email_payments: false,
  email_people: false,
  email_documents: false,
};

export const getOwnSettings = cache(async (userId: string): Promise<UserSettings> => {
  const { data, error } = await (
    await requireSupabase()
  )
    .from("user_settings")
    .select(
      "theme, session_hours, app_payments, app_people, app_documents, email_payments, email_people, email_documents",
    )
    .eq("user_id", userId)
    .maybeSingle();
  if (error) throw new Error("Could not load your settings", { cause: error });
  return data ?? DEFAULTS;
});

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
