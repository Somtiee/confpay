"use server";

import { revalidatePath } from "next/cache";
import { getAddress } from "viem";
import { z } from "zod";
import { assignableRoles, type MemberRole, type Workspace } from "@/features/access/roles";
import { type ActionResult, done, failed } from "@/lib/action-result";
import { authoriseEmployer, requireSession } from "@/server/auth/session";
import { requireSupabase } from "@/server/supabase/client";
import { invitationLink } from "./invitation-link";
import { type InvitationInput, invitationSchema, roleSchema } from "./schema";

const uuid = z.uuid();
const workspaceSchema = z.enum(["employer", "employee"]);

/** The refusals the database functions raise. It has the last word on who may do what. */
const REFUSALS: Record<string, string> = {
  not_allowed: "Your role does not allow this.",
  already_member: "That wallet already has a role here. Change it in the list instead.",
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

/** Returns the link to pass on. It is a convenience: only the invited wallet can accept. */
export async function invitePerson(
  organisationId: string,
  input: InvitationInput,
): Promise<ActionResult<{ wallet: string; link: string }>> {
  const parsed = invitationSchema.safeParse(input);
  if (!parsed.success) return failed("Check the wallet address and the role.");
  const { role } = parsed.data;
  const wallet = getAddress(parsed.data.wallet);
  const access = await authoriseEmployer(organisationId, (own) =>
    assignableRoles(own).includes(role),
  );
  if (!access) return failed(REFUSALS.not_allowed!);

  const { data, error } = await (
    await requireSupabase()
  ).rpc("create_invitation", {
    target_organisation: organisationId,
    invitee_wallet: wallet,
    invitee_role: role,
  });
  const result = outcome("inviting", error);
  if (!result.ok) return result;
  return {
    ok: true,
    data: { wallet, link: invitationLink(data!) },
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
