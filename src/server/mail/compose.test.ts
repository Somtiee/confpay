import { describe, expect, it, vi } from "vitest";
import type { LetterFacts } from "@/server/supabase/database.types";
import { compose } from "./compose";
import { render } from "./layout";

vi.mock("@/env/client", () => ({
  clientEnv: { NEXT_PUBLIC_SITE_URL: "https://confpay.example/" },
}));

const [ORGANISATION, RUN, ORDER, TRANSFER, PAYSLIP] = [1, 2, 3, 4, 5].map(
  (n) => `00000000-0000-4000-8000-00000000000${n}`,
) as [string, string, string, string, string];
const facts = (kind: string, changes: Partial<LetterFacts> = {}): LetterFacts => ({
  kind,
  details: {
    id: RUN,
    run: "January pay",
    payment: ORDER,
    transfer: TRANSFER,
    payslip: PAYSLIP,
    reference: "PAY-12",
    date: "2027-01-28",
    paid: "2",
    people: "3",
    failed: "1",
  },
  to: "ada@example.com",
  name: "Ada Quill",
  organisation: "Acme",
  workspace: "employee",
  invitation: null,
  announcement: { title: "Office closed", body: "On Friday." },
  by: "Cleo Vance",
  ...changes,
});
const letter = (kind: string, changes?: Partial<LetterFacts>) => {
  const written = compose(facts(kind, changes), {
    organisationId: ORGANISATION,
    code: "K7MP-4Q2X",
  });
  return { ...written, ...render(written) };
};
const invitation = {
  id: "00000000-0000-4000-8000-000000000009",
  wallet: "0x52908400098527886E0F7030069857D2E4169EE7",
  role: "employee" as const,
  expires: "2027-01-10T10:00:00Z",
  note: "See you on Monday!",
  by: "Cleo Vance",
};

const EMPLOYEE = [
  "payday.soon",
  "payday.approved",
  "payment.sending",
  "payment.received",
  "payment.failed",
  "payslip.ready",
  "announcement.posted",
  "security.wallet_linked",
];
const EMPLOYER = [
  "payroll.prepared",
  "payroll.due",
  "payroll.completed",
  "payroll.partially_completed",
  "payroll.failed",
  "payment.requested",
  "payment.approved",
  "payment.rejected",
  "payment.unsigned",
  "security.mail_connected",
  "test",
];
const all = [
  ...EMPLOYEE.map((kind) => letter(kind)),
  ...EMPLOYER.map((kind) => letter(kind, { workspace: "employer" })),
  letter("invitation", { invitation, name: null }),
  letter("address.check"),
];

