import { expect, it } from "vitest";
import type { ReceivedPayment } from "./queries";
import { filterPayments, isReceived, isRecorded, type PaymentFilter } from "./received";

const payment = (id: string, organisationId: string, at: string, more = {}): ReceivedPayment => ({
  id,
  organisationId,
  reference: `Pay ${id}`,
  state: "paid",
  kind: "regular",
  payDate: null,
  to: "0x1",
  hash: "0x2",
  encryptedAmount: null,
  blockNumber: 1,
  at,
  sentAt: at,
  confirmedAt: at,
  payslipId: null,
  ...more,
});
const all = [
  payment("a", "one", "2027-01-03T23:59:00Z"),
  payment("b", "two", "2027-01-02T10:00:00Z", { kind: "bonus" }),
  payment("c", "one", "2027-01-01T00:00:00Z", { state: "failed" }),
  payment("d", "two", "2027-01-04T10:00:00Z", { kind: "single" }),
];
const none: PaymentFilter = {
  organisation: "",
  state: "",
  kind: "",
  from: "",
  to: "",
  sort: "newest",
};
const ids = (filter: Partial<PaymentFilter>) =>
  filterPayments(all, { ...none, ...filter }).map(({ id }) => id);

it("never runs two employers' payments through each other", () => {
  expect(ids({})).toEqual(["a", "c", "d", "b"]);
  expect(ids({ sort: "oldest" })).toEqual(["c", "a", "b", "d"]);
  expect(ids({ sort: "name" })).toEqual(["a", "c", "b", "d"]);
});

it("keeps one employer's payments only", () => {
  expect(ids({ organisation: "two" })).toEqual(["d", "b"]);
  expect(ids({ organisation: "unknown" })).toEqual([]);
});

it("filters by status, type and dates, both ends included", () => {
  expect(ids({ state: "failed" })).toEqual(["c"]);
  expect(ids({ kind: "bonus" })).toEqual(["b"]);
  expect(ids({ from: "2027-01-02", to: "2027-01-03" })).toEqual(["a", "b"]);
});

it("does not count what never arrived in full", () => {
  const states = ["confirming", "arrived", "paid", "short", "failed", "extra"] as const;
  expect(states.filter((state) => isReceived({ state }))).toEqual(["arrived", "paid", "extra"]);
  expect(states.filter((state) => !isRecorded({ state }))).toEqual(["confirming", "failed"]);
});
