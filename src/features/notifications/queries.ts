import "server-only";
import { cache } from "react";
import { requireSupabase } from "@/server/supabase/client";
import { about } from "./about";

export async function getNotifications(
  organisationId: string,
  {
    limit = 30,
    unread = false,
    before,
  }: { limit?: number; unread?: boolean; /** Only older ones than this. */ before?: number } = {},
) {
  let query = (await requireSupabase())
    .from("notifications")
    .select("id, kind, details, created_at, read_at")
    .or(about(organisationId))
    .order("id", { ascending: false })
    .limit(limit);
  if (unread) query = query.is("read_at", null);
  if (before) query = query.lt("id", before);
  const { data, error } = await query;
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
