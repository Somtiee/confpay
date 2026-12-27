import "server-only";
import { timingSafeEqual } from "node:crypto";
import { CodeChallengeMethod, OAuth2Client } from "google-auth-library";
import { clientEnv } from "@/env/client";
import { googleEnv } from "@/env/server";

/*
 * Permission to send email from someone's Gmail account, with Google's own library. It is not a way
 * to sign in: CONFPAY's accounts know nothing of Google, and this module knows nothing of them.
 *
 * https://developers.google.com/identity/protocols/oauth2/web-server
 */

export const SEND_SCOPE = "https://www.googleapis.com/auth/gmail.send";
/** Sending, and which account it is, to show that. Nothing here can read a mailbox. */
export const SCOPES = [SEND_SCOPE, "openid", "email"];
/** Who someone is, to confirm their own address. Google shows no warning for this to anyone. */
const ADDRESS_SCOPES = ["openid", "email"];

/** Without both values, nobody can connect a mailbox, and the pages say so. */
export const googleConfigured = googleEnv.client !== null;

/** Has to be entered in the Google Cloud console exactly like this. */
export const redirectUri = new URL(
  "/api/google/callback",
  clientEnv.NEXT_PUBLIC_SITE_URL,
).toString();

/** A new one each time: the library keeps the keys it is given in the object. */
function client() {
  if (!googleEnv.client) throw new Error("GOOGLE_CLIENT_ID is not configured");
  return new OAuth2Client({
    clientId: googleEnv.client.id,
    clientSecret: googleEnv.client.secret,
    redirectUri,
    transporterOptions: { timeout: 10_000 },
  });
}

export type ConnectSecrets = { verifier: string; nonce: string };

/** Google's page, and what to remember to check its answer. */
export async function consentPage(
  state: string,
  nonce: string,
  purpose: "send" | "address" = "send",
) {
  const google = client();
  const { codeVerifier, codeChallenge } = await google.generateCodeVerifierAsync();
  const url = google.generateAuthUrl({
    state,
    nonce,
    ...(purpose === "send"
      ? {
          scope: SCOPES,
          // For sending while nobody is around. Google gives the key for that only when it asks again.
          access_type: "offline",
          prompt: "consent select_account",
        }
      : { scope: ADDRESS_SCOPES, access_type: "online", prompt: "select_account" }),
    // Never picks up something this account once allowed CONFPAY to do.
    include_granted_scopes: false,
    code_challenge_method: CodeChallengeMethod.S256,
    code_challenge: codeChallenge!,
  });
  return { url, secrets: { verifier: codeVerifier, nonce } satisfies ConnectSecrets };
}

export type Grant = {
  address: string;
  subject: string;
  refreshToken: string;
  accessToken: string;
  expiresAt: Date;
};
export type GrantProblem =
  /** The box that allows sending was left empty on Google's page. */
  | "not_allowed"
  /** The answer is not one to our question, or it came too late. */
  | "invalid"
  /** Google could not be reached, or does not know this site. */
  | "unavailable";
export class GrantError extends Error {
  constructor(readonly problem: GrantProblem) {
    super(problem);
  }
}

/** Google's name for what went wrong. The error itself holds keys, so it is never logged or shown. */
export function googleError(error: unknown): { code: string; status: number | null } {
  const { response } = (error ?? {}) as {
    response?: { status?: unknown; data?: { error?: unknown } };
  };
  const code = response?.data?.error;
  return {
    code: typeof code === "string" && /^[a-z_]{1,50}$/.test(code) ? code : "unreachable",
    status: typeof response?.status === "number" ? response.status : null,
  };
}

const sameText = (a: string, b: string) => {
  const [left, right] = [Buffer.from(a), Buffer.from(b)];
  return left.length === right.length && timingSafeEqual(left, right);
};

/** Trades the code from Google's page for the keys, and checks whose they are. */
async function identify(code: string, { verifier, nonce }: ConnectSecrets) {
  const google = client();
  const { tokens } = await google.getToken({ code, codeVerifier: verifier }).catch((error) => {
    const { code: reason } = googleError(error);
    if (reason === "invalid_grant") throw new GrantError("invalid");
    console.error("[google] a code was not redeemed", { reason });
    throw new GrantError("unavailable");
  });
  // Keys that turn out to be no use are dropped, not revoked: that would end what the same account
  // allowed for another organisation too.
  if (!tokens.id_token) throw new GrantError("invalid");
  const identity = await google
    .verifyIdToken({ idToken: tokens.id_token, audience: googleEnv.client!.id })
    .then((ticket) => ticket.getPayload())
    .catch(() => undefined);
  if (
    !identity?.email ||
    !identity.email_verified ||
    !identity.nonce ||
    !sameText(identity.nonce, nonce)
  ) {
    throw new GrantError("invalid");
  }
  return { tokens, address: identity.email.toLowerCase(), subject: identity.sub };
}

/** The address of whoever answered on Google's page. The keys are dropped: there is no use for them. */
export const proveAddress = async (code: string, secrets: ConnectSecrets): Promise<string> =>
  (await identify(code, secrets)).address;

/** The keys to send from someone's account. */
export async function redeemCode(code: string, secrets: ConnectSecrets): Promise<Grant> {
  const { tokens, address, subject } = await identify(code, secrets);
  // Google shows this as a box, empty at first, and people can go on without ticking it.
  if (!tokens.scope?.split(" ").includes(SEND_SCOPE)) throw new GrantError("not_allowed");
  if (!tokens.refresh_token || !tokens.access_token || !tokens.expiry_date) {
    throw new GrantError("invalid");
  }
  return {
    address,
    subject,
    refreshToken: tokens.refresh_token,
    accessToken: tokens.access_token,
    expiresAt: new Date(tokens.expiry_date),
  };
}

export type Renewed =
  | { state: "renewed"; accessToken: string; expiresAt: Date }
  /** Google will not renew it again, whatever we do. Someone has to connect once more. */
  | { state: "over"; because: "revoked" | "blocked" }
  /** Nothing is known. Try again later. */
  | { state: "unknown"; reason: string };

/** Access lasts an hour. This gets the next, and is how we learn that someone took it away. */
export async function renewAccess(refreshToken: string): Promise<Renewed> {
  const google = client();
  google.setCredentials({ refresh_token: refreshToken });
  try {
    const { credentials } = await google.refreshAccessToken();
    if (!credentials.access_token || !credentials.expiry_date) {
      return { state: "unknown", reason: "no_token" };
    }
    return {
      state: "renewed",
      accessToken: credentials.access_token,
      expiresAt: new Date(credentials.expiry_date),
    };
  } catch (error) {
    const { code } = googleError(error);
    if (code === "invalid_grant") return { state: "over", because: "revoked" };
    if (code === "admin_policy_enforced") return { state: "over", because: "blocked" };
    // Anything else, a wrong client secret included, says nothing about the connection.
    console.error("[google] access was not renewed", { reason: code });
    return { state: "unknown", reason: code };
  }
}

/** Ends the access at Google. False if Google did not confirm that. */
export async function revokeAccess(token: string): Promise<boolean> {
  try {
    await client().revokeToken(token);
    return true;
  } catch (error) {
    const { code } = googleError(error);
    // It was over already.
    if (code === "invalid_token") return true;
    console.error("[google] access was not revoked", { reason: code });
    return false;
  }
}
