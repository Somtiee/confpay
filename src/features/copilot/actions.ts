"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { preparesPayroll, runsWorkforce } from "@/features/access/roles";
import { postAnnouncement } from "@/features/announcements/actions";
import { saveMailRules } from "@/features/mail/actions";
import { getMailSettings } from "@/features/mail/queries";
import type { MailRules } from "@/features/mail/schema";
import { getOrganisationSettings } from "@/features/workforce/queries";
import { type ActionResult, done, failed } from "@/lib/action-result";
import { authoriseEmployer } from "@/server/auth/session";
import { type Draft, isMessage } from "@/server/copilot/draft";
import { recordsFor } from "@/server/copilot/records";
import { CHANGED, saveDraft } from "@/server/copilot/save-draft";
import { claimDraft, settleDraft } from "@/server/copilot/store";
import { requireSupabase } from "@/server/supabase/client";

/*
 * What a person does with the copilot. No tool of the copilot reaches these: a draft is saved
 * because somebody pressed the button, with their own session and their own permissions.
 */

const NOT_ALLOWED = "Your role does not allow this.";
const REFUSALS: Record<string, string> = {
  not_allowed: NOT_ALLOWED,
  proposal_busy: "This draft is being saved already. Wait a moment.",
  proposal_decided: "This draft was already decided on.",
  proposal_expired: "This preview is older than a day. Ask for a new one.",
};
const isId = (value: unknown): value is string => z.uuid().safeParse(value).success;
const refresh = () => revalidatePath("/app/employer", "layout");

/** Saves a proposal the person has looked at, as a draft to review. It pays and approves nothing. */
export async function confirmProposal(
  organisationId: string,
  proposalId: string,
): Promise<ActionResult<{ runId: string }>> {
  if (!isId(organisationId) || !isId(proposalId)) return failed(NOT_ALLOWED);
  const access = await authoriseEmployer(organisationId, runsWorkforce);
  if (!access) return failed(NOT_ALLOWED);
  const settings = await getOrganisationSettings(organisationId);
  if (!preparesPayroll(access.membership.role, settings)) return failed(NOT_ALLOWED);

  const draft = await claimDraft(proposalId);
  if ("refused" in draft) {
    return failed(REFUSALS[draft.refused] ?? "This draft could not be opened. Ask for a new one.");
  }
  if (isMessage(draft)) {
    await settleDraft(proposalId, "proposed");
    return failed("This is a message, not a pay run.");
  }
  let saved: ActionResult<string>;
  try {
    saved = await saveDraft(
      { organisationId, proposalId, draft },
      recordsFor(organisationId, true),
    );
  } catch {
    console.error("[copilot] a draft was not saved");
    saved = failed("The draft could not be saved just now. Try again in a moment.");
  }
  if (!saved.ok) {
    await settleDraft(proposalId, "proposed");
    if (saved.message === CHANGED) await settleDraft(proposalId, "discarded");
    return saved;
  }
  if (await settleDraft(proposalId, "confirmed", { runId: saved.data })) {
    console.error("[copilot] a saved draft was not written down");
  }
  refresh();
  return { ok: true, data: { runId: saved.data } };
}

/**
 * Posts a message the person has read, or puts it in the invitations, through the same actions as
 * the pages and with their own permissions. Whether it is emailed too is decided here and now, by
 * them. What the model wished for only set the switch they saw.
 */
export async function confirmMessage(
  organisationId: string,
  proposalId: string,
  byEmail: boolean,
): Promise<ActionResult> {
  if (!isId(organisationId) || !isId(proposalId) || typeof byEmail !== "boolean") {
    return failed(NOT_ALLOWED);
  }
  if (!(await authoriseEmployer(organisationId, runsWorkforce))) return failed(NOT_ALLOWED);
  const draft = await claimDraft(proposalId);
  if ("refused" in draft) {
    return failed(REFUSALS[draft.refused] ?? "This draft could not be opened. Ask for a new one.");
  }
  let result: ActionResult<{ announcementId?: string; note?: boolean }>;
  try {
    result = await sendMessage(organisationId, draft, byEmail);
  } catch {
    console.error("[copilot] a message was not used");
    result = failed("That did not work just now. Try again in a moment.");
  }
  if (!result.ok) {
    await settleDraft(proposalId, "proposed");
    return result;
  }
  if (await settleDraft(proposalId, "confirmed", result.data)) {
    console.error("[copilot] a used message was not written down");
  }
  refresh();
  return done;
}

async function sendMessage(
  organisationId: string,
  draft: Draft,
  byEmail: boolean,
): Promise<ActionResult<{ announcementId?: string; note?: boolean }>> {
  if (!isMessage(draft)) return failed("This is a pay run, not a message.");
  if (draft.type === "announcement") {
    const { title, body, audience } = draft;
    const posted = await postAnnouncement(organisationId, { title, body, audience, byEmail });
    return posted.ok ? { ok: true, data: { announcementId: posted.data } } : posted;
  }
  const settings = await getMailSettings(organisationId);
  const saved = await saveMailRules(organisationId, {
    senders: settings.email_senders,
    days: String(settings.reminder_days) as MailRules["days"],
    note: draft.body,
  });
  return saved.ok ? { ok: true, data: { note: true } } : saved;
}

export async function discardProposal(
  organisationId: string,
  proposalId: string,
): Promise<ActionResult> {
  if (!isId(proposalId) || !(await authoriseEmployer(organisationId, () => true))) {
    return failed(NOT_ALLOWED);
  }
  const refused = await settleDraft(proposalId, "discarded");
  if (refused) return failed(REFUSALS[refused] ?? "That did not work. Try again in a moment.");
  refresh();
  return done;
}

/** Whether questions may go to the AI provider. The database takes this only from an owner. */
export async function setCopilotAi(
  organisationId: string,
  enabled: boolean,
): Promise<ActionResult> {
  if (
    typeof enabled !== "boolean" ||
    !(await authoriseEmployer(organisationId, (role) => role === "owner"))
  ) {
    return failed(NOT_ALLOWED);
  }
  const { error } = await (
    await requireSupabase()
  ).rpc("set_copilot_ai", { target_organisation: organisationId, enabled });
  if (error) return failed(REFUSALS[error.message] ?? "That did not work. Try again in a moment.");
  refresh();
  return done;
}

/** Forgets what this person said to it, and what it answered. The record of actions stays. */
export async function clearConversations(organisationId: string): Promise<ActionResult> {
  if (!(await authoriseEmployer(organisationId, () => true))) return failed(NOT_ALLOWED);
  const { error } = await (
    await requireSupabase()
  ).rpc("clear_copilot_messages", { target_organisation: organisationId });
  if (error) return failed("That did not work. Try again in a moment.");
  refresh();
  return done;
}
