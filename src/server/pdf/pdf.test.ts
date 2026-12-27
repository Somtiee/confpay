import { expect, it } from "vitest";
import type { ReceivedPayment } from "@/features/payments/queries";
import type { PayRecord, PayslipDetails } from "@/server/pay-record";
import { payslipPdf } from "./payslip";
import { receiptPdf } from "./receipt";

const slip: PayslipDetails = {
  id: "11111111-1111-4111-8111-111111111111",
  organisationId: "22222222-2222-4222-8222-222222222222",
  organisation: "Example Studio",
  person: "Ọláṣubọ̀mí Þórsdóttir-Łukasz",
  classification: "employee",
  jobTitle: "Designer",
  department: null,
  staffNumber: null,
  name: "January 2027",
  kind: "regular",
  frequency: "monthly",
  cycleDate: "2027-01-31",
  payDate: "2027-01-29",
  asset: "cUSDCMock",
  paymentId: "33333333-3333-4333-8333-333333333333",
  hash: `0x${"ab".repeat(32)}`,
  blockNumber: 1,
  to: `0x${"cd".repeat(20)}`,
  paidAt: "2027-01-29T09:00:00Z",
  createdAt: "2027-01-29T09:05:00Z",
};
const record: PayRecord = {
  total: 1_250_000_000n,
  parts: { base: 1_200_000_000n, bonus: 100_000_000n, adjustment: -50_000_000n },
  note: "Thank you",
};
const payment: ReceivedPayment = {
  id: slip.paymentId,
  organisationId: slip.organisationId,
  reference: "January 2027",
  state: "paid",
  kind: "regular",
  payDate: slip.payDate,
  to: slip.to,
  hash: slip.hash,
  encryptedAmount: null,
  blockNumber: 1,
  at: slip.paidAt,
  sentAt: slip.paidAt,
  confirmedAt: slip.paidAt,
  payslipId: slip.id,
};
const pages = (file: Buffer) => file.toString("latin1").match(/\/Type \/Page\b/g)?.length;

it("makes a payslip on one page", async () => {
  const file = await payslipPdf(slip, record);
  expect(file.subarray(0, 5).toString()).toBe("%PDF-");
  expect(pages(file)).toBe(1);
});

it("still makes one when a name uses letters the font does not have, or the note is long", async () => {
  const file = await payslipPdf(
    { ...slip, person: "田中 恵美", department: "🙂" },
    { ...record, note: "A long note. ".repeat(400) },
  );
  expect(pages(file)).toBeGreaterThan(1);
});

it("makes a receipt with and without the amount", async () => {
  const organisation = "Example Studio";
  const without = await receiptPdf({ payment, organisation, sender: null, record: null });
  const withAmount = await receiptPdf({ payment, organisation, sender: slip.to, record });
  expect(pages(without)).toBe(1);
  expect(pages(withAmount)).toBe(1);
  expect(withAmount.length).toBeGreaterThan(without.length);
});
