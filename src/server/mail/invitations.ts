import "server-only";
import { after } from "next/server";
import { REFUSALS } from "@/features/mail/words";
import { requireSupabase } from "@/server/supabase/client";
import { deliverSoon } from "./deliver";

/** Null means that it is on its way. Otherwise why it is not. The invitation itself stands anyway. */
export type EmailProblem = string | null;

/**
 * Puts the emails for some invitations in the queue. The database decides whether the caller may,
 * and never sends one twice. Without an address of its own, one goes to the contact address on
 * record.
 */
export async function queueInvitations(
  invitations: readonly { id: string; address?: string | undefined }[],
): Promise<EmailProblem[]> {
  const supabase = await requireSupabase();
  const problems: EmailProblem[] = [];
  const SIDE_BY_SIDE = 10;
  for (let start = 0; start < invitations.length; start += SIDE_BY_SIDE) {
    const answers = await Promise.all(
      invitations.slice(start, start + SIDE_BY_SIDE).map(({ id, address }) =>
        supabase.rpc("email_invitation", {
          target_invitation: id,
          ...(address ? { to_address: address } : {}),
        }),
      ),
    );
    for (const { error } of answers) {
      if (error && !REFUSALS[error.message]) {
        console.error("[mail] an invitation was not queued", { code: error.code });
      }
      problems.push(
        error ? (REFUSALS[error.message] ?? "That did not work. Try again in a moment.") : null,
      );
    }
  }
  if (problems.includes(null)) after(deliverSoon);
  return problems;
}
