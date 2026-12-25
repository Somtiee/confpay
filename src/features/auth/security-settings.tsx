import Link from "next/link";
import { SettingsSection } from "@/components/settings-section";
import { Button } from "@/components/ui/button";
import { signOutEverywhere } from "./actions";
import { ChangePasswordForm } from "./password-forms";

export function SecuritySettings() {
  return (
    <>
      <SettingsSection
        title="Password"
        description={
          <>
            Changing it signs out your other devices. If you have forgotten it, or never set one,{" "}
            <Link href="/forgot-password" className="text-foreground underline underline-offset-4">
              ask for a link
            </Link>
            .
          </>
        }
      >
        <ChangePasswordForm />
      </SettingsSection>
      <SettingsSection
        title="Signed-in devices"
        description="Ends every session, this one included. Other devices can take up to an hour to notice."
      >
        <form action={signOutEverywhere}>
          <Button variant="danger">Sign out everywhere</Button>
        </form>
      </SettingsSection>
    </>
  );
}
