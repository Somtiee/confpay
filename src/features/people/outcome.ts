import "server-only";
import { revalidatePath } from "next/cache";
import { type ActionResult, done, failed } from "@/lib/action-result";

export const NOT_ALLOWED = "Your role does not allow this.";

/** The refusals the database functions raise. It has the last word on who may do what. */
const REFUSALS: Record<string, string> = {
  not_allowed: NOT_ALLOWED,
  pay_not_allowed: "Your role cannot see or set this person's pay.",
  already_member: "That wallet already has a role here. Change it in the list instead.",
  last_owner: "An organisation needs an owner. Make someone else an owner first.",
  invitation_used: "That invitation has already been accepted.",
  worker_exists: "Someone with that wallet has just been added. Check the list again.",
  worker_left: "Their access was removed. Invite them again, and they get a new record.",
  payout_changed: "They have just chosen another wallet. Look at it again before you approve.",
  too_many_people: "Add between 1 and 500 people at a time.",
};
/** What a unique index says when two people save at the same moment. */
const TAKEN: Record<string, string> = {
  workers_one_per_staff_number: "Someone here already has that staff number.",
  workers_one_per_wallet: REFUSALS.worker_exists!,
  workers_dates_in_order: "The start date is after the day they left.",
};

/** Turns what the database answered into something to show, and refreshes the pages it changed. */
export function outcome(
  action: string,
  error: { code?: string; message: string } | null,
): ActionResult {
  if (error) {
    const constraint = Object.keys(TAKEN).find((name) => error.message.includes(name));
    const refusal = REFUSALS[error.message] ?? (constraint && TAKEN[constraint]);
    if (!refusal) console.error(`[people] ${action} failed`, { code: error.code });
    return failed(refusal ?? "That did not work. Try again in a moment.");
  }
  revalidatePath("/app/employer", "layout");
  revalidatePath("/onboarding/team");
  return done;
}
