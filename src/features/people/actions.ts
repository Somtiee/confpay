"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { clientEnv } from "@/env/client";
import { assignableRoles, type MemberRole, type Workspace } from "@/features/access/roles";
import { type ActionResult, done, failed } from "@/lib/action-result";
import { authoriseEmployer, requireSession } from "@/server/auth/session";
import { requireSupabase } from "@/server/supabase/client";
import { type InvitationInput, invitationSchema, roleSchema } from "./schema";

const uuid = z.uuid();
const workspaceSchema = z.enum(["employer", "employee"]);

/** The refusals the database functions raise. It has the last word on who may do what. */
const REFUSALS: Record<string, string> = {
  not_allowed: "Your role does not allow this.",
  already_member: "That person already has a role here. Change it in the list instead.",
  last_owner: "An organisation needs an owner. Make someone else an owner first.",
  invitation_used: "That invitation has already been accepted.",
};

function outcome(action: string, error: { code?: string; message: string } | null): ActionResult {
  if (error) {
    const refusal = REFUSALS[error.message];
    if (!refusal) console.error(`[people] ${action} failed`, { code: error.code });
    return failed(refusal ?? "That did not work. Try again in a moment.");
  }
  revalidatePath("/app/employer", "layout");
  revalidatePath("/onboarding/team");
  return done;
}

/** Returns the link to pass on. It cannot be shown again: only a hash of its token is stored. */
export async function invitePerson(
  organisationId: string,
  input: InvitationInput,
): Promise<ActionResult<{ email: string; link: string }>> {
  const parsed = invitationSchema.safeParse(input);
  if (!parsed.success) return failed("Check the email address and the role.");
  const { email, role } = parsed.data;
  const access = await authoriseEmployer(organisationId, (own) =>
    assignableRoles(own).includes(role),
  );
  if (!access) return failed(REFUSALS.not_allowed!);

  const { data, error } = await (
    await requireSupabase()
  ).rpc("create_invitation", {
    target_organisation: organisationId,
    invitee_email: email,
    invitee_role: role,
  });
  const result = outcome("inviting", error);
  if (!result.ok) return result;
  return {
    ok: true,
    data: { email, link: new URL(`/invite/${data}`, clientEnv.NEXT_PUBLIC_SITE_URL).toString() },
  };
}

export async function revokeInvitation(invitationId: string): Promise<ActionResult> {
  await requireSession();
  if (!uuid.safeParse(invitationId).success) return failed(REFUSALS.not_allowed!);
  const { error } = await (
    await requireSupabase()
  ).rpc("revoke_invitation", {
    invitation_id: invitationId,
  });
  return outcome("revoking an invitation", error);
}

export async function changeRole(
  organisationId: string,
  userId: string,
  role: MemberRole,
): Promise<ActionResult> {
  if (!uuid.safeParse(userId).success || !roleSchema.safeParse(role).success) {
    return failed(REFUSALS.not_allowed!);
  }
  const access = await authoriseEmployer(organisationId, (own) =>
    assignableRoles(own).includes(role),
  );
  if (!access) return failed(REFUSALS.not_allowed!);
  const { error } = await (
    await requireSupabase()
  ).rpc("change_member_role", {
    target_organisation: organisationId,
    target_user: userId,
    new_role: role,
  });
  return outcome("changing a role", error);
}

export async function removeMember(
  organisationId: string,
  userId: string,
  workspace: Workspace,
): Promise<ActionResult> {
  if (!uuid.safeParse(userId).success || !workspaceSchema.safeParse(workspace).success) {
    return failed(REFUSALS.not_allowed!);
  }
  const access = await authoriseEmployer(organisationId, (own) => assignableRoles(own).length > 0);
  if (!access) return failed(REFUSALS.not_allowed!);
  const { error } = await (
    await requireSupabase()
  ).rpc("remove_member_role", {
    target_organisation: organisationId,
    target_user: userId,
    target_workspace: workspace,
  });
  return outcome("removing a member", error);
}
