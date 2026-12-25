import type { MemberRole } from "@/server/supabase/database.types";

export type Workspace = "employer" | "employee";

export type Membership = { organisationId: string; organisationName: string; role: MemberRole };

const WORKSPACE_BY_ROLE: Record<MemberRole, Workspace> = {
  owner: "employer",
  admin: "employer",
  finance: "employer",
  employee: "employee",
};

export function membershipFor(memberships: Membership[], workspace: Workspace) {
  return memberships.find(({ role }) => WORKSPACE_BY_ROLE[role] === workspace) ?? null;
}

/** Where to land after sign-in. Null for someone who belongs to no organisation yet. */
export function defaultWorkspace(memberships: Membership[]): Workspace | null {
  if (membershipFor(memberships, "employer")) return "employer";
  if (membershipFor(memberships, "employee")) return "employee";
  return null;
}
