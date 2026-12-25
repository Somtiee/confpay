"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { WORKSPACE_HOME } from "@/features/access/access";
import { signOut } from "@/features/auth/actions";
import { type ActionResult, failed } from "@/lib/action-result";
import { ORGANISATION_COOKIE, requireSession } from "@/server/auth/session";
import { requireSupabase } from "@/server/supabase/client";
import { forgetInvitation, rememberInvitation } from "./cookie";
import { TOKEN } from "./preview";

const PROBLEMS: Record<string, string> = {
  invitation_expired: "This invitation has expired. Ask for a new one.",
  invitation_used: "This invitation has already been used.",
  invitation_invalid: "This invitation is no longer valid. Ask for a new one.",
  invitation_wrong_account: "This invitation is for a different email address.",
  already_member: "You already have a role in this organisation.",
};

/** Keeps the invitation while someone registers or signs in. */
export async function continueInvitation(
  token: string,
  destination: "register" | "sign-in" | "switch-account",
) {
  if (!TOKEN.test(token)) redirect("/start");
  await rememberInvitation(token);
  if (destination === "switch-account") return signOut();
  redirect(destination === "register" ? "/register" : "/sign-in");
}

export async function acceptInvitation(token: string): Promise<ActionResult> {
  await requireSession();
  if (!TOKEN.test(token)) return failed(PROBLEMS.invitation_invalid!);

  const supabase = await requireSupabase();
  const { data, error } = await supabase.rpc("accept_invitation", { invitation_token: token });
  if (error) {
    const problem = PROBLEMS[error.message];
    if (!problem) console.error("[invitations] accepting failed", { code: error.code });
    return failed(problem ?? "We could not accept the invitation. Try again in a moment.");
  }

  const { organisation_id, workspace } = data[0]!;
  await forgetInvitation();
  (await cookies()).set(ORGANISATION_COOKIE, organisation_id, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
  });
  redirect(WORKSPACE_HOME[workspace]);
}

export async function dismissInvitation() {
  await forgetInvitation();
  redirect("/app");
}
