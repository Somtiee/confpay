import type { CookieOptions } from "@supabase/ssr";
import { clientEnv } from "@/env/client";

/**
 * Only the server talks to Supabase, so scripts in the page never need the session. The library's
 * default leaves these cookies readable, for apps that also use it in the browser.
 */
export const sessionCookieOptions = (options: CookieOptions): CookieOptions => ({
  ...options,
  httpOnly: true,
  sameSite: "lax",
  secure: clientEnv.NEXT_PUBLIC_SITE_URL.startsWith("https://"),
});
