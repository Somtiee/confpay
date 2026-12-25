import type { Metadata } from "next";
import { PageHeading } from "@/components/page-heading";
import { SettingsSection } from "@/components/settings-section";
import { employerModules } from "@/config/modules";
import { SecuritySettings } from "@/features/auth/security-settings";
import { ProfileForm } from "@/features/profile/profile-form";
import { countryOptions } from "@/lib/countries";
import { requireWorkspace } from "@/server/auth/session";

export const metadata: Metadata = { title: employerModules.account.label };

export default async function AccountPage() {
  const { session } = await requireWorkspace("employer");
  const { profile } = session;
  return (
    <>
      <PageHeading title={employerModules.account.label}>{session.email}</PageHeading>
      <SettingsSection title="Profile" description="How you appear to your organisation.">
        <ProfileForm
          countries={countryOptions()}
          defaultValues={{
            fullName: profile.fullName,
            preferredName: profile.preferredName ?? "",
            country: profile.country ?? "",
          }}
        />
      </SettingsSection>
      <SecuritySettings />
    </>
  );
}