it("says something real in every email, with a link and a way to stop", () => {
  for (const { subject, heading, paragraphs, html, text } of all) {
    expect(subject.length).toBeGreaterThan(8);
    expect(paragraphs.join("").length, heading).toBeGreaterThan(15);
    for (const part of [subject, html, text]) expect(part).not.toMatch(/undefined|null|\[object/);
    expect(text).toContain(heading);
    // The email with a code is the one that leads nowhere.
    if (!text.includes("K7MP-4Q2X")) expect(text).toContain("https://confpay.example/");
    expect(text).toContain("ada@example.com");
    expect(text).toContain("never asks you for anything secret");
  }
  expect(letter("payday.soon").text).toContain(
    `Choose which emails you get: https://confpay.example/app/open/${ORGANISATION}/employee/settings`,
  );
});

it("hides nothing, and uses no words that spam filters look for", () => {
  for (const { html, text } of all) {
    expect(html).not.toMatch(/display:\s*none|max-height:\s*0|font-size:\s*0|&zwnj;|&#847;/i);
    expect(html + text).not.toMatch(/seed phrase|private key|password/i);
  }
});

it("gives a code to type, and no link that would confirm by itself", () => {
  const { html, text, subject } = letter("address.check");
  for (const part of [html, text]) {
    expect(part).toContain("K7MP-4Q2X");
    expect(part).not.toContain("/auth/confirm");
  }
  // Not where a locked phone would show it.
  expect(subject).not.toContain("K7MP");
  expect(letter("payday.soon").html).not.toContain("K7MP");
});

it("holds no amount, not even if one got into the details", () => {
  const details = { ...facts("").details, amount: "4321.50", token: "USDT" };
  for (const kind of [...EMPLOYEE, ...EMPLOYER]) {
    const { html, text, subject } = letter(kind, { details });
    expect(`${html}${text}${subject}`, kind).not.toMatch(/4321|USDT/);
  }
});

it("says that someone was paid only in the email about a confirmed payment", () => {
  const claims = /\b(?:you were paid|was confirmed on the blockchain)\b/i;
  for (const kind of [...EMPLOYEE, ...EMPLOYER]) {
    expect(claims.test(letter(kind).text), kind).toBe(kind === "payment.received");
  }
  expect(letter("payday.approved").text).toMatch(/has not been paid yet/);
  expect(letter("payment.sending").text).toMatch(/not confirmed it yet/);
  expect(letter("payment.approved", { workspace: "employer" }).text).toMatch(
    /Nobody has been paid/,
  );
});

it("asks for an approval without being able to give one", () => {
  const { text, html } = letter("payment.requested", { workspace: "employer" });
  expect(text).toContain("Requested by: Cleo Vance");
  expect(text).toContain("Organisation: Acme");
  expect(text).toContain("PAY-12");
  expect(text).toMatch(/approves nothing/);
  expect(text).toContain(`/app/open/${ORGANISATION}/employer/payments/${ORDER}`);
  expect(html).not.toMatch(/<form|<input|<button/i);
});

it("invites a wallet, with everything they need to accept", () => {
  const { subject, text } = letter("invitation", { invitation, name: null });
  expect(subject).toBe("Acme invites you to CONFPAY");
  expect(text).toContain(`https://confpay.example/invite/${invitation.id}`);
  expect(text).toContain(`For this wallet: ${invitation.wallet}`);
  expect(text).toMatch(/Valid until: .*2027/);
  expect(text).toContain("> See you on Monday!");
  expect(text).toMatch(/Only that wallet can accept/);
  expect(text).not.toContain("Choose which emails");
});

it("says little about security, where others may read along", () => {
  const { text } = letter("security.wallet_linked", {
    details: { wallet: "0x52908400098527886E0F7030069857D2E4169EE7" },
  });
  expect(text).not.toContain("0x5290");
});

describe("what other people wrote", () => {
  const nasty = `<img src=x onerror=alert(1)><a href="https://evil.example">Click</a>`;
  it("stays text", () => {
    const { html, subject } = letter("announcement.posted", {
      organisation: `Acme<script>`,
      name: `Ada"><b>`,
      announcement: { title: nasty, body: `${nasty}\nSecond line` },
    });
    expect(html).not.toMatch(/<script|<img src=x|<b>|href="https:\/\/evil/);
    expect(html).toContain("&lt;img src=x onerror=alert(1)&gt;");
    expect(html).toContain("<br>Second line");
    expect(subject).not.toContain("\n");
  });

  it("cannot lead anywhere but to CONFPAY", () => {
    for (const { html } of all) {
      const links = [...html.matchAll(/(?:href|src)="([^"]+)"/g)].map(([, link]) => link!);
      expect(links.length).toBeGreaterThan(html.includes("K7MP-4Q2X") ? 0 : 1);
      for (const link of links) expect(link).toMatch(/^https:\/\/confpay\.example\//);
    }
    expect(() =>
      render({
        subject: "x",
        heading: "x",
        paragraphs: [],
        action: { label: "x", href: "https://evil.example/" },
        footer: [],
      }),
    ).toThrow(/only link to CONFPAY/);
  });
});
