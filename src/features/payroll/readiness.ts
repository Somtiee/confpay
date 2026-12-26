import "server-only";
import { getOrganisation } from "@/features/organisation/queries";
import { PAY_FREQUENCIES } from "@/features/organisation/schema";
import { getPaymentControls } from "@/features/payments/queries";
import { getMembers, memberName } from "@/features/people/queries";
import { shortAddress } from "@/lib/address";
import type { Payee } from "./draft";
import type { Readiness } from "./payroll-studio";

/** Everything a pay run depends on, as it is in the database now. */
export async function getPayrollReadiness(organisationId: string) {
  const [organisation, controls, members] = await Promise.all([
    getOrganisation(organisationId),
    getPaymentControls(organisationId),
    getMembers(organisationId, "employee"),
  ]);
  const payees: Payee[] = members.map((member) => ({
    id: member.userId,
    name: memberName(member),
    detail: member.wallet ? shortAddress(member.wallet) : "Joined before wallets",
    kind: member.role === "contractor" ? "contractor" : "employee",
    hasWallet: member.hasWallet,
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
    payees,
    checks,
    approvals,
    frequency:
      PAY_FREQUENCIES.find(({ value }) => value === organisation.payFrequency)?.label ?? null,
  };
}
