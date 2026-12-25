import { beforeAll, describe, expect, it } from "vitest";
import { assignableRoles, MEMBER_ROLES, type MemberRole } from "@/features/access/roles";
import { createDatabase } from "./harness";

type Person = { id: string; email: string };

const { db, person, as } = await createDatabase();
const team = {} as Record<MemberRole, Person>;
let acme: string;
let rival: Person;
let rivalOrg: string;

async function createOrganisation(owner: Person, name: string) {
  const [row] = await as<{ id: string }>(owner, "select create_organisation($1) as id", [name]);
  return row!.id;
}

async function invite(from: Person, organisation: string, email: string, role: MemberRole) {
  const [row] = await as<{ token: string }>(from, "select create_invitation($1, $2, $3) as token", [
    organisation,
    email,
    role,
  ]);
  return row!.token;
}

const accept = (who: Person, token: string) =>
  as(who, "select * from accept_invitation($1)", [token]);

const problemWith = async (token: string) =>
  (await as<{ problem: string | null }>(null, "select * from preview_invitation($1)", [token]))[0]!
    .problem;

const changeRole = (by: Person, target: Person, role: MemberRole) =>
  as(by, "select change_member_role($1, $2, $3)", [acme, target.id, role]);

const remove = (by: Person, target: Person, workspace: string) =>
  as(by, "select remove_member_role($1, $2, $3)", [acme, target.id, workspace]);

const rolesOf = async (target: Person, organisation = acme) =>
  (
    await db.query<{ role: MemberRole }>(
      "select role from member_roles where user_id = $1 and organisation_id = $2 order by role",
      [target.id, organisation],
    )
  ).rows.map(({ role }) => role);

beforeAll(async () => {
  team.owner = await person("Olu");
  acme = await createOrganisation(team.owner, "Acme");
  for (const role of MEMBER_ROLES) {
    if (role === "owner") continue;
    team[role] = await person(role);
    await accept(team[role], await invite(team.owner, acme, team[role].email, role));
  }
  rival = await person("Rival");
  rivalOrg = await createOrganisation(rival, "Rival Ltd");
});

describe("registration", () => {
  it("gives a new account a profile and no role anywhere", async () => {
    const newcomer = await person("Newcomer");
    expect(await as(newcomer, "select full_name from profiles")).toEqual([
      { full_name: "Newcomer" },
    ]);
    expect(await as(newcomer, "select * from member_roles")).toEqual([]);
    expect(await as(newcomer, "select * from organisations")).toEqual([]);
  });

  it("makes whoever creates an organisation its owner", async () => {
    expect(await rolesOf(team.owner)).toEqual(["owner"]);
  });

  it("asks for a verified address before an organisation can be created", async () => {
    const unverified = await person("Unverified", { verified: false });
    await expect(createOrganisation(unverified, "Ghost")).rejects.toThrow("email_not_verified");
  });

  it("gives anonymous visitors nothing", async () => {
    for (const table of ["organisations", "profiles", "member_roles", "invitations", "audit_log"]) {
      await expect(as(null, `select * from ${table}`)).rejects.toThrow(/permission denied/);
    }
    await expect(as(null, "select create_organisation('Nope')")).rejects.toThrow(
      /permission denied/,
    );
  });
});

describe("organisation isolation", () => {
  it("shows an outsider nothing of another organisation", async () => {
    for (const table of [
      "organisations where id = $1",
      "organisation_members where organisation_id = $1",
      "member_roles where organisation_id = $1",
      "payroll_settings where organisation_id = $1",
      "organisation_wallets where organisation_id = $1",
      "audit_log where organisation_id = $1",
    ]) {
      expect(await as(rival, `select 1 from ${table}`, [acme])).toEqual([]);
    }
    expect(
      await as(rival, "select id from invitations where organisation_id = $1", [acme]),
    ).toEqual([]);
    expect(await as(rival, "select id from profiles")).toEqual([{ id: rival.id }]);
  });

  it("stops an owner acting on another organisation", async () => {
    await expect(invite(rival, acme, "x@example.com", "employee")).rejects.toThrow("not_allowed");
    await expect(changeRole(rival, team.admin, "auditor")).rejects.toThrow("not_allowed");
    await expect(remove(rival, team.employee, "employee")).rejects.toThrow("not_allowed");
    expect(
      await as(rival, "update organisations set name = 'Taken' where id = $1 returning id", [acme]),
    ).toEqual([]);
    await expect(
      as(rival, "insert into organisation_wallets values ($1, $2)", [acme, `0x${"a".repeat(40)}`]),
    ).rejects.toThrow(/row-level security/);
  });

  it("lets one person hold different roles in different organisations", async () => {
    const both = await person("Both");
    await accept(both, await invite(team.owner, acme, both.email, "auditor"));
    await accept(both, await invite(team.owner, acme, both.email, "contractor"));
    await accept(both, await invite(rival, rivalOrg, both.email, "employee"));
    expect(await rolesOf(both)).toEqual(["auditor", "contractor"]);
    expect(await rolesOf(both, rivalOrg)).toEqual(["employee"]);
    // Auditing Acme says nothing about colleagues at Rival.
    expect(
      await as(both, "select user_id from member_roles where organisation_id = $1", [rivalOrg]),
    ).toEqual([{ user_id: both.id }]);
  });
});

