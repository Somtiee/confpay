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

type Purpose = "pay" | "document";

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
