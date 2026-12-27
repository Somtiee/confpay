import { randomBytes } from "node:crypto";

/*
 * Turns words into an email as RFC 2822 has it: one sender, one recipient, plain text and HTML.
 * There is no way to add a second recipient, a CC or a BCC here.
 */

export type Content = { subject: string; html: string; text: string };

/** Line breaks would start another header, and other control characters have no place in one. */
export const oneLine = (value: string) =>
  value
    .replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();

/** Marks that reorder or hide text can make a name read as another. */
const plain = (value: string) =>
  oneLine(value).replace(/[\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufeff]/g, "");

const ADDRESS = /^[^\s<>",;:\\()[\]@]+@[^\s<>",;:\\()[\]@]+\.[^\s<>",;:\\()[\]@]+$/;

/** RFC 2047. One encoded word holds up to 75 characters, so long names take several. */
function headerText(value: string) {
  const text = plain(value);
  if (/^[\x20-\x7e]*$/.test(text) && !text.includes("=?") && text.length <= 60) return text;
  const words: string[] = [];
  let part = "";
  for (const letter of text) {
    if (Buffer.byteLength(part + letter) > 42) {
      words.push(part);
      part = "";
    }
    part += letter;
  }
  words.push(part);
  return words.map((word) => `=?UTF-8?B?${Buffer.from(word).toString("base64")}?=`).join("\r\n ");
}

/** A name in front of an address. Plain ones go in quotes, where a comma or bracket means nothing. */
function displayName(name: string) {
  const text = headerText(name);
  return text.startsWith("=?") ? text : `"${text.replace(/["\\]/g, "\\$&")}"`;
}

function mailbox(address: string, name?: string | null) {
  if (address.length > 254 || !ADDRESS.test(address) || /[^\x21-\x7e]/.test(address)) {
    throw new Error("Not an address to write to");
  }
  return name && plain(name) ? `${displayName(name)} <${address}>` : address;
}

const body = (text: string) =>
  Buffer.from(text.replace(/\r?\n/g, "\r\n"))
    .toString("base64")
    .replace(/(.{76})(?=.)/g, "$1\r\n");

export function buildMessage({
  from,
  to,
  subject,
  text,
  html,
}: Content & {
  from: { name: string; address: string };
  to: { name: string | null; address: string };
}): Buffer {
  const boundary = `confpay-${randomBytes(18).toString("hex")}`;
  const part = (type: string, content: string) => [
    `--${boundary}`,
    `Content-Type: ${type}; charset=UTF-8`,
    "Content-Transfer-Encoding: base64",
    "",
    body(content),
  ];
  return Buffer.from(
    [
      `From: ${mailbox(from.address, from.name)}`,
      `To: ${mailbox(to.address, to.name)}`,
      `Subject: ${headerText(subject.slice(0, 200))}`,
      // Keeps "out of office" replies away. https://www.rfc-editor.org/rfc/rfc3834
      "Auto-Submitted: auto-generated",
      "MIME-Version: 1.0",
      `Content-Type: multipart/alternative; boundary="${boundary}"`,
      "",
      ...part("text/plain", text),
      ...part("text/html", html),
      `--${boundary}--`,
      "",
    ].join("\r\n"),
  );
}
