import type { Metadata } from "next";
import { SettingsSection } from "@/components/settings-section";
import { Alert } from "@/components/ui/alert";
import { employerModules } from "@/config/modules";
import { managesOrganisation } from "@/features/access/roles";
import {
  OrganisationForm,
  OrganisationProfileForm,
  PayrollSettingsForm,
} from "@/features/organisation/forms";
import { getOrganisation } from "@/features/organisation/queries";
import { organisationValues, profileValues } from "@/features/organisation/values";
import { LinkWallet } from "@/features/wallets/link-wallet";
import { countryOptions } from "@/lib/countries";
import { requireWorkspace } from "@/server/auth/session";

export const metadata: Metadata = { title: employerModules.settings.label };

export default async function OrganisationSettingsPage() {
  const { membership } = await requireWorkspace("employer");
  const { details, payFrequency, wallet } = await getOrganisation(membership.organisationId);
  const readOnly = !managesOrganisation(membership.role);
  const form = { organisationId: details.id, submitLabel: "Save changes", readOnly, compact: true };

  // Keyed by organisation, so switching to another one starts the forms afresh.
  return (
    <div key={details.id}>
      {readOnly ? (
        <Alert className="mb-8">Only owners and administrators can change these settings.</Alert>
      ) : null}
      <SettingsSection title="Details" description="The name your people see in invitations.">
        <OrganisationForm {...form} defaultValues={organisationValues(details)} />
      </SettingsSection>
      <SettingsSection title="Profile" description="Seen only by your organisation.">
        <OrganisationProfileForm
          {...form}
          defaultValues={profileValues(details)}
          countries={countryOptions()}
        />
      </SettingsSection>
      <SettingsSection title="Payroll" description="The starting point for your pay runs.">
        <PayrollSettingsForm
          {...form}
          defaultValues={{ payFrequency: payFrequency ?? undefined }}
        />
      </SettingsSection>
      <SettingsSection
        title="Payment wallet"
        description="Payroll will be paid from it. Changes appear in the activity log."
      >
        {readOnly ? (
          <p className="font-mono text-sm break-all">{wallet ?? "No wallet added yet"}</p>
        ) : (
          <LinkWallet owner={{ kind: "organisation", id: details.id }} saved={wallet} />
        )}
      </SettingsSection>
    </div>
  );
}
