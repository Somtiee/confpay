import "server-only";

/*
 * One call of the Gmail API: send a message as the account the token belongs to. The permission we
 * ask for allows nothing else.
 *
 * https://developers.google.com/workspace/gmail/api/reference/rest/v1/users.messages/send
 * https://developers.google.com/workspace/gmail/api/guides/handle-errors
 */
const SEND = "https://gmail.googleapis.com/gmail/v1/users/me/messages/send";

export type Sent =
  | { result: "sent"; id: string }
  /** The token is not good any more. Nothing was sent. */
  | { result: "token" }
  /** This account does not let us send, and will not next time. */
  | { result: "not_allowed"; because: "permission" | "blocked" }
  /** Enough for now, for the whole account. */
  | { result: "pause"; seconds: number; reason: string }
  /** Something at Google went wrong. Nothing was sent, as far as Google says. */
  | { result: "retry"; reason: string }
  /** Google will never accept this message. */
  | { result: "refused"; reason: string }
  /** No answer came. It may have been sent. */
  | { result: "unclear" };

type ErrorBody = {
  error?: {
    message?: string;
    status?: string;
    errors?: { reason?: string }[];
    details?: { reason?: string }[];
  };
};

/** "Retry after 2026-12-27T10:00:00.000Z", in the message, or the usual header. */
function waitFor(response: Response, message: string, fallback: number) {
  const until = /retry after (\S+)/i.exec(message)?.[1];
  const seconds = until
    ? (Date.parse(until) - Date.now()) / 1000
    : Number(response.headers.get("retry-after") ?? NaN);
  return Number.isFinite(seconds) ? Math.min(Math.max(Math.ceil(seconds), 60), 86_400) : fallback;
}

const short = (reason: string) => (/^[\w.-]{1,50}$/.test(reason) ? reason : "other");

/** `message` is a whole email as RFC 2822 has it. */
export async function sendMessage(accessToken: string, message: Buffer): Promise<Sent> {
  let response: Response;
  try {
    response = await fetch(SEND, {
      method: "POST",
      headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json" },
      body: JSON.stringify({ raw: message.toString("base64url") }),
      signal: AbortSignal.timeout(20_000),
      cache: "no-store",
    });
  } catch (error) {
    // Without a connection nothing can have been sent. Without an answer, it can.
    const { code } = ((error as Error).cause ?? {}) as { code?: string };
    return code && /^(ENOTFOUND|EAI_AGAIN|ECONNREFUSED|UND_ERR_CONNECT_TIMEOUT)$/.test(code)
      ? { result: "retry", reason: "unreachable" }
      : { result: "unclear" };
  }

  const body = (await response.json().catch(() => null)) as ({ id?: string } & ErrorBody) | null;
  if (response.ok) return { result: "sent", id: body?.id ?? "" };

  const { message: said = "", status = "", errors = [], details = [] } = body?.error ?? {};
  const reason = short(
    details.find((one) => one.reason)?.reason ?? errors[0]?.reason ?? (status || "other"),
  );
  switch (response.status) {
    case 401:
      return { result: "token" };
    case 403:
      if (/rateLimitExceeded|RATE_LIMIT_EXCEEDED/i.test(reason)) {
        return { result: "pause", seconds: waitFor(response, said, 60), reason };
      }
      if (reason === "dailyLimitExceeded") {
        return { result: "pause", seconds: waitFor(response, said, 3600), reason };
      }
      // The Gmail API is not switched on in this site's Google Cloud project.
      if (/^(accessNotConfigured|SERVICE_DISABLED)$/.test(reason)) {
        return { result: "pause", seconds: 600, reason };
      }
      return {
        result: "not_allowed",
        because: reason === "domainPolicy" ? "blocked" : "permission",
      };
    case 429:
      return { result: "pause", seconds: waitFor(response, said, 3600), reason };
    case 504:
      return { result: "unclear" };
    default:
      return response.status >= 500 ? { result: "retry", reason } : { result: "refused", reason };
  }
}
