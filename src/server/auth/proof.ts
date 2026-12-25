import type { JwtPayload } from "@supabase/supabase-js";

const MAX_AGE_SECONDS = 15 * 60;

/**
 * Whether this session began minutes ago with something other than a password: a link sent to the
 * person's inbox, or Google. Setting a password without the old one needs it, so that an unlocked
 * laptop is not enough to take over an account.
 */
export function hasFreshProof(claims: Pick<JwtPayload, "amr">, now = Date.now() / 1000): boolean {
  return (claims.amr ?? []).some(
    (entry) =>
      typeof entry === "object" &&
      entry.method !== "password" &&
      now - entry.timestamp < MAX_AGE_SECONDS,
  );
}
