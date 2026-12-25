import { render, screen } from "@testing-library/react";
import { expect, it } from "vitest";
import { ConfidentialAmount } from "./confidential-amount";

const token = { symbol: "cUSDCMock", decimals: 6 };

it("shows a revealed amount", () => {
  render(<ConfidentialAmount {...token} value={{ status: "revealed", amount: 4_250_000_000n }} />);
  expect(screen.getByText(/4,250\.00/)).toBeInTheDocument();
});

it.each([
  ["sealed", "Encrypted amount"],
  ["decrypting", "Decrypting amount"],
  ["denied", "Encrypted amount you cannot view"],
] as const)("describes the %s state to screen readers", (status, label) => {
  render(<ConfidentialAmount {...token} value={{ status }} />);
  expect(screen.getByText(label)).toBeInTheDocument();
});
