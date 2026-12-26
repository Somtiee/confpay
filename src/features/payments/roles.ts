import type { MemberRole } from "@/features/access/roles";

/** Whose wallets an owner may appoint. Mirrors set_payment_executor in the database. */
export const mayAuthorise = (role: MemberRole) =>
  role === "owner" || role === "admin" || role === "payroll_manager";

/** Who may ask for a payment. Mirrors request_payment. */
export const mayPrepare = mayAuthorise;
