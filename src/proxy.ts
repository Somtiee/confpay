import { createServerClient } from "@supabase/ssr";
import { type NextRequest, NextResponse } from "next/server";
import { supabaseConfig } from "@/env/client";
import { patientFetch } from "@/server/supabase/patience";
import { sessionCookieOptions } from "@/server/supabase/session-cookies";

const SIGNED_IN_PAGES = /^\/(app|onboarding|welcome|start)(\/|$)/;

/**
 * Refreshes the Supabase session cookie, which Server Components cannot do themselves, and sends
 * signed-out visitors to the sign-in page with a way back. That is a courtesy, not the access
 * control: every protected page and action checks for itself in src/server/auth/session.ts.
 */
export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request });
  if (!supabaseConfig) return response;

  const hadSession = request.cookies.getAll().some(({ name }) => /^sb-.*-auth-token/.test(name));
  const supabase = createServerClient(supabaseConfig.url, supabaseConfig.publishableKey, {
    global: { fetch: patientFetch },
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (cookiesToSet, headers) => {
        for (const { name, value } of cookiesToSet) request.cookies.set(name, value);
        response = NextResponse.next({ request });
        for (const { name, value, options } of cookiesToSet) {
          response.cookies.set(name, value, sessionCookieOptions(options));
        }
        for (const [name, value] of Object.entries(headers)) response.headers.set(name, value);
      },
    },
  });
  const { data } = await supabase.auth.getClaims();

  // Server actions post to the page they are on. They answer for themselves.
  if (data || request.method !== "GET" || !SIGNED_IN_PAGES.test(request.nextUrl.pathname)) {
    return response;
  }
  const signIn = request.nextUrl.clone();
  signIn.pathname = "/sign-in";
  signIn.search = "";
  if (request.nextUrl.pathname !== "/app")
    signIn.searchParams.set("next", request.nextUrl.pathname);
  if (hadSession) signIn.searchParams.set("notice", "expired");
  const redirect = NextResponse.redirect(signIn);
  for (const cookie of response.cookies.getAll()) redirect.cookies.set(cookie);
  return redirect;
}

// Marketing pages are public and static, so only routes that read the session pay for this.
export const config = {
  matcher: [
    "/app/:path*",
    "/onboarding/:path*",
    "/welcome/:path*",
    "/start",
    "/invite/:path*",
    "/sign-in",
    "/api/visitor",
  ],
};
