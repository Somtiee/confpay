"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { WORKSPACE_HOME } from "@/features/access/access";
import { type ActionResult, failed } from "@/lib/action-result";
import {
  ORGANISATION_COOKIE,
  ORGANISATION_COOKIE_OPTIONS,
  requireSession,
} from "@/server/auth/session";
import { requireSupabase } from "@/server/supabase/client";

const PROBLEMS: Record<string, string> = {
  invitation_expired: "This invitation has expired. Ask for a new one.",
  invitation_used: "This invitation has already been used.",
  invitation_invalid: "This invitation is no longer valid. Ask for a new one.",
  invitation_wrong_wallet: "This invitation is for a different wallet.",
  already_member: "You already have a role in this organisation.",
};

/** The database checks that the invited wallet is one the caller has verified. */
export async function acceptInvitation(id: string): Promise<ActionResult> {
  await requireSession();
  if (!z.uuid().safeParse(id).success) return failed(PROBLEMS.invitation_invalid!);

  const supabase = await requireSupabase();
  const { data, error } = await supabase.rpc("accept_invitation", { invitation_id: id });
  if (error) {
    const problem = PROBLEMS[error.message];
    if (!problem) console.error("[invitations] accepting failed", { code: error.code });
    return failed(problem ?? "We could not accept the invitation. Try again in a moment.");
  }

  const { organisation_id, workspace } = data[0]!;
  (await cookies()).set(ORGANISATION_COOKIE, organisation_id, ORGANISATION_COOKIE_OPTIONS);
  redirect(WORKSPACE_HOME[workspace]);
}
