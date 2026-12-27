"use client";

import { SettingSwitch } from "@/components/setting-switch";
import { SettingsSection } from "@/components/settings-section";
import type { Workspace } from "@/features/access/roles";
import type { UserSettings } from "@/server/supabase/database.types";
import { saveSetting } from "./actions";

const TOPICS = [
  {
    topic: "reminders",
    label: "Payday reminders",
    hint: "Your next payday, and pay runs that are due",
    added: true,
  },
  {
    topic: "approvals",
    label: "Approvals",
    hint: "Payments that wait for you, and what became of them",
    for: "employer",
    added: true,
  },
  { topic: "payments", label: "Payments", hint: "On their way, paid, or failed" },
  {
    topic: "payslips",
    label: "Payslips",
    hint: "When a new one is ready",
    for: "employee",
    added: true,
  },
  { topic: "documents", label: "Documents", hint: "Files shared with you" },
  { topic: "people", label: "People", hint: "Who joined, and changes to your own record" },
  {
    topic: "announcements",
    label: "Announcements",
    hint: "What your employer tells everyone",
    for: "employee",
  },
] as const satisfies readonly {
  topic: string;
  label: string;
  hint: string;
  for?: Workspace;
  /** Whether it takes the newest update of the database. */
  added?: true;
}[];

export function NotificationSettings({
  settings,
  email,
  workspaces,
  ready,
  mailbox,
}: {
  settings: UserSettings;
  /** Their confirmed address, if they gave one. */
  email: string | null;
  /** The portals they use, here or in another organisation. */
  workspaces: readonly Workspace[];
  /** Whether the database knows about email. */
  ready: boolean;
  /** An organisation of theirs that can send to them now. */
  mailbox: string | null;
}) {
  const topics = TOPICS.filter(
    (one) =>
      (ready || !("added" in one)) &&
      (!("for" in one) || workspaces.some((own) => own === one.for)),
  );
  return (
    <>
      <SettingsSection
        title="Notifications"
        description="What appears under the bell in CONFPAY. Changes to your wallets always do."
      >
        <div className="space-y-5">
          {topics.map(({ topic, label, hint }) => (
            <SettingSwitch
              key={topic}
              label={label}
              hint={hint}
              checked={settings[`app_${topic}`]}
              action={(checked) => saveSetting({ [`app_${topic}`]: checked })}
            />
          ))}
        </div>
      </SettingsSection>
      <SettingsSection
        title="By email as well (optional)"
        description="Short notices with a link. Amounts are never in them, and nothing depends on them. You do not need Gmail yourself."
      >
        {!ready ? (
          <p className="text-sm text-muted-foreground">
            Email is not available on this site yet. Everything reaches you in CONFPAY.
          </p>
        ) : !email ? (
          <p className="text-sm text-muted-foreground">
            Add and confirm an email address above to choose. You do not need one.
          </p>
        ) : (
          <div className="space-y-5">
            <SettingSwitch
              label={`Send notices to ${email}`}
              hint={
                mailbox
                  ? undefined
                  : "Nothing is sent for now: no organisation you belong to has connected a mailbox."
              }
              checked={settings.email_enabled}
              action={(checked) => saveSetting({ email_enabled: checked })}
            />
            {settings.email_enabled ? (
              <div className="space-y-5 border-t pt-5">
                {topics.map(({ topic, label }) => (
                  <SettingSwitch
                    key={topic}
                    label={label}
                    checked={settings[`email_${topic}`]}
                    action={(checked) => saveSetting({ [`email_${topic}`]: checked })}
                  />
                ))}
                <SettingSwitch
                  label="Security"
                  hint="When a wallet of yours changes. Your organisation's mailbox sends it, without details."
                  checked={settings.email_security}
                  action={(checked) => saveSetting({ email_security: checked })}
                />
              </div>
            ) : null}
          </div>
        )}
      </SettingsSection>
    </>
  );
}
