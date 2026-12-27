import "server-only";
import { managesOrganisation } from "@/features/access/roles";
import { getOrganisation } from "@/features/organisation/queries";
import { PAY_FREQUENCIES } from "@/features/organisation/schema";
import { getPaymentControls } from "@/features/payments/queries";
import { getMembers } from "@/features/people/queries";
import type { Classification } from "@/features/workforce/fields";
import { PAY_STATES } from "@/features/workforce/pay-state";
import { getPayees } from "@/features/workforce/queries";
import type { Readiness } from "./payroll-studio";

type Payee = {
  id: string;
  name: string;
  detail: string;
  /** Employees and contractors are listed and filtered apart. */
  kind: Classification;
  /** Why they cannot be paid now, to follow their name. Null when they can. */
  blocker: string | null;
};

/** How many people could approve something: owners and administrators, less whoever prepared it. */
export async function countApprovers(organisationId: string, except: string | null = null) {
  const members = await getMembers(organisationId, "employer");
  return members.filter(({ role, userId }) => managesOrganisation(role) && userId !== except)
    .length;
}

export const approvalCheck = (needed: number, available: number): Readiness => ({
  label: "Approvals",
  ok: available >= needed,
  detail:
    available >= needed
      ? `${needed} needed, ${available} ${available === 1 ? "person" : "people"} can give ${needed === 1 ? "it" : "them"}`
      : `${needed} needed, and only ${available} can give ${available === 1 ? "one" : "them"}. Add an administrator`,
  href: "/app/employer/settings/team",
});

/** Everything a pay run depends on, as it is in the database now. */
export async function getPayrollReadiness(organisationId: string) {
  const [organisation, controls, workers, approvers] = await Promise.all([
    getOrganisation(organisationId),
    getPaymentControls(organisationId),
    getPayees(organisationId),
    countApprovers(organisationId),
  ]);
  const payees: Payee[] = workers.map((worker) => ({
    id: worker.userId!,
    name: worker.name,
    detail: worker.detail,
    kind: worker.classification,
    blocker: PAY_STATES[worker.payState].reason,
  }));
  const verified = Boolean(organisation.treasury?.verifiedAt);
  const approvals = Number(controls.policy.approvals);
  const signers = controls.executors.size;

  const checks: Readiness[] = [
    {
      label: "Treasury wallet",
      ok: verified,
      detail: verified ? "Registered by its own signature" : "Register your treasury",
      href: "/app/employer/settings/payments",
    },
    {
      label: "Someone to sign",
      ok: signers > 0,
      detail:
        signers > 0
          ? `${signers} ${signers === 1 ? "person" : "people"} may authorise payments`
          : "Appoint who authorises payments",
      href: "/app/employer/settings/payments",
    },
    approvalCheck(approvals, approvers),
  ];
  return {
    organisation,
    /** The same people, as the workforce list knows them. */
    workers,
    payees,
    checks,
    approvals,
    frequency:
      PAY_FREQUENCIES.find(({ value }) => value === organisation.payFrequency)?.label ?? null,
  };
}
