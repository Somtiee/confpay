import "server-only";
import { createClient } from "@supabase/supabase-js";
import { supabaseConfig } from "@/env/client";
import { serverEnv } from "@/env/server";
import type { Database } from "./database.types";
import { patientFetch } from "./patience";

/** Whether people can sign in here. It takes the secret key: only the server vouches for wallets. */
export const signInConfigured = Boolean(supabaseConfig && serverEnv.SUPABASE_SECRET_KEY);

/**
 * Supabase client with the secret key, which bypasses row level security. Use it for two things:
 * telling the database what the server has just verified, and reading and writing the encrypted
 * files, after the database has said who may (src/server/documents.ts). Everything else runs as the
 * signed-in person, through ./client.ts.
 */
export function supabaseAdmin() {
  if (!supabaseConfig || !serverEnv.SUPABASE_SECRET_KEY) {
    throw new Error("SUPABASE_SECRET_KEY is not configured");
  }
  return createClient<Database>(supabaseConfig.url, serverEnv.SUPABASE_SECRET_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { fetch: patientFetch },
  });
}
