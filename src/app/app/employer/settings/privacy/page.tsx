import type { Metadata } from "next";
import { SettingSwitch } from "@/components/setting-switch";
import { SettingsSection } from "@/components/settings-section";
import { Alert } from "@/components/ui/alert";
import { managesOrganisation } from "@/features/access/roles";
import { saveOrganisationSetting } from "@/features/preferences/actions";
import { getOrganisationSettings } from "@/features/workforce/queries";
import { requireWorkspace } from "@/server/auth/session";
import type { OrganisationSettings } from "@/server/supabase/database.types";

export const metadata: Metadata = { title: "Privacy and alerts" };

type Option = { setting: keyof OrganisationSettings; label: string; hint?: string };

const PAY: Option[] = [
  {
    setting: "admins_read_pay",
    label: "Administrators",
    hint: "They also see and add payslips and statements.",
  },
  {
    setting: "auditors_read_pay",
    label: "Auditors",
    hint: "They can open these, and change nothing.",
  },
];
const WALLETS: Option[] = [
  {
    setting: "approve_payout_wallets",
    label: "Approve pay wallets first",
    hint: "Nobody can be paid to a new wallet until an owner or administrator approves it.",
  },
];
const ALERTS: Option[] = [
  { setting: "notify_approvers", label: "Owners and administrators, when a payment needs them" },
  {
    setting: "notify_wallet_changes",
    label: "Your payroll team, when someone's pay wallet changes",
  },
];

export default async function PrivacyPage() {
  const { membership } = await requireWorkspace("employer");
  const { organisationId, role } = membership;
  const settings = await getOrganisationSettings(organisationId);
  const owner = role === "owner";
  const manages = managesOrganisation(role);

  const switches = (options: readonly Option[], editable: boolean) => (
    <div className="space-y-5">
      {options.map(({ setting, label, hint }) =>
        editable ? (
          <SettingSwitch
            key={setting}
            label={label}
            hint={hint}
            checked={settings[setting]}
            action={saveOrganisationSetting.bind(null, organisationId, setting)}
          />
        ) : (
          <div key={setting} className="flex justify-between gap-4 text-sm">
            <span>
              <span className="block font-medium">{label}</span>
              {hint ? <span className="block text-muted-foreground">{hint}</span> : null}
            </span>
            <span className="shrink-0 text-muted-foreground">
              {settings[setting] ? "On" : "Off"}
            </span>
          </div>
        ),
      )}
    </div>
  );

  return (
    <div key={organisationId}>
      {owner ? null : (
        <Alert className="mb-8">
          {manages
            ? "You can change the alerts. Only owners decide who reads pay and how wallets are approved."
            : "Only owners and administrators can change these settings."}
        </Alert>
      )}
      <SettingsSection
        title="Who else reads agreed pay"
        description="Owners and payroll managers always can. It covers agreed pay, payslips and statements. Every time agreed pay is opened, the activity log says by whom."
      >
        {switches(PAY, owner)}
      </SettingsSection>
      <SettingsSection
        title="Pay wallets"
        description="People choose where they are paid. If someone took over their account, a new wallet is what they would set. This puts one of you in between."
      >
        {switches(WALLETS, owner)}
      </SettingsSection>
      <SettingsSection
        title="Alerts in CONFPAY"
        description="Each person can still turn these off for themselves."
      >
        {switches(ALERTS, manages)}
      </SettingsSection>
      <SettingsSection
        title="Email"
        description="CONFPAY cannot send invitations by email yet. This is kept for when it can. An email never proves whose wallet it is: accepting still takes the invited wallet's signature."
      >
        {switches(
          [{ setting: "email_invitations", label: "Email invitations to people with an address" }],
          manages,
        )}
      </SettingsSection>
    </div>
  );
}
