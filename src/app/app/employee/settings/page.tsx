import { WalletCards } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { PageHeading } from "@/components/page-heading";
import { SettingsSection } from "@/components/settings-section";
import { Button } from "@/components/ui/button";
import { employeeModules } from "@/config/modules";
import { SessionSettings } from "@/features/auth/session-settings";
import { EmailSettings } from "@/features/contact-email/email-settings";
import { NotificationSettings } from "@/features/preferences/notification-settings";
import { getDevices, getEmailReach, getOwnSettings } from "@/features/preferences/queries";
import { ProfileForm } from "@/features/profile/profile-form";
import { countryOptions } from "@/lib/countries";
import { requireWorkspace } from "@/server/auth/session";

export const metadata: Metadata = { title: employeeModules.settings.label };

export default async function EmployeeSettingsPage({
  searchParams,
}: PageProps<"/app/employee/settings">) {
  const { session } = await requireWorkspace("employee");
  const { profile, userId } = session;
  const [settings, devices, { ways, ...reach }, { email: outcome }] = await Promise.all([
    getOwnSettings(userId),
    getDevices(userId),
    getEmailReach(),
    searchParams,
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
        title="Your wallets"
        description="Where you are paid, and the wallets that sign you in, have a page of their own."
      >
        <Button asChild variant="outline">
          <Link href={employeeModules.wallet.href}>
            <WalletCards aria-hidden /> Go to your wallet
          </Link>
        </Button>
      </SettingsSection>
      <EmailSettings
        email={session.email}
        ways={ways}
        place="settings"
        outcome={typeof outcome === "string" ? outcome : undefined}
      />
      <div id="notifications" className="scroll-mt-24">
        <NotificationSettings
          settings={settings}
          email={session.email}
          workspaces={session.memberships.map(({ workspace }) => workspace)}
          {...reach}
        />
      </div>
      <SessionSettings
        devices={devices}
        current={session.sessionId}
        hours={settings.session_hours}
      />
    </>
  );
}
