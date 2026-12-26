import { SettingsSection } from "@/components/settings-section";
import { Button } from "@/components/ui/button";
import { signOutEverywhere } from "./actions";
import { SignOutForm } from "./sign-out-form";

export function SessionSettings() {
  return (
    <SettingsSection
      title="Signed-in devices"
      description="A sign-in lasts 24 hours. This ends all of them at once, here and on every other device."
    >
      <SignOutForm action={signOutEverywhere}>
        <Button variant="danger">Sign out everywhere</Button>
      </SignOutForm>
    </SettingsSection>
  );
}
