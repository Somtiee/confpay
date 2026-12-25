import { type NextRequest, NextResponse } from "next/server";
import { clientEnv } from "@/env/client";
import { createSupabaseClient } from "@/server/supabase/client";

/**
 * Where Google returns to, and where Supabase's default email links end. Those links only work in the
 * browser that asked for them; ours, in supabase/templates, work anywhere.
 */
export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get("code");
  const supabase = await createSupabaseClient();
  const result = code && supabase ? await supabase.auth.exchangeCodeForSession(code) : null;

  let destination = "/sign-in?notice=link";
  if (result && !result.error) {
    // The library reports what the link was for, but its types do not mention it.
    const recovering = "redirectType" in result.data && result.data.redirectType === "recovery";
    destination = recovering ? "/reset-password" : "/app";
  }
  return NextResponse.redirect(new URL(destination, clientEnv.NEXT_PUBLIC_SITE_URL));
}
