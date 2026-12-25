import "server-only";
import { supabaseConfig } from "@/env/client";

/** Whether Google sign-in is switched on in the Supabase project. Off if we cannot tell. */
export async function googleEnabled(): Promise<boolean> {
  if (!supabaseConfig) return false;
  try {
    const response = await fetch(new URL("/auth/v1/settings", supabaseConfig.url), {
      headers: { apikey: supabaseConfig.publishableKey },
      next: { revalidate: 300 },
      signal: AbortSignal.timeout(3000),
    });
    if (!response.ok) return false;
    const settings = (await response.json()) as { external?: { google?: boolean } };
    return settings.external?.google === true;
  } catch {
    return false;
  }
}
