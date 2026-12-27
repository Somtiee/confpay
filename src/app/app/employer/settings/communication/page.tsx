import type { Metadata } from "next";
import Link from "next/link";
import { SettingSwitch } from "@/components/setting-switch";
import { SettingsSection } from "@/components/settings-section";
import { Alert } from "@/components/ui/alert";
import { Card, CardHeader } from "@/components/ui/card";
import { pageHref, PageLinks } from "@/components/ui/page-bar";
import { managesOrganisation, runsWorkforce } from "@/features/access/roles";
import { saveMailSetting } from "@/features/mail/actions";
import { DeliveryLog } from "@/features/mail/delivery-log";
import { Mailbox } from "@/features/mail/mailbox";
import {
  getDeliveries,
  getMailSettings,
  getUpcomingReminders,
  readCheckedMailStatus,
  readMailStatus,
} from "@/features/mail/queries";
import { ReminderList } from "@/features/mail/reminder-list";
import { MailRulesForm } from "@/features/mail/rules-form";
import { OUTCOMES } from "@/features/mail/words";
import { cutPage, pageFrom } from "@/lib/pages";
import { requireWorkspace } from "@/server/auth/session";
import { googleEnv } from "@/env/server";
import { mailConfigured } from "@/server/mail/connection";

export const metadata: Metadata = { title: "Communication" };

const HREF = "/app/employer/settings/communication";
const SIZE = 10;

const TOPICS = [
  { setting: "email_invitations", label: "Invitations", hint: "To the address you enter" },
  { setting: "email_reminders", label: "Payday reminders", hint: "To people about to be paid" },
  { setting: "email_approvals", label: "Approvals", hint: "To those who approve and sign" },
  {
    setting: "email_payments",
    label: "Payment updates",
    hint: "Paid only once the blockchain confirms it",
  },
  { setting: "email_payslips", label: "Payslips", hint: "That one is ready, never the payslip" },
  { setting: "email_documents", label: "Documents", hint: "That something was shared" },
  { setting: "email_people", label: "People", hint: "Joining, roles and status" },
  { setting: "email_announcements", label: "Announcements", hint: "Those you also send by email" },
] as const;

export default async function CommunicationPage({
  searchParams,
}: PageProps<"/app/employer/settings/communication">) {
  const { membership } = await requireWorkspace("employer");
  const { organisationId, organisationName, role } = membership;
  const manages = managesOrganisation(role);
  const query = await searchParams;
  const status = await (manages ? readCheckedMailStatus : readMailStatus)(organisationId);
  if (!status) {
    return (
      <Alert>
        Email needs an update of the database that has not been made yet. Whoever runs this site
        does that. Everything else works as before.
      </Alert>
    );
  }
  const [settings, reminders, deliveries] = await Promise.all([
    getMailSettings(organisationId),
    runsWorkforce(role) ? getUpcomingReminders(organisationId) : null,
    manages ? getDeliveries(organisationId, pageFrom(query.page), SIZE) : cutPage([], 1, SIZE),
  ]);
  const outcome = typeof query.google === "string" ? OUTCOMES[query.google] : undefined;

  return (
    <div key={organisationId}>
      {outcome ? (
        <Alert
          role={outcome.ok ? "status" : "alert"}
          variant={outcome.ok ? "success" : "danger"}
          className="mb-8"
        >
          {outcome.text}
        </Alert>
      ) : null}
      {manages ? null : (
        <Alert className="mb-8">Only owners and administrators can change these settings.</Alert>
      )}
      <SettingsSection
        title="Gmail (optional)"
        description="Connect an account of your organisation, and CONFPAY sends notices from it as well. It can only send: nobody signs in, approves or pays by email."
      >
        <Mailbox
          status={status}
          organisationId={organisationId}
          organisationName={organisationName}
          manages={manages}
          configured={mailConfigured}
          mistyped={Boolean(googleEnv.problem)}
        />
      </SettingsSection>
      <SettingsSection
        title="What goes out by email"
        description={
          <>
            Everything is in CONFPAY first. By email it reaches people who confirmed an address and
            want this kind. Amounts are never in it. Your own choice is under{" "}
            <Link
              href="/app/employer/account"
              className="text-foreground underline underline-offset-4"
            >
              Account
            </Link>
            .
          </>
        }
      >
        <div className="space-y-5">
          {TOPICS.map(({ setting, label, hint }) =>
            manages ? (
              <SettingSwitch
                key={setting}
                label={label}
                hint={hint}
                checked={settings[setting]}
                action={saveMailSetting.bind(null, organisationId, setting)}
              />
            ) : (
              <div key={setting} className="flex justify-between gap-4 text-sm">
                <span>
                  <span className="block font-medium">{label}</span>
                  <span className="block text-muted-foreground">{hint}</span>
                </span>
                <span className="shrink-0 text-muted-foreground">
                  {settings[setting] ? "On" : "Off"}
                </span>
              </div>
            ),
          )}
        </div>
      </SettingsSection>
      <SettingsSection
        title="Rules"
        description="The copilot can draft a message. Only someone allowed here can send it, after reading it."
      >
        <MailRulesForm
          organisationId={organisationId}
          readOnly={!manages}
          rules={{
            senders: settings.email_senders,
            days: String(settings.reminder_days) as "3",
            note: settings.invitation_note ?? "",
          }}
        />
      </SettingsSection>
      {reminders ? (
        <Card className="mt-2">
          <CardHeader
            title="Next paydays"
            hint="Everyone in a pay run is told of its date once, in CONFPAY and by email"
          />
          <ReminderList reminders={reminders} maySend={status.maySend} />
        </Card>
      ) : null}
      {manages ? (
        <Card id="emails" className="mt-6">
          <CardHeader title="Sent emails" hint="Sent means that Google took it. Kept for 90 days" />
          <DeliveryLog deliveries={deliveries.rows} />
          <PageLinks
            {...deliveries}
            size={SIZE}
            label="Pages of emails"
            href={(to) => pageHref(HREF, "emails", to)}
          />
        </Card>
      ) : null}
    </div>
  );
}
