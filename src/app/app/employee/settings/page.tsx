import type { Metadata } from "next";
import { BlockchainProviders } from "@/blockchain/providers";
import { PageHeading } from "@/components/page-heading";
import { SettingsSection } from "@/components/settings-section";
import { employeeModules } from "@/config/modules";
import { SecuritySettings } from "@/features/auth/security-settings";
import { ProfileForm } from "@/features/profile/profile-form";
import { LinkWallet } from "@/features/wallets/link-wallet";
import { getPersonalWallet } from "@/features/wallets/queries";
import { countryOptions } from "@/lib/countries";
import { requireWorkspace } from "@/server/auth/session";

export const metadata: Metadata = { title: employeeModules.settings.label };

export default async function EmployeeSettingsPage() {
  const { session } = await requireWorkspace("employee");
  const { profile, userId } = session;
  const wallet = await getPersonalWallet(userId);
  return (
    <>
      <PageHeading title={employeeModules.settings.label}>{session.email}</PageHeading>
      <SettingsSection title="Profile" description="Your employer sees this. Colleagues do not.">
        <ProfileForm
          countries={countryOptions()}
          defaultValues={{
            fullName: profile.fullName,
            preferredName: profile.preferredName ?? "",
            country: profile.country ?? "",
          }}
        />
      </SettingsSection>
      <SettingsSection
        title="Wallet"
        description="Where your pay goes. Your employer can see the address and is told in their activity log when it changes."
      >
        <BlockchainProviders>
          <LinkWallet owner={{ kind: "person", id: userId }} saved={wallet} />
        </BlockchainProviders>
      </SettingsSection>
      <SecuritySettings />
    </>
  );
}
