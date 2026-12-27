import "server-only";
import { chain } from "@/blockchain/network";
import type { ReceivedPayment } from "@/features/payments/queries";
import { paymentKindLabel, RECEIVED } from "@/features/payments/received";
import { formatDate, formatDateTime } from "@/lib/format-date";
import type { PayRecord } from "@/server/pay-record";
import { createPdf, TEST_NOTE } from "./document";

/** Proof of a payment. Without `record`, everything on it can be checked by anyone. */
export const receiptPdf = ({
  payment,
  organisation,
  sender,
  record,
}: {
  payment: ReceivedPayment;
  organisation: string;
  sender: string | null;
  record: PayRecord | null;
}) =>
  createPdf({
    title: "Payment receipt",
    about: `${organisation}, ${formatDate(payment.at)}`,
    body: (page) => {
      page.section("The payment");
      page.facts([
        ["From", organisation],
        ["For", payment.reference],
        ["Type", paymentKindLabel(payment.kind)],
        ["Pay date", payment.payDate && formatDate(payment.payDate)],
        ["Status", RECEIVED[payment.state].label],
      ]);
      if (record) {
        page.section("Amount on the payroll record");
        page.amount("Approved for you", record.total, true);
        page.note(
          `This figure comes from ${organisation}'s payroll record. It was not read from the blockchain, where the amount is encrypted.`,
        );
      }
      page.section("On the blockchain, for anyone to check");
      page.facts([
        ["Network", `${chain.name} (chain ${chain.id})`],
        ["Transaction", payment.hash],
        ["Block", String(payment.blockNumber)],
        ["Recorded", payment.confirmedAt && formatDateTime(payment.confirmedAt)],
        ["Paying wallet", sender],
        ["Receiving wallet", payment.to],
        ["Look it up", `${chain.blockExplorers.default.url}/tx/${payment.hash}`],
      ]);
      page.section("What is private");
      page.note(
        "The amount is encrypted on the blockchain. Only the paying and the receiving wallet can open it. Both addresses, the time and the token are public.",
      );
      page.note(TEST_NOTE);
    },
  });
