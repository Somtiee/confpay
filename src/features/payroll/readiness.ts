import "server-only";
import { getOrganisation } from "@/features/organisation/queries";
import { PAY_FREQUENCIES } from "@/features/organisation/schema";
import { getPaymentControls } from "@/features/payments/queries";
import { PAY_STATES } from "@/features/workforce/pay-state";
import { getPayees } from "@/features/workforce/queries";
import type { Payee } from "./draft";
import type { Readiness } from "./payroll-studio";

/** Everything a pay run depends on, as it is in the database now. */
export async function getPayrollReadiness(organisationId: string) {
  const [organisation, controls, workers] = await Promise.all([
    getOrganisation(organisationId),
    getPaymentControls(organisationId),
    getPayees(organisationId),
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
    {
      label: "Approvals",
      ok: false,
      detail: `${approvals} needed for each run, once runs can be sent`,
    },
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
