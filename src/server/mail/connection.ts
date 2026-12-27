import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { clientEnv } from "@/env/client";
import {
  type ConnectSecrets,
  consentPage,
  GrantError,
  type GrantProblem,
  googleConfigured,
  redeemCode,
  renewAccess,
  revokeAccess,
} from "@/server/google/oauth";
import { openMailSecret, sealingConfigured, sealMailSecret } from "@/server/sealed";
import { supabaseAdmin } from "@/server/supabase/admin";
import { requireSupabase } from "@/server/supabase/client";
import type { MailBreak } from "@/server/supabase/database.types";

/*
 * The mailbox of an organisation. Its keys are encrypted here, bound to the organisation, and only
 * ever opened here. The database keeps them where no signed-in person can read them.
 */

/** Whether this site can connect mailboxes at all: it needs a Google client and a key to encrypt. */
export const mailConfigured = googleConfigured && sealingConfigured;

/** Remembers, in this browser alone, what was started. Google's answer has to match it. */
export const STATE_COOKIE = {
  name: "confpay-google",
  options: {
    httpOnly: true,
    // Google sends people back here from its own site, which "strict" would not count.
    sameSite: "lax",
    secure: clientEnv.NEXT_PUBLIC_SITE_URL.startsWith("https://"),
    path: "/api/google",
    maxAge: 10 * 60,
  },
} as const;

const refreshContext = (organisationId: string) => `${organisationId}/refresh`;
const accessContext = (organisationId: string) => `${organisationId}/access`;
export const hashOf = (value: string) => createHash("sha256").update(value).digest("hex");
export const randomToken = () => randomBytes(32).toString("base64url");

/** Google's page for the caller to visit, or null if the database says they may not. */
export async function startConnecting(organisationId: string) {
  const state = randomToken();
  const { url, secrets } = await consentPage(state, randomToken());
  const { error } = await (
    await requireSupabase()
  ).rpc("begin_mail_connection", {
    target_organisation: organisationId,
    given_state_hash: hashOf(state),
    sealed_secrets: sealMailSecret(`attempt/${hashOf(state)}`, JSON.stringify(secrets)),
  });
  if (error) return { ok: false as const, reason: error.message };
  return { ok: true as const, url, state };
}

export type ConnectOutcome = "connected" | "declined" | "unsaved" | GrantProblem;

/**
 * Google's answer. It counts only in the browser, the sign-in and for the organisation it was asked
 * for, once, within ten minutes, and if the person may still do this.
 */
export async function finishConnecting({
  state,
  remembered,
  code,
  refused,
}: {
  state: string | null;
  remembered: string | undefined;
  code: string | null;
  refused: string | null;
}): Promise<ConnectOutcome> {
  if (!state || !remembered || hashOf(state) !== hashOf(remembered)) return "invalid";
  const supabase = await requireSupabase();
  const [attempt, { data: signedIn }] = await Promise.all([
    supabase.rpc("take_mail_attempt", { given_state_hash: hashOf(state) }),
    supabase.auth.getClaims(),
  ]);
  const started = attempt.data?.[0];
  if (!started || !signedIn) return "invalid";
  if (refused) return refused === "access_denied" ? "declined" : "unavailable";
  if (!code) return "invalid";

  try {
    const secrets = JSON.parse(
      openMailSecret(`attempt/${hashOf(state)}`, started.sealed),
    ) as ConnectSecrets;
    const grant = await redeemCode(code, secrets);
    const { data: earlier, error } = await supabaseAdmin().rpc("save_mail_connection", {
      target_user: signedIn.claims.sub,
      target_organisation: started.organisation_id,
      account_address: grant.address,
      account_subject: grant.subject,
      refresh_token: sealMailSecret(refreshContext(started.organisation_id), grant.refreshToken),
      access_token: sealMailSecret(accessContext(started.organisation_id), grant.accessToken),
      access_expires: grant.expiresAt.toISOString(),
      site: clientEnv.NEXT_PUBLIC_SITE_URL,
    });
    if (error) {
      console.error("[mail] a connection was not saved", { code: error.code });
      return "unsaved";
    }
    // Another account was connected before, and nothing uses it now.
    if (earlier) {
      await revokeAccess(openMailSecret(refreshContext(started.organisation_id), earlier));
    }
    return "connected";
  } catch (error) {
    if (error instanceof GrantError) return error.problem;
    throw error;
  }
}

/** Forgets the mailbox, and tells Google that we are done. False if Google did not confirm. */
export async function disconnect(userId: string, organisationId: string) {
  const { data, error } = await supabaseAdmin().rpc("end_mail_connection", {
    target_user: userId,
    target_organisation: organisationId,
  });
  if (error) return { ok: false as const, reason: error.message };
  if (!data || !googleConfigured) return { ok: true as const, endedAtGoogle: !data };
  return {
    ok: true as const,
    endedAtGoogle: await revokeAccess(openMailSecret(refreshContext(organisationId), data)),
  };
}

export type Access =
  | { state: "ready"; accessToken: string; address: string; sealedRefresh: string }
  /** There is no working mailbox. */
  | { state: "none" }
  /** Google could not be asked just now. */
  | { state: "later" };

/** What it takes to send as an organisation, renewed if it has run out. */
export async function accessTo(organisationId: string, { fresh = false } = {}): Promise<Access> {
  const database = supabaseAdmin();
  const { data, error } = await database.rpc("open_mail_connection", {
    target_organisation: organisationId,
  });
  if (error) throw new Error("Could not open a mailbox", { cause: error });
  const connection = data[0];
  if (!connection) return { state: "none" };
  const { address, sealed_refresh: sealedRefresh, sealed_access, access_until } = connection;

  if (!fresh && sealed_access && access_until && Date.parse(access_until) > Date.now() + 90_000) {
    const accessToken = openMailSecret(accessContext(organisationId), sealed_access);
    return { state: "ready", accessToken, address, sealedRefresh };
  }
  const renewed = await renewAccess(openMailSecret(refreshContext(organisationId), sealedRefresh));
  if (renewed.state === "over") {
    await reportBroken(organisationId, sealedRefresh, renewed.because);
    return { state: "none" };
  }
  if (renewed.state === "unknown") return { state: "later" };
  await database.rpc("keep_mail_access", {
    target_organisation: organisationId,
    given_refresh: sealedRefresh,
    access_token: sealMailSecret(accessContext(organisationId), renewed.accessToken),
    access_expires: renewed.expiresAt.toISOString(),
  });
  return { state: "ready", accessToken: renewed.accessToken, address, sealedRefresh };
}

/** Google does not let us send any more. From here on nothing is tried until someone reconnects. */
export async function reportBroken(
  organisationId: string,
  sealedRefresh: string,
  reason: MailBreak,
) {
  const { error } = await supabaseAdmin().rpc("break_mail_connection", {
    target_organisation: organisationId,
    given_refresh: sealedRefresh,
    reason,
  });
  if (error) throw new Error("Could not note that a mailbox is lost", { cause: error });
}
