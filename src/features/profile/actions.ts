"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { WORKSPACE_HOME } from "@/features/access/access";
import { type ActionResult, done, failed } from "@/lib/action-result";
import { requireSession } from "@/server/auth/session";
import { requireSupabase } from "@/server/supabase/client";
import { type PersonInput, personSchema } from "./schema";

const NOT_SAVED = failed("We could not save this. Try again in a moment.");

/** `welcoming` moves on to the next step of the employee onboarding; otherwise it just saves. */
export async function saveProfile(welcoming: boolean, input: PersonInput): Promise<ActionResult> {
  const parsed = personSchema.safeParse(input);
  if (!parsed.success) return failed("Check the highlighted details.");
  const { userId } = await requireSession();
  const { fullName, preferredName, country } = parsed.data;

  const { error } = await (
    await requireSupabase()
  )
    .from("profiles")
    .update({ full_name: fullName, preferred_name: preferredName || null, country })
    .eq("id", userId);
  if (error) {
    console.error("[profile] saving failed", { code: error.code });
    return NOT_SAVED;
  }
  if (welcoming) redirect("/welcome/wallet");
  revalidatePath("/app", "layout");
  return done;
}

/** Ends the employee onboarding. The wallet can wait; the profile cannot. */
export async function completeWelcome(): Promise<ActionResult> {
  const { userId, profile } = await requireSession();
  if (!profile.country) redirect("/welcome");
  const { error } = await (
    await requireSupabase()
  )
    .from("profiles")
    .update({ onboarded_at: new Date().toISOString() })
    .eq("id", userId);
  if (error) return NOT_SAVED;
  redirect(WORKSPACE_HOME.employee);
}
