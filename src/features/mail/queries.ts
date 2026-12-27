import "server-only";
import { cache } from "react";
import { readPage } from "@/lib/pages";
import { accessTo, mailConfigured } from "@/server/mail/connection";
import { requireSupabase } from "@/server/supabase/client";
import type { MailBreak } from "@/server/supabase/database.types";
import { databaseHas } from "@/server/supabase/upgrade";

export type MailStatus = {
  state: "none" | "connected" | "broken";
  address: string | null;
  because: MailBreak | null;
  connectedBy: string | null;
  connectedAt: string | null;
  checkedAt: string | null;
  pausedUntil: string | null;
  /** Whether the reader may have the organisation send something. */
  maySend: boolean;
  waiting: number;
  sentToday: number;
};

/** Null while the database lacks what email needs. Everything else works without it. */
export async function readMailStatus(organisationId: string): Promise<MailStatus | null> {
  if (!(await databaseHas("mail_messages"))) return null;
  const { data, error } = await (
    await requireSupabase()
  ).rpc("mail_status", { target_organisation: organisationId });
  if (error) throw new Error("Could not load the mailbox", { cause: error });
  const row = data[0]!;
  return {
    state: row.state,
    address: row.address,
    because: row.because,
    connectedBy: row.connected_by,
    connectedAt: row.connected_at,
    checkedAt: row.checked_at,
    pausedUntil: row.paused_until,
    maySend: row.may_send,
    waiting: row.waiting,
    sentToday: row.sent_today,
  };
}
export const getMailStatus = cache(readMailStatus);

/** The same, after asking Google if that was a while ago, so that a lost mailbox shows at once. */
export async function readCheckedMailStatus(organisationId: string): Promise<MailStatus | null> {
  const status = await readMailStatus(organisationId);
  const old = !status?.checkedAt || Date.now() - Date.parse(status.checkedAt) > 5 * 60_000;
  if (!mailConfigured || status?.state !== "connected" || !old) return status;
  try {
    await accessTo(organisationId, { fresh: true });
  } catch {
    console.error("[mail] a mailbox could not be checked");
    return status;
  }
  return readMailStatus(organisationId);
}

/** Whether the reader can have something emailed right now. Never fails a page: email is an extra. */
export const canEmail = cache(async (organisationId: string): Promise<boolean> => {
  try {
    const status = await getMailStatus(organisationId);
    return status?.state === "connected" && status.maySend;
  } catch {
    return false;
  }
});
/** The same for invitations, which have a switch of their own. */
export const canEmailInvitations = cache(async (organisationId: string): Promise<boolean> => {
  if (!(await canEmail(organisationId))) return false;
  return (await getMailSettings(organisationId)).email_invitations;
});

export const getMailSettings = cache(async (organisationId: string) => {
  const { data, error } = await (
    await requireSupabase()
  )
    .from("organisation_settings")
    .select(
      "email_invitations, email_reminders, email_approvals, email_payments, email_payslips, email_documents, email_people, email_announcements, email_senders, reminder_days, invitation_note",
    )
    .eq("organisation_id", organisationId)
    .single();
  if (error) throw new Error("Could not load the email settings", { cause: error });
  return data;
});

/** Row level security gives this to owners and administrators only. */
export async function getDeliveries(organisationId: string, page: number, size: number) {
  const supabase = await requireSupabase();
  return readPage(
    page,
    size,
    (from, to) =>
      supabase
        .from("mail_messages")
        .select("id, recipient, kind, status, attempts, error_code, next_try_at, created_at", {
          count: "exact",
        })
        .eq("organisation_id", organisationId)
        .order("created_at", { ascending: false })
        .order("id")
        .range(from, to),
    "Could not load the emails",
  );
}
export type Delivery = Awaited<ReturnType<typeof getDeliveries>>["rows"][number];

export async function getUpcomingReminders(organisationId: string) {
  const { data, error } = await (
    await requireSupabase()
  ).rpc("upcoming_reminders", { target_organisation: organisationId });
  if (error) throw new Error("Could not load the next paydays", { cause: error });
  return data.map((row) => ({
    id: row.run_id,
    name: row.run_name,
    payDate: row.pay_date,
    remindedAt: row.reminded_at,
    goesOut: row.goes_out,
    people: row.people,
    byEmail: row.by_email,
  }));
}
export type Reminder = Awaited<ReturnType<typeof getUpcomingReminders>>[number];

export type Progress = { sent: number; waiting: number; failed: number; lastAt: string };

/** How the emails about each invitation or announcement went. Empty when nothing can be said. */
export async function getMailProgress(
  organisationId: string,
  event: "invitation" | "announcement.posted",
): Promise<Record<string, Progress>> {
  try {
    if (!(await databaseHas("mail_messages"))) return {};
    const { data, error } = await (
      await requireSupabase()
    ).rpc("mail_progress", { target_organisation: organisationId, event });
    if (error) return {};
    return Object.fromEntries(
      data.map(({ subject_id, sent, waiting, failed, last_at }) => [
        subject_id,
        { sent, waiting, failed, lastAt: last_at },
      ]),
    );
  } catch {
    return {};
  }
}

/** How many people an announcement would reach, and how many of them by email. */
export async function getAnnouncementReach(organisationId: string) {
  if (!(await databaseHas("mail_messages"))) return null;
  const { data, error } = await (
    await requireSupabase()
  ).rpc("announcement_reach", { target_organisation: organisationId });
  if (error) throw new Error("Could not count who would read it", { cause: error });
  const of = (audience: string) => {
    const row = data.find((one) => one.audience === audience);
    return { people: row?.people ?? 0, byEmail: row?.by_email ?? 0 };
  };
  return { everyone: of("everyone"), employee: of("employee"), contractor: of("contractor") };
}
export type Reach = NonNullable<Awaited<ReturnType<typeof getAnnouncementReach>>>;
