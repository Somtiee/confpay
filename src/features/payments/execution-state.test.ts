import { describe, expect, it } from "vitest";
import {
  type Attempt,
  batchState,
  currentAttempt,
  describeEvent,
  EXECUTION_STATES,
  executionState,
  recoveryFor,
  tallyOf,
} from "./execution-state";
import type { PaymentState } from "./progress";

const now = new Date("2027-01-02T12:00:00Z");
const authorised: PaymentState = { status: "authorised", expiresAt: "2027-01-09T00:00:00Z" };
const attempt = (more: Partial<Attempt> = {}): Attempt => ({
  id: "1",
  number: 1,
  status: "sending",
  step: null,
  hash: null,
  startedAt: "2027-01-02T11:59:30Z",
  startedBy: "Olu",
  submittedAt: null,
  confirmedAt: null,
  checkedAt: null,
  endedAt: null,
  because: null,
  problem: null,
  sentBy: null,
  fee: null,
  lastSeen: null,
  confirmations: null,
  lookedAt: null,
  events: [],
  ...more,
});
const at = (...attempts: Attempt[]) => executionState(authorised, attempts, now);

describe("one payment", () => {
  it("follows what the database holds", () => {
    expect(at()).toBe("APPROVED");
    expect(at(attempt())).toBe("AUTHORIZATION_VALIDATED");
    expect(at(attempt({ step: "encrypting" }))).toBe("PREPARING_ENCRYPTED_INPUT");
    expect(at(attempt({ step: "signing" }))).toBe("AWAITING_SIGNATURE");
    expect(at(attempt({ status: "submitted" }))).toBe("TRANSACTION_SUBMITTED");
    expect(at(attempt({ status: "submitted", lastSeen: "mined" }))).toBe("CONFIRMING");
  });

  it("is only complete once the amount was checked", () => {
    expect(at(attempt({ status: "confirmed" }))).toBe("CONFIRMING");
    expect(at(attempt({ status: "confirmed", checkedAt: "now" }))).toBe("COMPLETED");
    expect(at(attempt({ status: "short" }))).toBe("FAILED");
  });

  it("admits that it lost track instead of waiting forever or calling it failed", () => {
    const old = { startedAt: "2027-01-02T11:57:00Z", step: "signing" } as const;
    expect(at(attempt(old))).toBe("PENDING_RECONCILIATION");
    expect(at(attempt({ status: "submitted", lastSeen: "missing" }))).toBe(
      "PENDING_RECONCILIATION",
    );
  });

  it("says how an attempt ended, and forgets it once the next one runs", () => {
    const declined = attempt({ status: "released", because: "declined" });
    expect(at(declined)).toBe("SIGNATURE_CANCELLED");
    expect(at(attempt({ status: "released", because: "replaced" }))).toBe("TRANSACTION_REPLACED");
    expect(at(attempt({ status: "released", because: "not_asked" }))).toBe("FAILED");
    expect(at(attempt({ status: "released", because: "given_up" }))).toBe("APPROVED");
    expect(at(declined, attempt({ number: 2 }))).toBe("AUTHORIZATION_VALIDATED");
    expect(at(attempt({ status: "failed" }), attempt({ ...declined, number: 2 }))).toBe(
      "SIGNATURE_CANCELLED",
    );
  });

  it("never lets a second transaction take the place of the one that counts", () => {
    const paid = attempt({ number: 2, status: "confirmed", checkedAt: "now" });
    expect(currentAttempt([paid, attempt({ number: 3, status: "extra" })])).toBe(paid);
  });

  it("knows one that people stopped", () => {
    expect(executionState({ ...authorised, status: "rejected" }, [], now)).toBe("REJECTED");
    expect(executionState({ ...authorised, status: "cancelled" }, [], now)).toBe(
      "CANCELLED_BEFORE_SUBMISSION",
    );
    expect(executionState({ ...authorised, status: "approved" }, [], now)).toBe(
      "AWAITING_APPROVAL",
    );
    // What was paid stays paid, whatever happens to the request later.
    const paid = attempt({ status: "confirmed", checkedAt: "now" });
    expect(executionState({ ...authorised, status: "cancelled" }, [paid], now)).toBe("COMPLETED");
  });
});

describe("a batch", () => {
  it("is partly paid as long as anyone is not", () => {
    expect(batchState(["COMPLETED", "COMPLETED"])).toBe("COMPLETED");
    expect(batchState(["COMPLETED", "APPROVED"])).toBe("PARTIALLY_COMPLETED");
    expect(batchState(["COMPLETED", "FAILED", "SIGNATURE_CANCELLED"])).toBe("PARTIALLY_COMPLETED");
    expect(batchState(["APPROVED", "SIGNATURE_CANCELLED"])).toBe("SIGNATURE_CANCELLED");
    expect(batchState(["COMPLETED", "AWAITING_SIGNATURE"])).toBe("AWAITING_SIGNATURE");
  });

  it("puts what nobody can be sure of first", () => {
    expect(batchState(["COMPLETED", "CONFIRMING", "PENDING_RECONCILIATION"])).toBe(
      "PENDING_RECONCILIATION",
    );
  });

  it("counts everyone once", () => {
    expect(
      tallyOf(["COMPLETED", "CONFIRMING", "PENDING_RECONCILIATION", "FAILED", "APPROVED"]),
    ).toEqual({ paid: 1, moving: 1, unsure: 1, stopped: 1, left: 1 });
  });
});

it("tells people what to do about everything that is not going well", () => {
  for (const [state, { tone }] of Object.entries(EXECUTION_STATES)) {
    if (tone !== "danger" && (tone !== "warning" || state === "PARTIALLY_COMPLETED")) continue;
    expect(recoveryFor(state as never, attempt()), state).toBeTruthy();
  }
  expect(recoveryFor("FAILED", attempt({ problem: "no_gas" }))).toContain("test BNB");
  // A code we have no words for is not shown.
  expect(recoveryFor("FAILED", attempt({ problem: "odd_thing" }))).not.toContain("odd_thing");
});

it("has words for why an attempt ended", () => {
  const released = { id: 1, kind: "released", at: "", actor: null, hash: null } as const;
  expect(describeEvent({ ...released, reason: "declined" })).toContain("Declined");
  expect(describeEvent({ ...released, reason: "signing_rejected" })).toContain("Declined");
  expect(describeEvent({ ...released, reason: "no_gas" })).toBe("Stopped before anything was sent");
  expect(describeEvent({ ...released, reason: null })).toBe("Given up without paying");
});
