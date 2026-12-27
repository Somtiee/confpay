"use client";

import { SettingSwitch } from "@/components/setting-switch";
import { SettingsSection } from "@/components/settings-section";
import type { UserSettings } from "@/server/supabase/database.types";
import { saveSetting } from "./actions";

const TOPICS = [
  { topic: "payments", label: "Payments", hint: "Paydays, approvals, and money that reached you" },
  { topic: "people", label: "People", hint: "Who joined, and changes to your own record" },
  { topic: "documents", label: "Documents", hint: "Payslips, and files shared with you" },
] as const;

export function NotificationSettings({
  settings,
  email,
}: {
  settings: UserSettings;
  /** Their confirmed address, if they gave one. */
  email: string | null;
}) {
  return (
    <>
      <SettingsSection
        title="Notifications"
        description="What appears under the bell in CONFPAY. Changes to your wallets always do."
      >
        <div className="space-y-5">
          {TOPICS.map(({ topic, label, hint }) => (
            <SettingSwitch
              key={topic}
              label={label}
              hint={hint}
              checked={settings[`app_${topic}`]}
              action={(checked) => saveSetting({ [`app_${topic}`]: checked })}
            />
          ))}
          <SettingSwitch
            label="Announcements"
            hint="What your employer tells everyone"
            checked={settings.app_announcements}
            action={(checked) => saveSetting({ app_announcements: checked })}
          />
        </div>
      </SettingsSection>
      <SettingsSection
        title="By email as well"
        description="CONFPAY cannot send these yet. Your choice is kept for when it can, and nothing ever depends on it."
      >
        {email ? (
          <div className="space-y-5">
            {TOPICS.map(({ topic, label }) => (
              <SettingSwitch
                key={topic}
                label={label}
                checked={settings[`email_${topic}`]}
                action={(checked) => saveSetting({ [`email_${topic}`]: checked })}
              />
            ))}
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">
            Add and confirm an email address above to choose. You do not need one.
          </p>
        )}
      </SettingsSection>
    </>
  );
}
