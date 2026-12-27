/**
 * Roles and what each may do. The interface uses this to offer only what will be accepted; the
 * database decides. tests/database/access.test.ts checks that the two agree.
 */
export const MEMBER_ROLES = [
  "owner",
  "admin",
  "payroll_manager",
  "auditor",
  "employee",
  "contractor",
] as const;
export type MemberRole = (typeof MEMBER_ROLES)[number];
export type Workspace = "employer" | "employee";

export const ROLE_DETAILS: Record<MemberRole, { label: string; summary: string }> = {
  owner: { label: "Owner", summary: "Full control, including who the other owners are." },
  admin: { label: "Administrator", summary: "Manages the organisation, its people and payroll." },
  payroll_manager: {
    label: "Payroll manager",
    summary: "Prepares payroll and adds people to pay.",
  },
  auditor: { label: "Auditor", summary: "Sees everything on the employer side, changes nothing." },
  employee: { label: "Employee", summary: "Sees their own pay and nothing else." },
  contractor: { label: "Contractor", summary: "Sees their own pay and nothing else." },
};

export function workspaceOf(role: MemberRole): Workspace {
  return role === "employee" || role === "contractor" ? "employee" : "employer";
}

/** Mirrors private.may_grant in the database. */
export function assignableRoles(role: MemberRole): MemberRole[] {
  switch (role) {
    case "owner":
      return [...MEMBER_ROLES];
    case "admin":
      return ["payroll_manager", "auditor", "employee", "contractor"];
    case "payroll_manager":
      return ["employee", "contractor"];
    default:
      return [];
  }
}

/** Owners and administrators edit the organisation, its payroll settings and its wallet. */
export const managesOrganisation = (role: MemberRole) => role === "owner" || role === "admin";

export const readsAuditLog = (role: MemberRole) => managesOrganisation(role) || role === "auditor";

/** Who adds and edits the people an organisation pays. */
export const runsWorkforce = (role: MemberRole) =>
  managesOrganisation(role) || role === "payroll_manager";

/** Who may read agreed pay. Owners can let administrators and auditors in; nobody else decides. */
export function readsPay(
  role: MemberRole,
  settings: { admins_read_pay: boolean; auditors_read_pay: boolean },
) {
  return (
    role === "owner" ||
    role === "payroll_manager" ||
    (role === "admin" && settings.admins_read_pay) ||
    (role === "auditor" && settings.auditors_read_pay)
  );
}

/** Preparing payroll means seeing what people are paid, so it takes both. */
export const preparesPayroll = (
  role: MemberRole,
  settings: { admins_read_pay: boolean; auditors_read_pay: boolean },
) => runsWorkforce(role) && readsPay(role, settings);
