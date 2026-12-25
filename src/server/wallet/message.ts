import { type Address, isAddressEqual } from "viem";
import { createSiweMessage, parseSiweMessage } from "viem/siwe";

/** What a signed message is for. A signature given for one is worthless for another. */
export type MessagePurpose = "sign_in" | "link_wallet" | "treasury";

const STATEMENTS: Record<MessagePurpose, string> = {
  sign_in: "Sign in to CONFPAY. This is free and moves no funds.",
  link_wallet:
    "Add this wallet to my CONFPAY account, so that it can sign me in. This is free and moves no funds.",
  treasury:
    "Register this wallet as the treasury of the organisation named below by its ID. This is free and moves no funds.",
};

export type Challenge = {
  nonce: string;
  purpose: MessagePurpose;
  address: string;
  subjectId: string | null;
  issuedAt: Date;
  expiresAt: Date;
};

type Site = { origin: string; chainId: number };

/** The Sign-In with Ethereum (EIP-4361) message for a challenge. */
export function buildMessage(challenge: Challenge, { origin, chainId }: Site): string {
  return createSiweMessage({
    domain: new URL(origin).host,
    address: challenge.address as Address,
    statement: STATEMENTS[challenge.purpose],
    uri: origin,
    version: "1",
    chainId,
    nonce: challenge.nonce,
    issuedAt: challenge.issuedAt,
    expirationTime: challenge.expiresAt,
    resources: challenge.subjectId ? [`urn:uuid:${challenge.subjectId}`] : undefined,
  });
}

export type MessageProblem =
  "malformed" | "domain" | "uri" | "chain" | "nonce" | "address" | "expired" | "altered";

/**
 * Why a signed message is not the one we asked for, or null. The fields are checked by name so a
 * failure can be explained; the last comparison leaves no room for anything the names miss.
 */
export function messageProblem(
  message: string,
  challenge: Challenge,
  site: Site,
  now = new Date(),
): MessageProblem | null {
  const fields = parseSiweMessage(message);
  if (!fields.address || !fields.expirationTime || !fields.issuedAt) return "malformed";
  if (fields.domain !== new URL(site.origin).host) return "domain";
  if (fields.uri !== site.origin) return "uri";
  if (fields.chainId !== site.chainId) return "chain";
  if (fields.nonce !== challenge.nonce) return "nonce";
  if (!isAddressEqual(fields.address, challenge.address as Address)) return "address";
  if (!(fields.expirationTime > now) || challenge.expiresAt <= now) return "expired";
  return message === buildMessage(challenge, site) ? null : "altered";
}
