import type { Reach } from "@/features/mail/queries";
import type { Audience } from "@/server/supabase/database.types";

const people = (count: number) => `${count} ${count === 1 ? "person" : "people"}`;

/** Who an announcement would go to, before it does. */
export function reachText(reach: Reach, audience: Audience, byEmail: boolean) {
  const { people: all, byEmail: some } = reach[audience];
  return byEmail
    ? `${people(all)} will see it in CONFPAY, ${some} of them also by email. Each gets an email of their own.`
    : `${people(all)} will see it in CONFPAY.`;
}
