import "server-only";
import { type Page, readPage } from "@/lib/pages";
import { requireSupabase } from "@/server/supabase/client";
import type { Audience } from "@/server/supabase/database.types";
import { databaseHas } from "@/server/supabase/upgrade";

/** What an organisation told everyone in it, newest first. Row level security keeps it to them. */
export async function getAnnouncements(
  organisationId: string,
  page: number,
  size: number,
): Promise<Page<Announcement>> {
  const supabase = await requireSupabase();
  // A database that is one update behind does not know whom they were for.
  const segmented = await databaseHas("mail_messages");
  const found = await readPage(
    page,
    size,
    (from, to) => {
      const table = supabase.from("announcements");
      const query = segmented
        ? table.select("id, title, body, created_at, audience, by_email", { count: "exact" })
        : table.select("id, title, body, created_at", { count: "exact" });
      return query
        .eq("organisation_id", organisationId)
        .order("created_at", { ascending: false })
        .order("id")
        .range(from, to) as PromiseLike<{
        data: Row[] | null;
        error: { code?: string; message: string } | null;
        count: number | null;
      }>;
    },
    "Could not load the announcements",
  );
  return {
    ...found,
    rows: found.rows.map(({ audience = "everyone", by_email = false, ...row }) => ({
      ...row,
      audience,
      byEmail: by_email,
    })),
  };
}
type Row = {
  id: string;
  title: string;
  body: string;
  created_at: string;
  audience?: Audience;
  by_email?: boolean;
};
export type Announcement = Omit<Row, "audience" | "by_email"> & {
  audience: Audience;
  byEmail: boolean;
};
