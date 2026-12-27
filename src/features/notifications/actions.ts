"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { type ActionResult, done, failed } from "@/lib/action-result";
import { requireSession } from "@/server/auth/session";
import { requireSupabase } from "@/server/supabase/client";
import { about } from "./about";

const seenSchema = z.array(z.int().positive()).min(1).max(100);

/** Marks these as read. Row level security keeps it to the caller's own. */
export async function markRead(ids: number[]): Promise<ActionResult> {
  await requireSession();
  const parsed = seenSchema.safeParse(ids);
  if (!parsed.success) return failed("There is nothing to mark.");
  const { error } = await (
    await requireSupabase()
  )
    .from("notifications")
    .update({ read_at: new Date().toISOString() })
    .in("id", parsed.data)
    .is("read_at", null);
  if (error) return failed("We could not save this. Try again in a moment.");
  revalidatePath("/app", "layout");
  return done;
}

/** Marks everything as read that the list of one organisation shows, on every page of it. */
export async function markAllRead(organisationId: string): Promise<ActionResult> {
  await requireSession();
  const parsed = z.uuid().safeParse(organisationId);
  if (!parsed.success) return failed("There is nothing to mark.");
  const { error } = await (
    await requireSupabase()
  )
    .from("notifications")
    .update({ read_at: new Date().toISOString() })
    .or(about(parsed.data))
    .is("read_at", null);
  if (error) return failed("We could not save this. Try again in a moment.");
  revalidatePath("/app", "layout");
  return done;
}
