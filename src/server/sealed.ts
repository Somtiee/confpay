import "server-only";
import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from "node:crypto";
import { serverEnv } from "@/env/server";

/*
 * Encrypts what CONFPAY keeps about pay, and the files people upload, before they leave this server.
 * The database and the file store hold only ciphertext; the key is in the server's environment.
 *
 * This is ordinary encryption (AES-256-GCM), not FHE: this server can read what it seals, which is
 * how it shows it to the people the database allows. Only on-chain amounts are encrypted with Zama.
 */

const IV = 12;
const TAG = 16;
const VERSION = "v1.";

/** Without a key, agreed pay and documents are switched off. Nothing falls back to plain text. */
export const sealingConfigured = Boolean(serverEnv.DATA_ENCRYPTION_KEY);

type Purpose = "pay" | "document" | "copilot" | "mail";

function keyFor(purpose: Purpose): Buffer {
  if (!serverEnv.DATA_ENCRYPTION_KEY) throw new Error("DATA_ENCRYPTION_KEY is not configured");
  return Buffer.from(
    hkdfSync("sha256", serverEnv.DATA_ENCRYPTION_KEY, "confpay", `confpay/${purpose}/v1`, 32),
  );
}

/** `context` says what this belongs to. Sealed data moved to another record does not open there. */
export function sealBytes(purpose: Purpose, context: string, plain: Uint8Array): Buffer {
  const iv = randomBytes(IV);
  const cipher = createCipheriv("aes-256-gcm", keyFor(purpose), iv).setAAD(Buffer.from(context));
  return Buffer.concat([iv, cipher.update(plain), cipher.final(), cipher.getAuthTag()]);
}

export function openBytes(purpose: Purpose, context: string, sealed: Uint8Array): Buffer {
  const data = Buffer.from(sealed);
  if (data.length < IV + TAG) throw new Error("Sealed data is too short");
  const decipher = createDecipheriv("aes-256-gcm", keyFor(purpose), data.subarray(0, IV), {
    authTagLength: TAG,
  })
    .setAAD(Buffer.from(context))
    .setAuthTag(data.subarray(-TAG));
  return Buffer.concat([decipher.update(data.subarray(IV, -TAG)), decipher.final()]);
}

const sealFor = (purpose: Purpose) => (context: string, text: string) =>
  VERSION + sealBytes(purpose, context, Buffer.from(text)).toString("base64url");

const openFor = (purpose: Purpose) => (context: string, sealed: string) => {
  if (!sealed.startsWith(VERSION)) throw new Error("Unknown format of sealed text");
  const data = Buffer.from(sealed.slice(VERSION.length), "base64url");
  return openBytes(purpose, context, data).toString();
};

/** Words and drafts of the copilot, bound to what they belong to. */
export const sealText = sealFor("copilot");
export const openText = openFor("copilot");

/** The keys to a connected mailbox, and links that are on their way to one. */
export const sealMailSecret = sealFor("mail");
export const openMailSecret = openFor("mail");

const payContext = (workerId: string, unit: string) => `${workerId}/${unit}`;

/** Every amount is written with 20 digits, so the length of the result says nothing about it. */
export const sealPay = (workerId: string, unit: string, amount: bigint) =>
  VERSION +
  sealBytes(
    "pay",
    payContext(workerId, unit),
    Buffer.from(String(amount).padStart(20, "0")),
  ).toString("base64url");

export function openPay(workerId: string, unit: string, sealed: string): bigint {
  if (!sealed.startsWith(VERSION)) throw new Error("Unknown format of sealed pay");
  const data = Buffer.from(sealed.slice(VERSION.length), "base64url");
  return BigInt(openBytes("pay", payContext(workerId, unit), data).toString());
}

/** Regular pay, bonus and adjustment, in the token's smallest unit. An adjustment may be negative. */
type SealedParts = { base: bigint; bonus: bigint; adjustment: bigint };
const allocationContext = (workerId: string) => `${workerId}/allocation`;
const fixed = (amount: bigint) =>
  (amount < 0n ? "-" : "+") + String(amount < 0n ? -amount : amount).padStart(20, "0");

/**
 * What someone gets in one pay run. It is bound to the person, not to the run, so that the database
 * can copy it from a plan to the run it prepares without being able to read it.
 */
export const sealAllocation = (workerId: string, { base, bonus, adjustment }: SealedParts) =>
  VERSION +
  sealBytes(
    "pay",
    allocationContext(workerId),
    Buffer.from([base, bonus, adjustment].map(fixed).join("")),
  ).toString("base64url");

export function openAllocation(workerId: string, sealed: string): SealedParts {
  if (!sealed.startsWith(VERSION)) throw new Error("Unknown format of a sealed amount");
  const data = Buffer.from(sealed.slice(VERSION.length), "base64url");
  const parts = openBytes("pay", allocationContext(workerId), data)
    .toString()
    .match(/[+-]\d{20}/g);
  if (parts?.length !== 3) throw new Error("Unknown format of a sealed amount");
  const [base, bonus, adjustment] = parts.map((part) =>
    part.startsWith("-") ? -BigInt(part.slice(1)) : BigInt(part.slice(1)),
  ) as [bigint, bigint, bigint];
  return { base, bonus, adjustment };
}
