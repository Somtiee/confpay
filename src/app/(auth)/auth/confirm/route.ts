import { type NextRequest, NextResponse } from "next/server";
import { clientEnv } from "@/env/client";
import { createSupabaseClient } from "@/server/supabase/client";

/** Where the link in the confirmation email lands. */
export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get("code");
  const supabase = await createSupabaseClient();
  const { error } = (code && (await supabase?.auth.exchangeCodeForSession(code))) || {
    error: true,
  };
  // The exchange only works in the browser that registered. Elsewhere the address is confirmed all
  // the same, so signing in is the next step rather than an error.
  return NextResponse.redirect(
    new URL(error ? "/sign-in" : "/workspace", clientEnv.NEXT_PUBLIC_SITE_URL),
  );
}
