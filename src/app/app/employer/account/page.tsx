import type { Metadata } from "next";
import { PageHeading } from "@/components/page-heading";
import { SettingsSection } from "@/components/settings-section";
import { employerModules } from "@/config/modules";
import { SessionSettings } from "@/features/auth/session-settings";
import { EmailSettings } from "@/features/contact-email/email-settings";
import { NotificationSettings } from "@/features/preferences/notification-settings";
import { getDevices, getEmailReach, getOwnSettings } from "@/features/preferences/queries";
import { ProfileForm } from "@/features/profile/profile-form";
import { SignInWallets } from "@/features/wallets/own-wallets";
import { getOwnWallets } from "@/features/wallets/queries";
import { countryOptions } from "@/lib/countries";
import { requireWorkspace } from "@/server/auth/session";

export const metadata: Metadata = { title: employerModules.account.label };

export default async function AccountPage({ searchParams }: PageProps<"/app/employer/account">) {
  const { session } = await requireWorkspace("employer");
  const { profile } = session;
  const [wallets, settings, devices, { ways, ...reach }, { email: outcome }] = await Promise.all([
    getOwnWallets(session.userId),
    getOwnSettings(session.userId),
    getDevices(session.userId),
    getEmailReach(),
    searchParams,
  ]);
  return (
    <>
      <PageHeading title={employerModules.account.label} />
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
      <SettingsSection
        title="Sign-in wallets"
        description="Any of these signs you in. A second one keeps you from being locked out if you lose the first. Only you can see this list."
      >
        <SignInWallets wallets={wallets} current={session.wallet} />
      </SettingsSection>
      <EmailSettings
        email={session.email}
        ways={ways}
        place="account"
        outcome={typeof outcome === "string" ? outcome : undefined}
      />
      <NotificationSettings
        settings={settings}
        email={session.email}
        workspaces={session.memberships.map(({ workspace }) => workspace)}
        {...reach}
      />
      <SessionSettings
        devices={devices}
        current={session.sessionId}
        hours={settings.session_hours}
      />
    </>
  );
}