describe("the employee side", () => {
  it.each(["employee", "contractor"] as const)("shows a %s only themselves", async (role) => {
    const me = team[role];
    expect(await as(me, "select id from profiles")).toEqual([{ id: me.id }]);
    expect(await as(me, "select user_id from organisation_members")).toEqual([{ user_id: me.id }]);
    expect(await as(me, "select role from member_roles")).toEqual([{ role }]);
    for (const table of ["payroll_settings", "organisation_wallets", "audit_log"]) {
      expect(await as(me, `select * from ${table}`)).toEqual([]);
    }
    expect(await as(me, "select id from invitations")).toEqual([]);
  });

  it("keeps wallets between their owner and the employer", async () => {
    const save = "insert into personal_wallets (user_id, address) values ($1, $2)";
    await as(team.employee, save, [team.employee.id, `0x${"1".repeat(40)}`]);
    const read = "select user_id from personal_wallets where user_id = $1";
    expect(await as(team.contractor, read, [team.employee.id])).toEqual([]);
    expect(await as(rival, read, [team.employee.id])).toEqual([]);
    expect(await as(team.payroll_manager, read, [team.employee.id])).toHaveLength(1);
    await expect(as(team.contractor, save, [team.admin.id, `0x${"2".repeat(40)}`])).rejects.toThrow(
      /row-level security/,
    );
    // Not even an owner may redirect someone's pay.
    expect(
      await as(team.owner, "update personal_wallets set address = $1 returning user_id", [
        `0x${"3".repeat(40)}`,
      ]),
    ).toEqual([]);
  });
});

describe("privilege escalation", () => {
  it("matches the roles the interface offers", async () => {
    for (const granter of MEMBER_ROLES) {
      const allowed: MemberRole[] = [];
      for (const role of MEMBER_ROLES) {
        const { rows } = await db.query<{ ok: boolean }>(
          "select private.may_grant($1, $2, $3) as ok",
          [team[granter].id, acme, role],
        );
        if (rows[0]!.ok) allowed.push(role);
      }
      expect(allowed, granter).toEqual(assignableRoles(granter));
    }
  });

  it("offers no way around the functions", async () => {
    for (const attempt of [
      "update member_roles set role = 'owner'",
      `insert into member_roles (organisation_id, user_id, role) values ('${acme}', '${rival.id}', 'owner')`,
      `insert into organisation_members values ('${acme}', '${rival.id}')`,
      "delete from member_roles",
      "update invitations set role = 'owner'",
      "select token_hash from invitations",
      "delete from audit_log",
      "insert into audit_log (organisation_id, action) values (gen_random_uuid(), 'fake')",
      "select private.hash_token('x')",
    ]) {
      await expect(as(team.admin, attempt), attempt).rejects.toThrow(/permission denied/);
    }
  });

  it("stops an administrator promoting themselves or touching an owner", async () => {
    await expect(changeRole(team.admin, team.admin, "owner")).rejects.toThrow("not_allowed");
    await expect(changeRole(team.admin, team.owner, "auditor")).rejects.toThrow("not_allowed");
    await expect(changeRole(team.admin, team.auditor, "admin")).rejects.toThrow("not_allowed");
    await expect(remove(team.admin, team.owner, "employer")).rejects.toThrow("not_allowed");
    await expect(invite(team.admin, acme, "x@example.com", "admin")).rejects.toThrow("not_allowed");
  });

  it("does not let an invitation for the same address be replaced from below", async () => {
    await invite(team.owner, acme, "vip@example.com", "admin");
    await expect(invite(team.admin, acme, "vip@example.com", "auditor")).rejects.toThrow(
      "not_allowed",
    );
  });

  it("keeps auditors read-only", async () => {
    expect(await as(team.auditor, "select 1 from member_roles")).not.toEqual([]);
    expect(await as(team.auditor, "select 1 from audit_log")).not.toEqual([]);
    await expect(invite(team.auditor, acme, "x@example.com", "employee")).rejects.toThrow(
      "not_allowed",
    );
    expect(
      await as(team.auditor, "update organisations set name = 'Changed' returning id"),
    ).toEqual([]);
  });

  it("lets owners and admins edit the organisation and nobody else", async () => {
    const edit = "update organisations set industry = 'Design' where id = $1 returning id";
    for (const role of MEMBER_ROLES) {
      const expected = role === "owner" || role === "admin" ? 1 : 0;
      expect(await as(team[role], edit, [acme]), role).toHaveLength(expected);
    }
  });

  it("never leaves an organisation without an owner", async () => {
    await expect(changeRole(team.owner, team.owner, "admin")).rejects.toThrow("last_owner");
    await expect(remove(team.owner, team.owner, "employer")).rejects.toThrow("last_owner");
  });
});

