import { expect, it } from "vitest";
import { homeFor, type Membership, membershipFor, mustFinishSetup } from "./access";
import { type MemberRole, workspaceOf } from "./roles";

const member = (role: MemberRole, organisationId = "acme"): Membership => ({
  organisationId,
  organisationName: organisationId,
  role,
  workspace: workspaceOf(role),
  organisationReady: true,
});

it("sends each role to its own workspace", () => {
  expect(homeFor([member("auditor")])).toBe("/app/employer/overview");
  expect(homeFor([member("contractor")])).toBe("/app/employee/overview");
  expect(homeFor([])).toBeNull();
});

it("never gives the employee side the employer workspace", () => {
  const memberships = [member("employee"), member("contractor", "rival")];
  expect(membershipFor(memberships, "employer")).toBeNull();
  expect(membershipFor(memberships, "employer", "acme")).toBeNull();
});

it("honours the chosen organisation only when the person belongs to it", () => {
  const memberships = [member("owner"), member("employee", "rival")];
  expect(homeFor(memberships, "rival")).toBe("/app/employee/overview");
  expect(homeFor(memberships, "someone-elses")).toBe("/app/employer/overview");
  expect(membershipFor(memberships, "employer", "rival")?.organisationId).toBe("acme");
});

it("holds only those who can finish the set-up in it", () => {
  expect(mustFinishSetup({ ...member("admin"), organisationReady: false })).toBe(true);
  expect(mustFinishSetup({ ...member("auditor"), organisationReady: false })).toBe(false);
});
