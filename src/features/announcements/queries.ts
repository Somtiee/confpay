import "server-only";
import { requireSupabase } from "@/server/supabase/client";

/** What an organisation told everyone in it, newest first. Row level security keeps it to them. */
export async function getAnnouncements(organisationId: string, limit = 10) {
  const { data, error } = await (
    await requireSupabase()
  )
    .from("announcements")
    .select("id, title, body, created_at")
    .eq("organisation_id", organisationId)
    .order("created_at", { ascending: false })
    .limit(limit);
  if (error) throw new Error("Could not load the announcements", { cause: error });
  return data;
}
export type Announcement = Awaited<ReturnType<typeof getAnnouncements>>[number];
