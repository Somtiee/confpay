import type { ComponentProps } from "react";
import { SettingsSection } from "@/components/settings-section";
import { OwnEmail } from "./own-email";

export function EmailSettings(props: ComponentProps<typeof OwnEmail>) {
  return (
    <SettingsSection
      id="email"
      title="Email (optional)"
      description="A way to reach you. It cannot sign you in, and CONFPAY works without it. Your employer can see it once confirmed."
    >
      <OwnEmail {...props} />
    </SettingsSection>
  );
}
