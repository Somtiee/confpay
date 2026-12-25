import "server-only";
import { cookies } from "next/headers";
import { clientEnv } from "@/env/client";

const NAME = "confpay-invitation";

/**
 * Carries an invitation through registration and sign-in, so its token never travels in the
 * addresses of those pages or their emails.
 */
export async function readPendingInvitation() {
  return (await cookies()).get(NAME)?.value ?? null;
}

export async function rememberInvitation(token: string) {
  (await cookies()).set(NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: clientEnv.NEXT_PUBLIC_SITE_URL.startsWith("https://"),
    path: "/",
    maxAge: 60 * 60 * 24,
  });
}

export async function forgetInvitation() {
  (await cookies()).delete(NAME);
}
