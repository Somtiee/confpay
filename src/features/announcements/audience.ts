import type { Audience } from "@/server/supabase/database.types";

export const AUDIENCES: Record<Audience, string> = {
  everyone: "Everyone",
  employee: "Employees",
  contractor: "Contractors",
};
export const AUDIENCE_NAMES = Object.keys(AUDIENCES) as Audience[];
