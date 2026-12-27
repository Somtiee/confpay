"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { runsWorkforce } from "@/features/access/roles";
import { type ActionResult, done, failed } from "@/lib/action-result";
import { authoriseEmployer, requireSession } from "@/server/auth/session";
import { requireSupabase } from "@/server/supabase/client";
import { type AnnouncementInput, announcementSchema } from "./schema";

const REFUSALS: Record<string, string> = {
  not_allowed: "Your role does not allow this.",
  too_many_announcements: "That is ten in a day already. Post the next one tomorrow.",
};

function outcome(error: { code?: string; message: string } | null): ActionResult {
  if (error) {
    const refusal = REFUSALS[error.message];
    if (!refusal) console.error("[announcements] change failed", { code: error.code });
    return failed(refusal ?? "That did not work. Try again in a moment.");
  }
  revalidatePath("/app", "layout");
  return done;
}

/** Tells every employee and contractor. The database checks the role again. */
export async function postAnnouncement(
  organisationId: string,
  input: AnnouncementInput,
): Promise<ActionResult> {
  const parsed = announcementSchema.safeParse(input);
  if (!parsed.success) return failed("Give it a title and a message.");
  if (!(await authoriseEmployer(organisationId, runsWorkforce))) {
    return failed(REFUSALS.not_allowed!);
  }
  const { error } = await (
    await requireSupabase()
  ).rpc("post_announcement", {
    target_organisation: organisationId,
    heading: parsed.data.title,
    message: parsed.data.body,
  });
  return outcome(error);
}

export async function removeAnnouncement(id: string): Promise<ActionResult> {
  await requireSession();
  if (!z.uuid().safeParse(id).success) return failed(REFUSALS.not_allowed!);
  const { error } = await (
    await requireSupabase()
  ).rpc("remove_announcement", { target_announcement: id });
  return outcome(error);
}
