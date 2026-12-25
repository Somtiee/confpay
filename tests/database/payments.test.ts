import { beforeAll, describe, expect, it } from "vitest";
import type { MemberRole } from "@/features/access/roles";
import { createDatabase, type Person } from "./harness";

const { db, person, as, server, newAddress } = await createDatabase();
const HASH = `0x${"ab".repeat(32)}`;
const TEAM = ["admin", "payroll_manager", "auditor", "employee"] as const;
const team = {} as Record<MemberRole, Person>;
let acme: string;

const request = async (by: Person) =>
  (
    await as<{ id: string }>(by, "select request_payment($1, 'December', $2, 3) as id", [
      acme,
      HASH,
    ])
  )[0]!.id;
const decide = async (by: Person, id: string, approve = true) =>
  (await as<{ status: string }>(by, "select decide_payment($1, $2) as status", [id, approve]))[0]!
    .status;
const authorise = (by: Person, id: string) =>
  server("select authorise_payment($1, $2, $3, $4, '0xsigned')", [
    by.id,
    id,
    by.wallet,
    crypto.randomUUID(),
  ]);
const policy = (by: Person, approvals: number, requesterMayApprove: boolean) =>
  as(by, "select set_payment_policy($1, $2, $3)", [acme, approvals, requesterMayApprove]);
const executor = (by: Person, target: Person, allowed = true) =>
  as(by, "select set_payment_executor($1, $2, $3)", [acme, target.id, allowed]);
const treasury = (by: Person, address: string) =>
  server("select save_treasury_wallet($1, $2, $3, 'smart_contract')", [by.id, acme, address]);

beforeAll(async () => {
  team.owner = await person("Olu");
  [{ id: acme }] = (await as<{ id: string }>(
    team.owner,
    "select create_organisation('Acme', 'test') as id",
  )) as [{ id: string }];
  for (const role of TEAM) {
    team[role] = await person(role);
    const [row] = await as<{ id: string }>(
      team.owner,
      "select create_invitation($1, $2, $3) as id",
      [acme, team[role].wallet, role],
    );
    await as(team[role], "select * from accept_invitation($1)", [row!.id]);
  }
});

describe("the treasury", () => {
  it("is never the login wallet by default, and is needed before a payment", async () => {
    expect(await as(team.owner, "select * from treasury_wallets")).toEqual([]);
    await expect(request(team.owner)).rejects.toThrow("treasury_unverified");
  });

  it("is set by owners and administrators only", async () => {
    await expect(treasury(team.payroll_manager, newAddress())).rejects.toThrow("not_allowed");
    await expect(treasury(await person(), newAddress())).rejects.toThrow("not_allowed");
    await treasury(team.admin, newAddress());
    expect(
      await as(team.auditor, "select 1 from treasury_wallets where verified_at is not null"),
    ).toHaveLength(1);
    expect(await as(team.employee, "select * from treasury_wallets")).toEqual([]);
  });
});

describe("approval", () => {
  it("is out of reach for payroll managers, auditors and employees", async () => {
    const id = await request(team.payroll_manager);
    for (const role of ["payroll_manager", "auditor", "employee"] as const) {
      await expect(decide(team[role], id), role).rejects.toThrow("not_allowed");
    }
    for (const role of ["auditor", "employee"] as const) {
      await expect(request(team[role]), role).rejects.toThrow("not_allowed");
    }
    expect(await as(team.employee, "select id from payment_requests")).toEqual([]);
    expect(await as(await person(), "select id from payment_requests")).toEqual([]);
  });

  it("follows a policy only owners can set", async () => {
    await expect(policy(team.admin, 1, true)).rejects.toThrow("not_allowed");
    await policy(team.owner, 2, false);
    const id = await request(team.admin);
    await expect(decide(team.admin, id)).rejects.toThrow("own_payment");
    expect(await decide(team.owner, id)).toBe("pending");
    await expect(decide(team.owner, id)).rejects.toThrow("payment_decided");
    await policy(team.owner, 1, true);
  });

  it("ends with one refusal", async () => {
    const id = await request(team.payroll_manager);
    expect(await decide(team.admin, id, false)).toBe("rejected");
    await expect(decide(team.owner, id)).rejects.toThrow("payment_decided");
  });
});

describe("authorisation", () => {
  it("needs both an approved request and an appointed wallet", async () => {
    const id = await request(team.payroll_manager);
    // Owning the organisation is not enough to send a payment off.
    await expect(authorise(team.owner, id)).rejects.toThrow("not_allowed");
    await expect(executor(team.admin, team.admin)).rejects.toThrow("not_allowed");
    await expect(executor(team.owner, team.auditor)).rejects.toThrow("not_allowed");
    await executor(team.owner, team.payroll_manager);
    await expect(authorise(team.payroll_manager, id)).rejects.toThrow("payment_not_approved");
    expect(await decide(team.owner, id)).toBe("approved");
    await authorise(team.payroll_manager, id);
    await expect(authorise(team.payroll_manager, id)).rejects.toThrow("payment_not_approved");
    expect(
      await as(team.auditor, "select address from payment_authorisations where request_id = $1", [
        id,
      ]),
    ).toEqual([{ address: team.payroll_manager.wallet }]);
  });

  it("applies a policy that was tightened after approval", async () => {
    const id = await request(team.payroll_manager);
    expect(await decide(team.owner, id)).toBe("approved");
    await policy(team.owner, 2, true);
    await expect(authorise(team.payroll_manager, id)).rejects.toThrow("payment_not_approved");
    await policy(team.owner, 1, true);
    await authorise(team.payroll_manager, id);
  });

  it("stops when the treasury changes, the request expires or is cancelled", async () => {
    const [changed, expired, cancelled] = [
      await request(team.payroll_manager),
      await request(team.payroll_manager),
      await request(team.payroll_manager),
    ];
    for (const id of [changed, expired, cancelled]) await decide(team.owner, id);
    await db.query("update payment_requests set expires_at = now() where id = $1", [expired]);
    await expect(authorise(team.payroll_manager, expired)).rejects.toThrow("payment_expired");
    await as(team.payroll_manager, "select cancel_payment($1)", [cancelled]);
    await expect(authorise(team.payroll_manager, cancelled)).rejects.toThrow(
      "payment_not_approved",
    );
    await treasury(team.owner, newAddress());
    await expect(authorise(team.payroll_manager, changed)).rejects.toThrow("treasury_changed");
  });

  it("ignores approvals and appointments of people who have left", async () => {
    const id = await request(team.payroll_manager);
    await decide(team.admin, id);
    await as(team.owner, "select change_member_role($1, $2, 'auditor')", [acme, team.admin.id]);
    await expect(authorise(team.payroll_manager, id)).rejects.toThrow("payment_not_approved");

    const next = await request(team.payroll_manager);
    await decide(team.owner, next);
    await as(team.owner, "select change_member_role($1, $2, 'auditor')", [
      acme,
      team.payroll_manager.id,
    ]);
    await expect(authorise(team.payroll_manager, next)).rejects.toThrow("not_allowed");
  });
});
