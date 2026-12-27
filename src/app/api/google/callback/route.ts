import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { clientEnv } from "@/env/client";
import { finishConnecting, STATE_COOKIE } from "@/server/mail/connection";

/**
 * Where Google sends people back after they were asked whether CONFPAY may send from their account.
 * It connects a mailbox to an organisation. It signs nobody in, and does nothing for anyone who is
 * not signed in with their wallet already.
 */
export async function GET(request: Request) {
  const query = new URL(request.url).searchParams;
  const cookieStore = await cookies();
  const outcome = await finishConnecting({
    state: query.get("state"),
    remembered: cookieStore.get(STATE_COOKIE.name)?.value,
    code: query.get("code"),
    refused: query.get("error"),
  }).catch((error: unknown) => {
    console.error("[google] connecting failed", {
      name: error instanceof Error ? error.name : "unknown",
    });
    return "unavailable" as const;
  });

  const back = new URL("/app/employer/settings/communication", clientEnv.NEXT_PUBLIC_SITE_URL);
  back.searchParams.set("google", outcome);
  const response = NextResponse.redirect(back);
  response.cookies.set(STATE_COOKIE.name, "", { ...STATE_COOKIE.options, maxAge: 0 });
  // The address of this page holds a code.
  response.headers.set("Referrer-Policy", "no-referrer");
  response.headers.set("Cache-Control", "no-store");
  return response;
}
