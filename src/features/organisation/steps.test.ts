import { expect, it } from "vitest";
import { furthestStep } from "./steps";

it("moves forward one step and never back", () => {
  expect(furthestStep("profile", "profile")).toBe("payroll");
  expect(furthestStep("team", "profile")).toBe("team");
  expect(furthestStep("finish", "finish")).toBe("finish");
});
