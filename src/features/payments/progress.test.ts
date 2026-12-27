import { expect, it } from "vitest";
import { latestTransfer, maySend, progressOf, type TransferState } from "./progress";

const now = new Date("2026-12-26T12:00:00Z");
const payment = { status: "authorised", expiresAt: "2026-12-30T12:00:00Z" } as const;
const transfer = (status: TransferState["status"], more: Partial<TransferState> = {}) => ({
  id: status,
  status,
  hash: null,
  encryptedAmount: null,
  blockNumber: null,
  startedAt: "2026-12-26T11:00:00Z",
  confirmedAt: null,
  checked: false,
  ...more,
});

it("calls a payment paid only once the payer has checked what arrived", () => {
  expect(progressOf(payment, transfer("submitted"), now).status).toBe("confirming");
  expect(progressOf(payment, transfer("confirmed"), now).status).toBe("unchecked");
  expect(progressOf(payment, transfer("short"), now).status).toBe("underfunded");
  expect(progressOf(payment, transfer("failed"), now).status).toBe("failed");
  expect(progressOf(payment, transfer("confirmed", { checked: true }), now)).toEqual({
    status: "paid",
    stage: 6,
  });
});

it("follows the request until something is sent", () => {
  const at = (status: "pending" | "approved" | "authorised" | "rejected") =>
    progressOf({ ...payment, status }, null, now).status;
  expect([at("pending"), at("approved"), at("authorised"), at("rejected")]).toEqual([
    "awaiting-approval",
    "awaiting-signature",
    "ready",
    "closed",
  ]);
  const late = { ...payment, expiresAt: "2026-12-26T11:59:00Z" };
  expect(progressOf(late, null, now).status).toBe("expired");
  // Expiry stops a payment from starting. It does not hide one that is on its way.
  expect(progressOf(late, transfer("submitted"), now).status).toBe("confirming");
});

it("shows a cancelled payment as closed, whatever was tried before", () => {
  const cancelled = { ...payment, status: "cancelled" } as const;
  for (const tried of [null, transfer("failed"), transfer("short")]) {
    expect(progressOf(cancelled, tried, now).status).toBe("closed");
  }
});

it("looks at the live attempt, and offers another only when none is", () => {
  const failed = transfer("failed", { startedAt: "2026-12-26T11:30:00Z" });
  const live = transfer("sending", { startedAt: "2026-12-26T11:10:00Z" });
  expect(latestTransfer([failed, live])).toBe(live);
  expect(latestTransfer([transfer("released")])).toBeNull();
  expect(maySend(failed)).toBe(true);
  expect(maySend(null)).toBe(true);
  for (const status of ["sending", "submitted", "confirmed"] as const) {
    expect(maySend(transfer(status))).toBe(false);
  }
});
