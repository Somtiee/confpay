import "server-only";
import { requireSupabase } from "./client";

let upToDate = false;

/**
 * Whether the database has the newest migration. The code and the database are updated separately,
 * so for a while one can be ahead: better to say so than to fail on every page. Remembered once
 * true, as a migration does not go away.
 */
export async function databaseIsCurrent(): Promise<boolean> {
  if (upToDate) return true;
  const { error } = await (
    await requireSupabase()
  )
    .from("organisation_settings")
    .select("organisation_id")
    .limit(1);
  // PostgREST's code for a table it does not know. Anything else is another problem.
  if (error?.code === "PGRST205") return false;
  upToDate = !error;
  return true;
}
