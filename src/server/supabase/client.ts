import "server-only";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { supabaseConfig } from "@/env/client";
import type { Database } from "./database.types";

/**
 * Supabase client acting as the signed-in person, so row level security applies to every query.
 * Null when Supabase is not configured. Create one per request; never share it.
 */
export async function createSupabaseClient() {
  // Read before anything can return, so a page that checks the session is never prerendered.
  const cookieStore = await cookies();
  if (!supabaseConfig) return null;

  return createServerClient<Database>(supabaseConfig.url, supabaseConfig.publishableKey, {
    cookies: {
      getAll: () => cookieStore.getAll(),
      setAll: (cookiesToSet) => {
        try {
          for (const { name, value, options } of cookiesToSet) {
            cookieStore.set(name, value, options);
          }
        } catch {
          // Server Components cannot write cookies. src/proxy.ts has already refreshed the session.
        }
      },
    },
  });
}
