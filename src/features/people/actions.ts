"use server";

import { getAddress } from "viem";
import { z } from "zod";
import { assignableRoles, type MemberRole, type Workspace } from "@/features/access/roles";
import { type ActionResult, failed } from "@/lib/action-result";
import { authoriseEmployer, requireSession } from "@/server/auth/session";
import { queueInvitations } from "@/server/mail/invitations";
import { requireSupabase } from "@/server/supabase/client";
import { invitationLink } from "./invitation-link";
import { NOT_ALLOWED, outcome } from "./outcome";
import { type InvitationInput, invitationSchema, roleSchema } from "./schema";

const uuid = z.uuid();
const workspaceSchema = z.enum(["employer", "employee"]);

export type Invited = {
  id: string;
  wallet: string;
  link: string;
  /** Where it was emailed, and what stood in the way if it was not. */
  email: { to: string; problem: string | null } | null;
};

/** Returns the link to pass on. It is a convenience: only the invited wallet can accept. */
export async function invitePerson(
  organisationId: string,
  input: InvitationInput,
): Promise<ActionResult<Invited>> {
  const parsed = invitationSchema.safeParse(input);
  if (!parsed.success) return failed("Check the highlighted details.");
  const { role, email } = parsed.data;
  const wallet = getAddress(parsed.data.wallet);
  const access = await authoriseEmployer(organisationId, (own) =>
    assignableRoles(own).includes(role),
  );
  if (!access) return failed(NOT_ALLOWED);

  const { data, error } = await (
    await requireSupabase()
  ).rpc("create_invitation", {
    target_organisation: organisationId,
    invitee_wallet: wallet,
    invitee_role: role,
  });
  const result = outcome("inviting", error);
  if (!result.ok) return result;
  const id = data!;
  const [problem = null] = email ? await queueInvitations([{ id, address: email }]) : [];
  return {
    ok: true,
    data: { id, wallet, link: invitationLink(id), email: email ? { to: email, problem } : null },
  };
}

export async function revokeInvitation(invitationId: string): Promise<ActionResult> {
  await requireSession();
  if (!uuid.safeParse(invitationId).success) return failed(NOT_ALLOWED);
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
    return failed(NOT_ALLOWED);
  }
  const access = await authoriseEmployer(organisationId, (own) =>
    assignableRoles(own).includes(role),
  );
  if (!access) return failed(NOT_ALLOWED);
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
    return failed(NOT_ALLOWED);
  }
  const access = await authoriseEmployer(organisationId, (own) => assignableRoles(own).length > 0);
  if (!access) return failed(NOT_ALLOWED);
  const { error } = await (
    await requireSupabase()
  ).rpc("remove_member_role", {
    target_organisation: organisationId,
    target_user: userId,
    target_workspace: workspace,
  });
  return outcome("removing a member", error);
}
