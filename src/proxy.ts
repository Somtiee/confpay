import { createServerClient } from "@supabase/ssr";
import { type NextRequest, NextResponse } from "next/server";
import { supabaseConfig } from "@/env/client";

/**
 * Refreshes the Supabase session cookie, which Server Components cannot do themselves.
 * Access control is not here: every protected page checks it in src/server/auth/session.ts.
 */
export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request });
  if (!supabaseConfig) return response;

  const supabase = createServerClient(supabaseConfig.url, supabaseConfig.publishableKey, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (cookiesToSet, headers) => {
        for (const { name, value } of cookiesToSet) request.cookies.set(name, value);
        response = NextResponse.next({ request });
        for (const { name, value, options } of cookiesToSet) {
          response.cookies.set(name, value, options);
        }
        for (const [name, value] of Object.entries(headers)) response.headers.set(name, value);
      },
    },
  });
  await supabase.auth.getClaims();

  return response;
}

// Marketing pages are public and static, so only routes that read the session pay for this.
export const config = {
  matcher: [
    "/employer/:path*",
    "/employee/:path*",
    "/workspace",
    "/notifications",
    "/account",
    "/sign-in",
    "/register",
  ],
};
