"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { preparesPayroll, runsWorkforce } from "@/features/access/roles";
import { getOrganisationSettings } from "@/features/workforce/queries";
import { type ActionResult, done, failed } from "@/lib/action-result";
import { authoriseEmployer } from "@/server/auth/session";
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
  if (await settleDraft(proposalId, "confirmed", saved.data)) {
    console.error("[copilot] a saved draft was not written down");
  }
  refresh();
  return { ok: true, data: { runId: saved.data } };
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
