import {
  InsufficientConfidentialBalanceError,
  SigningRejectedError,
  TransactionOutcomeUnknownError,
  TransactionReplacedError,
  TransactionRevertedError,
  UnwrapNotMinedError,
  ZamaError,
} from "@zama-fhe/sdk";
import { beforeEach, expect, it, vi } from "vitest";
import { moneyProblem, wasCancelled, wasNotSent } from "./payment-problem";

const hash = `0x${"1".repeat(64)}` as const;
const warn = vi.spyOn(console, "warn");
beforeEach(() => warn.mockReset().mockReturnValue(undefined));

it("never makes an unknown result sound like a failure", () => {
  const unknown = new TransactionOutcomeUnknownError("sent", hash);
  expect(moneyProblem(unknown).description).toContain("Do not send it again");
  expect(moneyProblem(unknown).description).not.toContain("Nothing has moved");
  expect(wasNotSent(unknown)).toBe(false);
  expect(wasCancelled(unknown)).toBe(false);
});

it("says when the fee could not be paid, however deep the reason is", () => {
  const noGas = new TransactionRevertedError("failed", {
    cause: new Error("wrapped", { cause: new Error("insufficient funds for gas * price") }),
  });
  expect(moneyProblem(noGas).title).toBe("Not enough test BNB");
  expect(wasNotSent(noGas)).toBe(true);
});

it("tells a refused transaction from one that may never have been sent", () => {
  expect(moneyProblem(new TransactionRevertedError("reverted")).description).toContain("recorded");
  const odd = new TransactionRevertedError("failed", { cause: new Error("socket closed") });
  expect(moneyProblem(odd).description).toContain("activity");
  expect(wasNotSent(odd)).toBe(false);
});

it("knows a declined and a cancelled transaction", () => {
  expect(wasNotSent(new SigningRejectedError("no"))).toBe(true);
  expect(wasCancelled(new TransactionReplacedError("replaced", hash, "cancelled"))).toBe(true);
});

it("does not blame the wallet for Zama's side", () => {
  expect(moneyProblem(new UnwrapNotMinedError("later", hash)).description).toContain("safe");
  const unforeseen = new ZamaError("TOKEN_LIST_READ_FAILED", "12.34 to 0xabc");
  expect(moneyProblem(unforeseen).title).toBe("That did not finish");
  // Codes may be logged. Messages can hold an amount.
  expect(warn.mock.calls.flat().join(" ")).not.toContain("12.34");
});

it("leads to shielding only when that is what is missing", () => {
  const empty = new InsufficientConfidentialBalanceError("too little", {
    requested: 5_000_000n,
    available: 0n,
    token: "0xbD875FBC6048461f703691793049Da082CeF9e78",
  });
  expect(moneyProblem(empty).needsShielding).toBe(true);
  expect(moneyProblem(new SigningRejectedError("no")).needsShielding).toBeUndefined();
});
