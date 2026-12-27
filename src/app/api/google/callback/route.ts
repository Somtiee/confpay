import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { clientEnv } from "@/env/client";
import { MAILBOX_PLACES, PLACES } from "@/server/google/places";
import { finishConnecting, STATE_COOKIE } from "@/server/mail/connection";
import { finishProving, PROOF_COOKIE } from "@/server/mail/own-address";

/**
 * Where Google sends people back after CONFPAY asked it something: whether it may send from their
 * account, or what their address is. It signs nobody in, and does nothing for anyone who is not
 * signed in with their wallet already.
 */
export async function GET(request: Request) {
  const query = new URL(request.url).searchParams;
  const cookieStore = await cookies();
  const answer = {
    state: query.get("state"),
    code: query.get("code"),
    refused: query.get("error"),
  };
  const proof = await finishProving({
    ...answer,
    remembered: cookieStore.get(PROOF_COOKIE.name)?.value,
  });

  const respond = (cookie: typeof STATE_COOKIE | typeof PROOF_COOKIE, back: URL) => {
    const response = NextResponse.redirect(back);
    response.cookies.set(cookie.name, "", { ...cookie.options, maxAge: 0 });
    // The address of this page holds a code.
    response.headers.set("Referrer-Policy", "no-referrer");
    response.headers.set("Cache-Control", "no-store");
    return response;
  };
  if (proof) {
    const back = new URL(PLACES[proof.place], clientEnv.NEXT_PUBLIC_SITE_URL);
    back.searchParams.set("email", proof.outcome);
    return respond(PROOF_COOKIE, back);
  }

  const [remembered, from] = cookieStore.get(STATE_COOKIE.name)?.value.split(".") ?? [];
  const outcome = await finishConnecting({ ...answer, remembered }).catch((error: unknown) => {
    console.error("[google] connecting failed", {
      name: error instanceof Error ? error.name : "unknown",
    });
    return "unavailable" as const;
  });
  const place = MAILBOX_PLACES.find((one) => one === from) ?? "communication";
  const back = new URL(PLACES[place], clientEnv.NEXT_PUBLIC_SITE_URL);
  back.searchParams.set("google", outcome);
  return respond(STATE_COOKIE, back);
}