describe("invitations", () => {
  it("stores only a hash of the token", async () => {
    const token = await invite(team.owner, acme, "hash@example.com", "employee");
    expect(token).toMatch(/^[0-9a-f]{64}$/);
    const { rows } = await db.query("select * from invitations where email = 'hash@example.com'");
    expect(JSON.stringify(rows)).not.toContain(token);
  });

  it("works once", async () => {
    const first = await person("Once");
    const token = await invite(team.payroll_manager, acme, first.email, "employee");
    expect(await accept(first, token)).toEqual([{ organisation_id: acme, workspace: "employee" }]);
    await expect(accept(first, token)).rejects.toThrow("invitation_used");
    expect(await problemWith(token)).toBe("invitation_used");
  });

  it("only opens for the invited, verified address", async () => {
    const token = await invite(team.owner, acme, "slow@example.com", "admin");
    await expect(accept(rival, token)).rejects.toThrow("invitation_wrong_account");
    await expect(accept(await person("Slow", { verified: false }), token)).rejects.toThrow(
      "invitation_wrong_account",
    );
    expect(await rolesOf(rival)).toEqual([]);
  });

  it("expires", async () => {
    const late = await person("Late");
    const token = await invite(team.owner, acme, late.email, "employee");
    await db.query("update invitations set expires_at = now() where email = $1", [late.email]);
    await expect(accept(late, token)).rejects.toThrow("invitation_expired");
    expect(await as(null, "select * from preview_invitation($1)", [token])).toEqual([
      { problem: "invitation_expired", organisation_name: null, email: null, role: null },
    ]);
  });

  it("stops working when revoked or replaced", async () => {
    const again = await person("Again");
    const first = await invite(team.owner, acme, again.email, "employee");
    const second = await invite(team.owner, acme, again.email, "contractor");
    await expect(accept(again, first)).rejects.toThrow("invitation_invalid");
    const [row] = await as<{ id: string }>(
      team.owner,
      "select id from invitations where email = $1 and revoked_at is null",
      [again.email],
    );
    await expect(as(team.auditor, "select revoke_invitation($1)", [row!.id])).rejects.toThrow(
      "not_allowed",
    );
    await as(team.owner, "select revoke_invitation($1)", [row!.id]);
    await expect(accept(again, second)).rejects.toThrow("invitation_invalid");
  });

  it("stops working when its sender loses the right to send it", async () => {
    const sender = await person("Sender");
    await accept(sender, await invite(team.owner, acme, sender.email, "admin"));
    const invitee = await person("Invitee");
    const token = await invite(sender, acme, invitee.email, "auditor");
    await remove(team.owner, sender, "employer");
    await expect(accept(invitee, token)).rejects.toThrow("invitation_invalid");
  });

  it("does not change the role of someone who already belongs", async () => {
    await expect(invite(team.owner, acme, team.admin.email, "auditor")).rejects.toThrow(
      "already_member",
    );
  });
});

describe("changes to access", () => {
  it("removes access at once and records who did what", async () => {
    const leaver = await person("Leaver");
    await accept(leaver, await invite(team.owner, acme, leaver.email, "auditor"));
    await changeRole(team.owner, leaver, "payroll_manager");
    expect(await as(leaver, "select name from organisations")).toHaveLength(1);
    await remove(team.owner, leaver, "employer");
    expect(await as(leaver, "select name from organisations")).toEqual([]);
    expect(await as(team.owner, "select id from profiles where id = $1", [leaver.id])).toEqual([]);

    expect(
      await as(
        team.auditor,
        "select action, actor_id, details from audit_log where subject_id = $1 order by id",
        [leaver.id],
      ),
    ).toEqual([
      { action: "role.granted", actor_id: leaver.id, details: { to: "auditor" } },
      {
        action: "invitation.accepted",
        actor_id: leaver.id,
        details: { email: leaver.email, role: "auditor" },
      },
      {
        action: "role.changed",
        actor_id: team.owner.id,
        details: { from: "auditor", to: "payroll_manager" },
      },
      { action: "role.removed", actor_id: team.owner.id, details: { from: "payroll_manager" } },
    ]);
  });

  it("records a changed payout address in every organisation that pays it", async () => {
    await as(team.contractor, "insert into personal_wallets values ($1, $2)", [
      team.contractor.id,
      `0x${"4".repeat(40)}`,
    ]);
    expect(
      await as(team.owner, "select 1 from audit_log where action = $1 and subject_id = $2", [
        "personal_wallet.changed",
        team.contractor.id,
      ]),
    ).toHaveLength(1);
  });
});
