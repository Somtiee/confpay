import "server-only";
import { requireSupabase } from "./client";

const found = new Set<string>();

/**
 * Whether the database has a table that a page cannot do without. The code and the database are
 * updated separately, so for a while one can be ahead: better to say so than to fail. Remembered
 * once true, as a migration does not go away.
 */
export async function databaseHas(
  table: "announcements" | "copilot_requests" | "mail_messages" | "payroll_calendars",
): Promise<boolean> {
  if (found.has(table)) return true;
  const { error } = await (await requireSupabase()).from(table).select("organisation_id").limit(1);
  // PostgREST's code for a table it does not know. Anything else is another problem.
  if (error?.code === "PGRST205") return false;
  if (!error) found.add(table);
  return true;
}
