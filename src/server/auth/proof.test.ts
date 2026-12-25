import { expect, it } from "vitest";
import { hasFreshProof } from "./proof";

const at = (method: string, age: number) => ({ amr: [{ method, timestamp: 100_000 - age }] });

it("accepts a recent emailed link and nothing older or weaker", () => {
  expect(hasFreshProof(at("otp", 60), 100_000)).toBe(true);
  expect(hasFreshProof(at("otp", 16 * 60), 100_000)).toBe(false);
  expect(hasFreshProof(at("password", 1), 100_000)).toBe(false);
  expect(hasFreshProof({}, 100_000)).toBe(false);
});
