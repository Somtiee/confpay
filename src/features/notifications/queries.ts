import "server-only";
import { cache } from "react";
import { readPage } from "@/lib/pages";
import { requireSupabase } from "@/server/supabase/client";
import { about } from "./about";

/** What someone was told, newest first. */
export async function getNotifications(
  organisationId: string,
  { page = 1, size, unread = false }: { page?: number; size: number; unread?: boolean },
) {
  const supabase = await requireSupabase();
  return readPage(
    page,
    size,
    (from, to) => {
      const query = supabase
        .from("notifications")
        .select("id, kind, details, created_at, read_at", { count: "exact" })
        .or(about(organisationId));
      return (unread ? query.is("read_at", null) : query)
        .order("id", { ascending: false })
        .range(from, to);
    },
    "Could not load your notifications",
  );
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
