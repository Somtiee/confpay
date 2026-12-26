import "server-only";
import { cache } from "react";
import { requireSupabase } from "@/server/supabase/client";

/** What concerns this organisation, and what concerns the account whichever one is open. */
const about = (organisationId: string) =>
  `organisation_id.eq.${organisationId},organisation_id.is.null`;

export async function getNotifications(organisationId: string, limit = 30) {
  const { data, error } = await (
    await requireSupabase()
  )
    .from("notifications")
    .select("id, kind, details, created_at, read_at")
    .or(about(organisationId))
    .order("id", { ascending: false })
    .limit(limit);
  if (error) throw new Error("Could not load your notifications", { cause: error });
  return data;
}

export const countUnread = cache(async (organisationId: string): Promise<number> => {
  const { count, error } = await (
    await requireSupabase()
  )
    .from("notifications")
    .select("id", { count: "exact", head: true })
    .or(about(organisationId))
    .is("read_at", null);
  // Every page has the bell. A missing count is no reason for a missing page.
  if (error) console.error("[notifications] counting failed", { code: error.code });
  return count ?? 0;
});
