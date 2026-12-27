import type { Route } from "next";
import { managesOrganisation, type MemberRole, type Workspace } from "./roles";

export type Membership = {
  organisationId: string;
  organisationName: string;
  role: MemberRole;
  workspace: Workspace;
  /** False while the organisation's onboarding is unfinished. */
  organisationReady: boolean;
};

export const WORKSPACE_HOME = {
  employer: "/app/employer/overview",
  employee: "/app/employee/overview",
} as const satisfies Record<Workspace, Route>;

/**
 * The membership to use for a workspace. `preferred` comes from a cookie, so it can only choose
 * among memberships the database returned, never add one.
 */
export function membershipFor(
  memberships: readonly Membership[],
  workspace: Workspace,
  preferred?: string,
): Membership | null {
  const candidates = memberships.filter((membership) => membership.workspace === workspace);
  return (
    candidates.find(({ organisationId }) => organisationId === preferred) ?? candidates[0] ?? null
  );
}

/** Where someone lands after signing in. Null when they belong to no organisation. */
export function homeFor(memberships: readonly Membership[], preferred?: string): Route | null {
  const own = memberships.filter(({ organisationId }) => organisationId === preferred);
  const pool = own.length > 0 ? own : memberships;
  const membership = membershipFor(pool, "employer") ?? membershipFor(pool, "employee");
  return membership && WORKSPACE_HOME[membership.workspace];
}

/** Only those who can finish the set-up are held in it; everyone else may look around. */
export const mustFinishSetup = ({ organisationReady, role }: Membership) =>
  !organisationReady && managesOrganisation(role);

/** Everyone who pays this person, for telling one history from another. */
export const employersOf = (memberships: readonly Membership[]) =>
  memberships
    .filter(({ workspace }) => workspace === "employee")
    .map(({ organisationId, organisationName }) => ({
      id: organisationId,
      name: organisationName,
    }));
