import type { Metadata } from "next";
import { ActionButton } from "@/components/action-button";
import { SettingsSection } from "@/components/settings-section";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { managesOrganisation } from "@/features/access/roles";
import { getOrganisation } from "@/features/organisation/queries";
import { setExecutor } from "@/features/payments/actions";
import { PolicyForm } from "@/features/payments/policy-form";
import { getPaymentControls } from "@/features/payments/queries";
import { mayAuthorise } from "@/features/payments/roles";
import { getMembers, memberName } from "@/features/people/queries";
import { TreasuryAddress, TreasuryWallet } from "@/features/wallets/treasury-wallet";
import { shortAddress } from "@/lib/address";
import { requireWorkspace } from "@/server/auth/session";

export const metadata: Metadata = { title: "Payment control" };

export default async function PaymentControlPage() {
  const { membership } = await requireWorkspace("employer");
  const { organisationId, role } = membership;
  const [{ treasury }, { policy, executors }, team] = await Promise.all([
    getOrganisation(organisationId),
    getPaymentControls(organisationId),
    getMembers(organisationId, "employer"),
  ]);
  const owner = role === "owner";
  const eligible = team.filter((member) => mayAuthorise(member.role));

  return (
    <div key={organisationId}>
      {owner ? null : (
        <Alert className="mb-8">
          {managesOrganisation(role)
            ? "You can change the treasury. Only owners set the approval policy and appoint wallets."
            : "Only owners and administrators can change these settings."}
        </Alert>
      )}
      <SettingsSection
        title="Treasury wallet"
        description="The wallet payroll is paid from. It is registered by its own signature, and is never assumed to be the one you sign in with. CONFPAY does not hold its keys."
      >
        {managesOrganisation(role) ? (
          <TreasuryWallet organisationId={organisationId} treasury={treasury} />
        ) : treasury ? (
          <TreasuryAddress treasury={treasury} />
        ) : (
          <p className="text-sm text-muted-foreground">No treasury registered yet.</p>
        )}
      </SettingsSection>
      <SettingsSection
        title="Approval policy"
        description="What it takes before a payment may be authorised. A stricter policy also applies to payments that are already approved."
      >
        <PolicyForm
          organisationId={organisationId}
          defaultValues={policy}
          approvers={team.filter((member) => managesOrganisation(member.role)).length}
          readOnly={!owner}
        />
      </SettingsSection>
      <SettingsSection
        title="Who authorises payments"
        description="After approval, one of these people signs for the payment with the wallet they joined with. Signing in or approving is never enough on its own, and the copilot cannot do it."
      >
        <ul className="-my-3 divide-y">
          {eligible.map((member) => {
            const appointed = executors.has(member.userId);
            const name = memberName(member);
            return (
              <li
                key={member.userId}
                className="flex flex-wrap items-center justify-between gap-3 py-3"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">{name}</p>
                  <p className="font-mono text-xs text-muted-foreground">
                    {member.wallet ? shortAddress(member.wallet) : "No wallet"}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  {appointed ? <Badge>May authorise</Badge> : null}
                  {owner ? (
                    <ActionButton
                      variant={appointed ? "ghost" : "outline"}
                      size="sm"
                      action={setExecutor.bind(null, organisationId, member.userId, !appointed)}
                      pendingLabel="Saving…"
                      aria-label={appointed ? `Stop ${name} authorising` : `Appoint ${name}`}
                    >
                      {appointed ? "Stop" : "Appoint"}
                    </ActionButton>
                  ) : null}
                </div>
              </li>
            );
          })}
        </ul>
      </SettingsSection>
    </div>
  );
}
