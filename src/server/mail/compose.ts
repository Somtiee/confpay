import { ROLE_DETAILS } from "@/features/access/roles";
import { tell } from "@/features/notifications/describe";
import { formatDate, formatDateTime } from "@/lib/format-date";
import type { LetterFacts } from "@/server/supabase/database.types";
import type { Letter } from "./layout";

/*
 * What each email says. The rules, for anyone who adds one:
 * - No amount, ever, and nobody else's name or pay. A mailbox is read by more people than CONFPAY is.
 * - "Paid" only for what the server found on the blockchain. The database asks again right before an
 *   email is sent, and drops it if it is no longer so.
 * - Nothing can be approved, signed or accepted in an email. A link opens CONFPAY, which asks for the
 *   wallet.
 */

const NO_AMOUNTS = "Amounts are never in our emails. You see yours in CONFPAY, with your wallet.";
const NOT_AN_APPROVAL =
  "Opening this email or its link approves nothing. You decide in CONFPAY, signed in with your wallet.";

type Body = Pick<Letter, "heading" | "paragraphs"> &
  Partial<Pick<Letter, "subject" | "quote" | "facts" | "action" | "notes">>;

export type Address = {
  organisationId: string;
  /** Only in the email that checks an address. */ token?: string;
};

export function compose(facts: LetterFacts, { organisationId, token }: Address): Letter {
  const { kind, details, name, organisation, workspace, invitation, announcement, by, to } = facts;
  /** Opens CONFPAY at the right organisation, for people who belong to several. */
  const at = (path: string) => `/app/open/${organisationId}${path.replace(/^\/app/, "")}`;
  const settings = at(
    workspace === "employer" ? "/app/employer/account" : "/app/employee/settings",
  );
  const { run = "The pay run", reference = "a payment", date } = details;
  const cycle = {
    facts: [
      ["Organisation", organisation],
      ["Pay run", run],
    ],
  } as const;
  const payment = {
    facts: [
      ["Organisation", organisation],
      ["Payment", reference],
    ],
  } as const;
  const told = tell(kind, details, workspace);
  const open = (label: string) => (told.href ? { action: { label, href: at(told.href) } } : {});

  const write = (): Body => {
    switch (kind) {
      case "payday.soon":
        return {
          heading: "Your payday is coming up",
          paragraphs: [
            date
              ? `${organisation} plans to pay you on ${formatDate(date)}.`
              : `${organisation} plans to pay you soon.`,
            "This is a reminder, not a confirmation. You hear from us again once the payment has arrived.",
          ],
          facts: [...cycle.facts, ...(date ? [["Planned for", formatDate(date)] as const] : [])],
          ...open("See what is coming up"),
          notes: [NO_AMOUNTS],
        };
      case "payday.approved":
        return {
          heading: "A payment to you was approved",
          paragraphs: [
            `${run} at ${organisation} was approved, and you are in it.`,
            "It still has to be signed and sent, so it has not been paid yet.",
          ],
          ...cycle,
          ...open("See what is coming up"),
          notes: [NO_AMOUNTS],
        };
      case "payroll.prepared":
        return {
          heading: `${run} is ready for you to review`,
          paragraphs: [
            told.body!,
            "Check the people and the amounts, then put it up for approval.",
          ],
          ...cycle,
          ...open("Review it"),
          notes: [NOT_AN_APPROVAL],
        };
      case "payroll.due":
        return {
          heading: told.title,
          paragraphs: ["Today is its pay date, and people expect to be paid."],
          ...cycle,
          ...open("Open the pay run"),
        };
      case "payroll.completed":
        return {
          heading: told.title,
          paragraphs: ["Every payment in it was found on the blockchain."],
          ...cycle,
          ...open("Open the pay run"),
        };
      case "payroll.partially_completed":
      case "payroll.failed":
        return {
          heading: told.title,
          paragraphs: [told.body!],
          ...cycle,
          ...open("See what happened"),
        };
      case "payment.requested":
        return {
          heading: "A payment needs your approval",
          paragraphs: [`${by ?? "Someone"} at ${organisation} put it up for approval.`],
          facts: [...payment.facts, ["Requested by", by ?? "Unknown"]],
          ...open("Review it in CONFPAY"),
          notes: [NOT_AN_APPROVAL],
        };
      case "payment.approved":
      case "payment.rejected":
        return {
          heading: told.title,
          paragraphs: [
            kind === "payment.approved"
              ? "It still has to be signed by a wallet that may do so. Nobody has been paid yet."
              : "Nothing is paid.",
          ],
          facts: [
            ...payment.facts,
            [kind === "payment.approved" ? "Approved by" : "Rejected by", by ?? "Unknown"],
          ],
          ...open("Open the payment"),
        };
      case "payment.unsigned":
        return {
          heading: told.title,
          paragraphs: ["It was approved. Your wallet is one that may sign it."],
          ...payment,
          ...open("Open the payment"),
          notes: ["Nothing can be signed from an email. Your wallet asks you in CONFPAY."],
        };
      case "payment.sending":
        return {
          heading: "A payment to you is on its way",
          paragraphs: [
            `${organisation} has sent it. The network has not confirmed it yet, which can take a while.`,
          ],
          ...payment,
          ...open("Follow it"),
          notes: [NO_AMOUNTS],
        };
      case "payment.received":
        return {
          heading: "You were paid",
          paragraphs: [
            `A payment from ${organisation} was confirmed on the blockchain. Open it with your wallet to read the amount.`,
          ],
          ...payment,
          ...open("Open the payment"),
          notes: [NO_AMOUNTS],
        };
      case "payment.failed":
        return {
          heading: "A payment did not reach you",
          paragraphs: [
            `Something went wrong with a payment from ${organisation}. The people who run payroll there can see it too, and can send it again. You do not have to do anything.`,
          ],
          ...payment,
          ...open("Open the payment"),
        };
      case "payslip.ready":
        return {
          heading: "Your payslip is ready",
          paragraphs: [`It is for ${reference}, from ${organisation}. Only you can open it.`],
          ...open("Open my payslip"),
          notes: ["Payslips are never attached to an email. You find all of yours in CONFPAY."],
        };
      case "announcement.posted":
        return {
          subject: `${organisation}: ${announcement?.title ?? details.title}`,
          heading: announcement?.title ?? details.title ?? "An announcement",
          paragraphs: [
            `${organisation} wrote to ${AUDIENCE[details.audience ?? ""] ?? "everyone"}:`,
          ],
          quote: announcement?.body ?? "",
          ...open("Open CONFPAY"),
        };
      case "invitation": {
        const { id, wallet, role, expires, note, by: inviter } = invitation!;
        return {
          subject: `${organisation} invites you to CONFPAY`,
          heading: `Join ${organisation} on CONFPAY`,
          paragraphs: [
            `${inviter ?? "Someone"} at ${organisation} invites you as ${ROLE_DETAILS[role].label.toLowerCase()}. CONFPAY pays people on BNB Smart Chain without showing the amounts on it.`,
            "To accept, open the link, connect the wallet below and press Join. There is no password, and you do not need a Google account.",
          ],
          ...(note && { quote: note }),
          facts: [
            ["Organisation", organisation],
            ["For this wallet", wallet],
            ["Valid until", formatDateTime(expires)],
          ],
          action: { label: "Open the invitation", href: `/invite/${id}`, spelledOut: true },
          notes: [
            "Only that wallet can accept, whoever reads this email. If it is not yours, or you did not expect this, you can ignore it.",
          ],
        };
      }
      case "address.check":
        return {
          subject: "Confirm your email address for CONFPAY",
          heading: "Is this your address?",
          paragraphs: [
            "Someone added it to their CONFPAY account, to get notices about their pay here. If that was you, confirm it.",
          ],
          action: {
            label: "Confirm my address",
            href: `/auth/confirm?check=${encodeURIComponent(token ?? "")}`,
            spelledOut: true,
          },
          notes: [
            "The link works once, for an hour. If this was not you, ignore it and nothing happens.",
          ],
        };
      case "test":
        return {
          heading: "Your mailbox works",
          paragraphs: [
            `This is the test email you asked for. ${organisation} can now send invitations and notices from this account.`,
            "CONFPAY can send from it and nothing else: it cannot read, change or delete a single email here.",
          ],
          action: {
            label: "Open email settings",
            href: at("/app/employer/settings/communication"),
          },
        };
      default:
        if (kind.startsWith("security.mail")) {
          return {
            heading: told.title,
            paragraphs: [told.body ?? ""],
            ...open("Open email settings"),
          };
        }
        if (kind.startsWith("security.")) {
          return {
            subject: "A change to your CONFPAY account",
            heading: "Something changed in your account",
            paragraphs: [
              "It is about a wallet you sign in with or are paid to. If it was not you, sign in, change it back and sign out everywhere.",
            ],
            action: { label: "Look at my account", href: settings },
            notes: ["We do not say more here, because others may read this email."],
          };
        }
        return {
          heading: told.title,
          paragraphs: told.body ? [told.body] : [],
          ...open("Open CONFPAY"),
        };
    }
  };

  const body = write();
  const personal = !["invitation", "address.check", "test"].includes(kind);
  return {
    subject: body.heading,
    preview: body.paragraphs[0] ?? body.heading,
    ...(personal && name && { greeting: `Hello ${name},` }),
    ...body,
    footer: [
      `Sent by ${organisation} through CONFPAY to ${to}.`,
      ...(personal ? [{ label: "Choose which emails you get", href: settings }] : []),
    ],
  };
}

const AUDIENCE: Record<string, string> = {
  everyone: "everyone it pays",
  employee: "its employees",
  contractor: "its contractors",
};
