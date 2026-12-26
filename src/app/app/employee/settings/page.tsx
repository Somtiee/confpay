import type { Metadata } from "next";
import { PageHeading } from "@/components/page-heading";
import { SettingsSection } from "@/components/settings-section";
import { employeeModules } from "@/config/modules";
import { SessionSettings } from "@/features/auth/session-settings";
import { EmailSettings } from "@/features/contact-email/email-settings";
import { NotificationSettings } from "@/features/preferences/notification-settings";
import { getDevices, getOwnSettings } from "@/features/preferences/queries";
import { ProfileForm } from "@/features/profile/profile-form";
import { PayoutWallet, SignInWallets } from "@/features/wallets/own-wallets";
import { getOwnWallets, getPayoutWallet } from "@/features/wallets/queries";
import { countryOptions } from "@/lib/countries";
import { requireWorkspace } from "@/server/auth/session";

export const metadata: Metadata = { title: employeeModules.settings.label };

export default async function EmployeeSettingsPage() {
  const { session } = await requireWorkspace("employee");
  const { profile, userId } = session;
  const [wallets, payout, settings, devices] = await Promise.all([
    getOwnWallets(userId),
    getPayoutWallet(userId),
    getOwnSettings(userId),
    getDevices(userId),
  ]);
  return (
    <>
      <PageHeading title={employeeModules.settings.label} />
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
        title="Where you are paid"
        description="Your employer can see the address and is told when it changes. They may have to approve a new one before you can be paid to it."
      >
        <PayoutWallet wallets={wallets} saved={payout} />
      </SettingsSection>
      <SettingsSection
        title="Sign-in wallets"
        description="Any of these signs you in. A second one keeps you from being locked out if you lose the first. Only you can see this list."
      >
        <SignInWallets wallets={wallets} current={session.wallet} />
      </SettingsSection>
      <EmailSettings email={session.email} />
      <NotificationSettings settings={settings} email={session.email} />
      <SessionSettings
        devices={devices}
        current={session.sessionId}
        hours={settings.session_hours}
      />
    </>
  );
}
