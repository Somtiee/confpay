import { expect, it } from "vitest";
import { defaultWorkspace, type Membership, membershipFor } from "./access";

const membership = (role: Membership["role"]): Membership => ({
  organisationId: role,
  organisationName: role,
  role,
});

it("sends managers to the employer workspace and employees to theirs", () => {
  expect(defaultWorkspace([membership("finance")])).toBe("employer");
  expect(defaultWorkspace([membership("employee")])).toBe("employee");
  expect(defaultWorkspace([membership("employee"), membership("owner")])).toBe("employer");
  expect(defaultWorkspace([])).toBeNull();
});

it("never gives an employee the employer workspace", () => {
  expect(membershipFor([membership("employee")], "employer")).toBeNull();
});
