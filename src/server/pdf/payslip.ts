import "server-only";
import { chain } from "@/blockchain/network";
import { ROLE_DETAILS } from "@/features/access/roles";
import { basePayLabel, cycleOf } from "@/features/payslips/cycle";
import { formatDate, formatDateTime } from "@/lib/format-date";
import type { PayRecord, PayslipDetails } from "@/server/pay-record";
import { createPdf, TEST_NOTE } from "./document";

export const payslipPdf = (slip: PayslipDetails, { total, parts, note }: PayRecord) =>
  createPdf({
    title: "Payslip",
    about: `${slip.organisation}, ${formatDate(slip.payDate)}`,
    body: (page) => {
      page.section("Paid to");
      page.facts([
        ["Name", slip.person],
        ["Works as", ROLE_DETAILS[slip.classification].label],
        ["Job title", slip.jobTitle],
        ["Department", slip.department],
        ["Staff number", slip.staffNumber],
      ]);
      page.section("Paid by");
      page.facts([
        ["Organisation", slip.organisation],
        ["Pay run", slip.name],
        ["Pay cycle", cycleOf(slip)],
        ["Pay date", formatDate(slip.payDate)],
      ]);
      page.section("Amount approved");
      if (parts) {
        page.amount(basePayLabel(slip.kind), parts.base);
        if (parts.bonus !== 0n) page.amount("Bonus", parts.bonus);
        if (parts.adjustment !== 0n) page.amount("Adjustment", parts.adjustment);
      }
      page.amount("Total paid", total, true);
      if (note) page.facts([["Note", note]]);
      page.section("The payment");
      page.facts([
        ["Recorded", formatDateTime(slip.paidAt)],
        ["Network", chain.name],
        ["Block", String(slip.blockNumber)],
        ["Transaction", slip.hash],
        ["Your wallet", slip.to],
      ]);
      page.section("About this payslip");
      page.note(
        `The amounts come from the payroll record that ${slip.organisation} approved, not from the blockchain, where the amount is encrypted. ${slip.organisation} checked that the payment arrived in full. Your wallet and the paying wallet can open the encrypted amount, in CONFPAY.`,
      );
      page.note(
        "CONFPAY calculates no tax, contributions or other deductions. If any apply to you, they are not on this payslip.",
      );
      page.note(TEST_NOTE);
      page.note(`Payslip ${slip.id}, issued ${formatDateTime(slip.createdAt)}.`);
    },
  });
