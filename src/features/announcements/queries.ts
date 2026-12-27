import "server-only";
import { readPage } from "@/lib/pages";
import { requireSupabase } from "@/server/supabase/client";

/** What an organisation told everyone in it, newest first. Row level security keeps it to them. */
export async function getAnnouncements(organisationId: string, page: number, size: number) {
  const supabase = await requireSupabase();
  return readPage(
    page,
    size,
    (from, to) =>
      supabase
        .from("announcements")
        .select("id, title, body, created_at", { count: "exact" })
        .eq("organisation_id", organisationId)
        .order("created_at", { ascending: false })
        .order("id")
        .range(from, to),
    "Could not load the announcements",
  );
}
export type Announcement = Awaited<ReturnType<typeof getAnnouncements>>["rows"][number];
