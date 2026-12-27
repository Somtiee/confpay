import "server-only";
import { randomInt } from "node:crypto";
import { getSession } from "@/server/auth/session";
import {
  type ConnectSecrets,
  consentPage,
  GrantError,
  type GrantProblem,
  proveAddress,
} from "@/server/google/oauth";
import type { AddressPlace } from "@/server/google/places";
import { openMailSecret, sealMailSecret } from "@/server/sealed";
import { supabaseAdmin } from "@/server/supabase/admin";
import { hashOf, randomToken, STATE_COOKIE } from "./connection";

/*
 * Two ways to show that an address is yours: a code sent to it, or Google saying so. Either puts it
 * on the profile of whoever is signed in with their wallet. Neither signs anyone in.
 */

/** No letters or digits that look alike. */
const ALPHABET = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";
/** 31^8 is 850 billion, so guessing for the hour that a code works leads nowhere. */
const LENGTH = 8;

/** A code to type, such as K7MP-4Q2X. */
export function newCode() {
  const code = Array.from({ length: LENGTH }, () => ALPHABET[randomInt(ALPHABET.length)]).join("");
  return `${code.slice(0, 4)}-${code.slice(4)}`;
}

/** What the database keeps of a code. It is tied to the account: elsewhere the code is no use. */
export const codeHash = (userId: string, code: string) =>
  hashOf(`${userId}/${code.toUpperCase().replace(/[^A-Z0-9]/g, "")}`);

export type AddressOutcome = "confirmed" | "taken" | "unsaved" | "declined" | GrantProblem;

/** Puts an address on a profile. Only for one that was just shown to be theirs. */
export async function setAddress(
  userId: string,
  address: string,
): Promise<"confirmed" | "taken" | "unsaved"> {
  const { error } = await supabaseAdmin().auth.admin.updateUserById(userId, {
    email: address,
    email_confirm: true,
  });
  if (!error) return "confirmed";
  if (error.code === "email_exists") return "taken";
  console.error("[email] confirming failed", { code: error.code });
  return "unsaved";
}

/** What was asked of Google, kept encrypted in the browser that asked. */
export const PROOF_COOKIE = { name: "confpay-address", options: STATE_COOKIE.options } as const;
const CONTEXT = "own-address";
type Asked = ConnectSecrets & {
  state: string;
  userId: string;
  place: AddressPlace;
  until: number;
};

/** Google's page, which only asks who someone is, and what the browser has to remember. */
export async function startProving(userId: string, place: AddressPlace) {
  const state = randomToken();
  const { url, secrets } = await consentPage(state, randomToken(), "address");
  const until = Date.now() + PROOF_COOKIE.options.maxAge * 1000;
  const asked: Asked = { ...secrets, state, userId, place, until };
  return { url, cookie: sealMailSecret(CONTEXT, JSON.stringify(asked)) };
}

/** Google's answer, or null if it is not one to a question about an address. */
export async function finishProving({
  state,
  remembered,
  code,
  refused,
}: {
  state: string | null;
  remembered: string | undefined;
  code: string | null;
  refused: string | null;
}): Promise<{ place: AddressPlace; outcome: AddressOutcome } | null> {
  if (!state || !remembered) return null;
  let asked: Asked;
  try {
    asked = JSON.parse(openMailSecret(CONTEXT, remembered)) as Asked;
  } catch {
    return null;
  }
  if (hashOf(asked.state) !== hashOf(state)) return null;

  const outcome = async (): Promise<AddressOutcome> => {
    const session = await getSession();
    if (session?.userId !== asked.userId || asked.until < Date.now()) return "invalid";
    if (refused) return refused === "access_denied" ? "declined" : "unavailable";
    if (!code) return "invalid";
    try {
      return await setAddress(asked.userId, await proveAddress(code, asked));
    } catch (error) {
      if (error instanceof GrantError) return error.problem;
      throw error;
    }
  };
  return {
    place: asked.place,
    outcome: await outcome().catch((error: unknown) => {
      console.error("[google] confirming failed", {
        name: error instanceof Error ? error.name : "unknown",
      });
      return "unavailable" as const;
    }),
  };
}
