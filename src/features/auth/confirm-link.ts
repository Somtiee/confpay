"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { requireSupabase } from "@/server/supabase/client";

const linkSchema = z.object({
  token_hash: z.string().min(1).max(200),
  type: z.enum(["signup", "email", "recovery", "email_change"]),
});

/**
 * Uses a link from one of our emails. It takes a button press rather than a visit, because mail
 * scanners open links and would use them up before the person does.
 */
export async function confirmLink(form: FormData) {
  const parsed = linkSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) redirect("/sign-in?notice=link");

  const supabase = await requireSupabase();
  const { error } = await supabase.auth.verifyOtp(parsed.data);
  if (error) redirect("/sign-in?notice=link");
  redirect(parsed.data.type === "recovery" ? "/reset-password" : "/app");
}
