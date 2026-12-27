import { expect, it } from "vitest";
import { buildMessage } from "./message";

const mail = (changes: object = {}) =>
  buildMessage({
    from: { name: "Acme via CONFPAY", address: "pay@example.com" },
    to: { name: "Ada Quill", address: "ada@example.com" },
    subject: "Your payday is coming up",
    text: "Hello\nthere",
    html: "<p>Hello</p>",
    ...changes,
  }).toString();
const head = (raw: string) => raw.split("\r\n\r\n")[0]!;
/** Each header on a line of its own, folded ones put together again. */
const headers = (raw: string) => head(raw).replace(/\r\n /g, " ").split("\r\n");
const decoded = (value: string) =>
  [...value.matchAll(/=\?UTF-8\?B\?([^?]+)\?=/g)]
    .map(([, part]) => Buffer.from(part!, "base64").toString())
    .join("");

it("writes one email to one person, in plain text and HTML", () => {
  const raw = mail();
  expect(headers(raw)).toEqual([
    'From: "Acme via CONFPAY" <pay@example.com>',
    'To: "Ada Quill" <ada@example.com>',
    "Subject: Your payday is coming up",
    "Auto-Submitted: auto-generated",
    "MIME-Version: 1.0",
    expect.stringMatching(
      /^Content-Type: multipart\/alternative; boundary="confpay-[0-9a-f]{36}"$/,
    ),
  ]);
  const parts = raw.split("Content-Transfer-Encoding: base64\r\n\r\n").slice(1);
  expect(Buffer.from(parts[0]!.split("\r\n--")[0]!, "base64").toString()).toBe("Hello\r\nthere");
  expect(raw.trimEnd()).toMatch(/--$/);
});

it.each([
  ["a subject", { subject: "Hi\r\nBcc: everyone@example.com" }],
  [
    "a subject with other line ends",
    { subject: "Hi\u2028Bcc: a@example.com\u0085Cc: b@example.com" },
  ],
  ["an organisation", { from: { name: 'A"\nBcc: x@example.com', address: "pay@example.com" } }],
  ["a person", { to: { name: "Ada\r\n\r\n<script>", address: "ada@example.com" } }],
])("gets no extra header from %s", (_, changes) => {
  const found = headers(mail(changes)).map((line) => line.split(":")[0]);
  expect(found).toEqual([
    "From",
    "To",
    "Subject",
    "Auto-Submitted",
    "MIME-Version",
    "Content-Type",
  ]);
});

it.each([
  "a@example.com, b@example.com",
  "a@example.com\r\nBcc: b@example.com",
  "Ada <a@example.com>",
  "a@example.com;b@example.com",
  "a b@example.com",
  "nobody",
  `${"a".repeat(250)}@example.com`,
])("refuses what is not one address: %s", (address) => {
  expect(() => mail({ to: { name: null, address } })).toThrow("Not an address");
});

it("keeps names in other scripts, and drops marks that disguise one", () => {
  const name = "Zoë Løvås 田中さくら and a very long name that goes on";
  const lines = head(mail({ to: { name, address: "zoe@example.com" } })).split("\r\n");
  expect(lines.every((line) => line.length <= 100 && /^[\x20-\x7e]*$/.test(line))).toBe(true);
  const to = headers(mail({ to: { name, address: "zoe@example.com" } }))[1]!;
  expect(decoded(to)).toBe(name);
  expect(to).toMatch(/ <zoe@example\.com>$/);
  expect(mail({ from: { name: "Acme\u202egnp", address: "pay@example.com" } })).toContain(
    'From: "Acmegnp" <pay@example.com>',
  );
});
