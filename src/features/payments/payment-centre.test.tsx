import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";
import { PaymentCentre } from "./payment-centre";
import type { ReceivedPayment } from "./queries";

const asked = vi.hoisted(() => vi.fn());
vi.mock("./received-payments", () => ({
  OpenAmounts: () => null,
  useAmounts: (shown: readonly { id: string }[], open: boolean) => {
    asked(shown.length, open);
    return { values: shown.map(() => ({ status: "sealed" })), problem: null };
  },
}));

const payment = (index: number, more: Partial<ReceivedPayment> = {}): ReceivedPayment => ({
  id: `p${index}`,
  organisationId: "north",
  reference: `Pay ${index}`,
  state: "paid",
  kind: "regular",
  payDate: null,
  to: "0x55E8C6Be5731E430AB198BC76186fE5DE3D9E1C6",
  hash: "0x2",
  encryptedAmount: null,
  blockNumber: 1,
  at: `2027-01-${String(31 - index).padStart(2, "0")}T10:00:00Z`,
  sentAt: "2027-01-01T10:00:00Z",
  confirmedAt: "2027-01-01T10:00:00Z",
  payslipId: null,
  ...more,
});
const payments = [
  ...Array.from({ length: 12 }, (_, index) => payment(index + 1)),
  payment(20, { organisationId: "south", reference: "South pay", kind: "bonus", state: "short" }),
];
const employers = [
  { id: "north", name: "North Studio" },
  { id: "south", name: "South Works" },
];
const rows = () => within(screen.getByRole("list", { name: "Payments" })).getAllByRole("link");
const show = () =>
  render(<PaymentCentre payments={payments} employers={employers} current="north" />);

it("starts with the employer that is open, ten at a time", async () => {
  show();
  expect(rows()).toHaveLength(10);
  expect(screen.queryByText("South pay")).toBeNull();
  await userEvent.click(screen.getByRole("button", { name: "Next page" }));
  expect(rows()).toHaveLength(2);
  expect(screen.getByText("11 to 12 of 12")).toBeVisible();
  // Amounts are only ever asked for what is on the screen.
  expect(Math.max(...asked.mock.calls.map(([count]) => count as number))).toBe(10);
});

it("names each employer above their own payments when all are shown", async () => {
  show();
  await userEvent.selectOptions(screen.getByLabelText("Employer"), "");
  expect(screen.getByRole("heading", { name: /North Studio/ })).toBeVisible();
  await userEvent.click(screen.getByRole("button", { name: "Next page" }));
  expect(screen.getByRole("heading", { name: /South Works/ })).toBeVisible();
});

it("says so when nothing matches, and takes it back", async () => {
  show();
  await userEvent.click(screen.getByRole("button", { name: /Filter and sort/ }));
  await userEvent.selectOptions(screen.getByLabelText("Status"), "short");
  expect(screen.getByText("No payment matches")).toBeVisible();
  await userEvent.click(screen.getByRole("button", { name: "Clear the filters" }));
  expect(rows()).toHaveLength(10);
});
