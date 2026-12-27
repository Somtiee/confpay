"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { z } from "zod";
import { runsWorkforce } from "@/features/access/roles";
import { REFUSALS as MAIL } from "@/features/mail/words";
import { type ActionResult, done, failed } from "@/lib/action-result";
import { authoriseEmployer, requireSession } from "@/server/auth/session";
import { deliverSoon } from "@/server/mail/deliver";
import { requireSupabase } from "@/server/supabase/client";
import { type AnnouncementInput, announcementSchema } from "./schema";

const REFUSALS: Record<string, string> = {
  not_allowed: "Your role does not allow this.",
  mail_not_allowed: MAIL.mail_not_allowed!,
  no_mailbox: `${MAIL.no_mailbox} You can still post it in CONFPAY.`,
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

/**
 * Tells the people an organisation pays, or one group of them. Each gets a notice and, if asked for,
 * an email of their own. The database checks the role again, and who may send email.
 */
export async function postAnnouncement(
  organisationId: string,
  input: AnnouncementInput,
): Promise<ActionResult<string>> {
  const parsed = announcementSchema.safeParse(input);
  if (!parsed.success) return failed("Give it a title and a message.");
  if (!(await authoriseEmployer(organisationId, runsWorkforce))) {
    return failed(REFUSALS.not_allowed!);
  }
  const { title, body, audience, byEmail } = parsed.data;
  const { data, error } = await (
    await requireSupabase()
  ).rpc("post_announcement", {
    target_organisation: organisationId,
    heading: title,
    message: body,
    // A database that is one update behind knows neither.
    ...(audience === "everyone" ? {} : { meant_for: audience }),
    ...(byEmail ? { also_by_email: true } : {}),
  });
  const result = outcome(error);
  if (!result.ok) return result;
  if (byEmail) after(deliverSoon);
  return { ok: true, data: data! };
}

export async function removeAnnouncement(id: string): Promise<ActionResult> {
  await requireSession();
  if (!z.uuid().safeParse(id).success) return failed(REFUSALS.not_allowed!);
  const { error } = await (
    await requireSupabase()
  ).rpc("remove_announcement", { target_announcement: id });
  return outcome(error);
}
