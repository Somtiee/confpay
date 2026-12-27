import { randomUUID } from "node:crypto";
import { beforeAll, describe, expect, it } from "vitest";
import { MEMBER_ROLES, type MemberRole } from "@/features/access/roles";
import { createDatabase, migratedDatabase, type Person, runFile } from "./harness";

const { db, person, as, server, newAddress } = await createDatabase();
const team = {} as Record<MemberRole, Person>;
let acme: string;
let rival: Person;
let rivalOrg: string;

/** Shaped like what the server makes. The database never learns more than this. */
const SEALED = `v1.${"a".repeat(60)}`;

type Worker = { id: string; status: string; user_id: string | null; classification: string };

async function createOrganisation(owner: Person, name: string) {
  const [row] = await as<{ id: string }>(owner, "select create_organisation($1, 'test') as id", [
    name,
  ]);
  return row!.id;
}
async function join(who: Person, by: Person, organisation: string, role: MemberRole) {
  const [row] = await as<{ id: string }>(by, "select create_invitation($1, $2, $3) as id", [
    organisation,
    who.wallet,
    role,
  ]);
  await as(who, "select * from accept_invitation($1)", [row!.id]);
}
const hire = (by: Person, people: object[], organisation = acme) =>
  as<{ worker_id: string; invitation_id: string }>(by, "select * from invite_workers($1, $2)", [
    organisation,
    JSON.stringify(people),
  ]);
const someone = (details: object = {}) => ({
  id: randomUUID(),
  wallet: newAddress(),
  classification: "employee",
  ...details,
});
const workerOf = async (who: Person, organisation = acme) =>
  (
    await db.query<Worker>(
      "select * from workers where user_id = $1 and organisation_id = $2 order by created_at desc",
      [who.id, organisation],
    )
  ).rows[0]!;
const setStatus = (by: Person, worker: string, status: string) =>
  as(by, "select set_worker_status($1, $2)", [worker, status]);
const setPay = (by: Person, worker: string) =>
  as(by, "select set_compensation($1, $2, 'month', null)", [worker, SEALED]);
const openPay = (by: Person, worker: string) =>
  as<{ sealed_amount: string }>(by, "select * from open_compensation($1)", [worker]);
const setting = (by: Person, name: string, on: boolean, organisation = acme) =>
  as(by, "select change_organisation_setting($1, $2, $3)", [organisation, name, on]);
async function choosePayWallet(who: Person, address = who.wallet) {
  const [wallet] = await as<{ id: string }>(who, "select id from wallets where address = $1", [
    address,
  ]);
  await as(who, "select set_payout_wallet($1)", [wallet!.id]);
}
const payable = async (who: Person, address = who.wallet) =>
  (
    await db.query<{ ok: boolean }>("select private.is_payout_wallet($1, $2, $3) as ok", [
      acme,
      who.id,
      address,
    ])
  ).rows[0]!.ok;
/** What the list says, which has to agree with what the payment functions decide. */
const payState = async (who: Person) =>
  (
    await as<{ state: string }>(
      team.auditor,
      "select pay_state(w) as state from workers w where user_id = $1 order by created_at desc",
      [who.id],
    )
  )[0]!.state;
const news = async (who: Person) =>
  (await as<{ kind: string }>(who, "select kind from notifications order by id desc")).map(
    ({ kind }) => kind,
  );

type File = {
  by: Person;
  worker?: string | null;
  kind?: string;
  document?: string;
  shared?: boolean;
};
async function file({ by, worker = null, kind = "contract", document, shared = false }: File) {
  const id = document ?? randomUUID();
  const version = randomUUID();
  await server(
    "select record_document($1, $2, $3, $4, $5, 'Papers', $6, $7, 'papers.pdf', 'application/pdf', 900)",
    [by.id, acme, worker, id, kind, shared, version],
  );
  return { id, version };
}
const open = (by: Person, version: string) => as(by, "select * from open_document($1)", [version]);
const documentsOf = (who: Person) => as<{ id: string }>(who, "select id from documents");

beforeAll(async () => {
  team.owner = await person("Olu");
  acme = await createOrganisation(team.owner, "Acme");
  for (const role of MEMBER_ROLES) {
    if (role === "owner") continue;
    team[role] = await person(role);
    await join(team[role], team.owner, acme, role);
  }
  rival = await person("Rival");
  rivalOrg = await createOrganisation(rival, "Rival Ltd");
});

describe("employment records", () => {
  it("come into being with the invitation and get their person when it is accepted", async () => {
    const newcomer = await person("Newcomer");
    const [made] = await hire(team.payroll_manager, [
      someone({ wallet: newcomer.wallet, full_name: "Nia", department: "Design" }),
    ]);
    const before = await db.query<Worker>("select * from workers where id = $1", [made!.worker_id]);
    expect(before.rows[0]).toMatchObject({ status: "invited", user_id: null });

    await expect(
      as(await person(), "select * from accept_invitation($1)", [made!.invitation_id]),
    ).rejects.toThrow("invitation_wrong_wallet");
    await as(newcomer, "select * from accept_invitation($1)", [made!.invitation_id]);
    expect(await workerOf(newcomer)).toMatchObject({
      id: made!.worker_id,
      status: "active",
      department: "Design",
    });
    expect(await news(team.payroll_manager)).toContain("people.joined");
  });

  it("are for the employer side of their own organisation", async () => {
    for (const role of ["owner", "admin", "payroll_manager", "auditor"] as const) {
      expect((await as(team[role], "select id from workers")).length).toBeGreaterThan(1);
    }
    for (const who of [team.employee, team.contractor, rival]) {
      expect(await as(who, "select id from workers")).toEqual([]);
    }
    await expect(as(null, "select id from workers")).rejects.toThrow(/permission denied/);
  });

  it("show a person their own, without what is the employer's business", async () => {
    const mine = await as<Record<string, unknown>>(team.employee, "select * from my_employment()");
    expect(mine).toHaveLength(1);
    expect(mine[0]).toMatchObject({ organisation_id: acme, status: "active" });
    expect(Object.keys(mine[0]!).join()).not.toMatch(/amount|treasury|eligible|created_by/);
    expect(await as(team.owner, "select * from my_employment()")).toEqual([]);
  });

  it("are edited by those who run the workforce and nobody else", async () => {
    const { id } = await workerOf(team.employee);
    const rename = (who: Person) =>
      as(who, "update workers set job_title = 'Engineer' where id = $1 returning id", [id]);
    for (const role of ["owner", "admin", "payroll_manager"] as const) {
      expect(await rename(team[role])).toHaveLength(1);
    }
    for (const who of [team.auditor, team.employee, team.contractor, rival]) {
      expect(await rename(who)).toEqual([]);
    }
    for (const column of ["status", "user_id", "organisation_id", "approved_payout_address"]) {
      await expect(
        as(team.owner, `update workers set ${column} = ${column} where id = $1`, [id]),
      ).rejects.toThrow(/permission denied/);
    }
    await expect(as(team.owner, "delete from workers")).rejects.toThrow(/permission denied/);
    await expect(
      as(team.owner, "insert into workers (organisation_id) values ($1)", [acme]),
    ).rejects.toThrow(/permission denied/);
  });

  it("cannot be changed by the person they are about, unless they own the organisation", async () => {
    const both = await person("Both");
    await join(both, team.owner, acme, "payroll_manager");
    await join(both, team.owner, acme, "employee");
    const { id } = await workerOf(both);
    expect(
      await as(both, "update workers set payroll_eligible = false where id = $1 returning id", [
        id,
      ]),
    ).toEqual([]);
    await expect(setPay(both, id)).rejects.toThrow("pay_not_allowed");
    await expect(setStatus(both, id, "suspended")).rejects.toThrow("not_allowed");
    await setPay(team.owner, id);
  });

  it("keep one spelling of a department and one person per staff number", async () => {
    const [first, second] = await hire(team.owner, [
      someone({ department: "Operations", staff_number: "A-1" }),
      someone({ department: " operations " }),
    ]);
    const { rows } = await db.query<{ department: string }>(
      "select distinct department from workers where id in ($1, $2)",
      [first!.worker_id, second!.worker_id],
    );
    expect(rows).toEqual([{ department: "Operations" }]);
    await expect(hire(team.owner, [someone({ staff_number: "a-1" })])).rejects.toThrow(
      "workers_one_per_staff_number",
    );
  });

  it("can be searched by name and by what stops someone being paid, by the employer side only", async () => {
    const find = (who: Person) =>
      as<{ name: string; state: string }>(
        who,
        "select worker_name(w) as name, pay_state(w) as state from workers w where worker_name(w) ilike '%newcom%'",
      );
    expect(await find(team.auditor)).toEqual([{ name: "Newcomer", state: "no_wallet" }]);
    expect(await find(team.employee)).toEqual([]);

    // Handing the function a row of one's own making finds out nothing about anyone.
    const [made] = await as<{ name: string }>(
      rival,
      "select worker_name(jsonb_populate_record(null::workers, $1)) as name",
      [JSON.stringify({ user_id: team.owner.id })],
    );
    expect(made!.name).toBe("Someone");

    const count = async (who: Person) =>
      (await as<{ people: number }>(who, "select people from workforce_summary($1)", [acme]))
        .length;
    expect(await count(team.payroll_manager)).toBeGreaterThan(0);
    expect(await count(rival)).toBe(0);
    expect(await count(team.contractor)).toBe(0);
  });

  it("say in the log which details changed, and not what they are", async () => {
    const { id } = await workerOf(team.contractor);
    await as(team.admin, "update workers set job_title = 'Secret project lead' where id = $1", [
      id,
    ]);
    const [entry] = await as<{ action: string; details: { fields: string } }>(
      team.auditor,
      "select action, details from audit_log order by id desc limit 1",
    );
    expect(entry).toMatchObject({ action: "worker.updated", details: { fields: "job title" } });
    expect(JSON.stringify(entry)).not.toContain("Secret");
  });
});

describe("importing people", () => {
  it("adds all of them or none", async () => {
    const count = async () =>
      (await db.query<{ n: number }>("select count(*)::int as n from workers")).rows[0]!.n;
    const before = await count();
    const taken = someone();
    await expect(
      hire(team.owner, [someone(), taken, someone({ wallet: taken.wallet })]),
    ).rejects.toThrow("worker_exists");
    await expect(
      hire(team.owner, [someone(), someone({ wallet: team.employee.wallet })]),
    ).rejects.toThrow("worker_exists");
    await expect(hire(team.owner, [someone(), someone({ wallet: "0x12" })])).rejects.toThrow();
    await expect(hire(team.owner, [someone({ classification: "owner" })])).rejects.toThrow();
    expect(await count()).toBe(before);
    expect(await hire(team.payroll_manager, [someone(), someone()])).toHaveLength(2);
    expect(await count()).toBe(before + 2);
  });

  it("is refused to everyone else, and for more than 500", async () => {
    for (const who of [team.auditor, team.employee, rival]) {
      await expect(hire(who, [someone()])).rejects.toThrow("not_allowed");
    }
    await expect(as(null, "select * from invite_workers($1, '[]')", [acme])).rejects.toThrow(
      /permission denied/,
    );
    await expect(hire(team.owner, [])).rejects.toThrow("too_many_people");
    await expect(
      hire(
        team.owner,
        Array.from({ length: 501 }, () => someone()),
      ),
    ).rejects.toThrow("too_many_people");
  });

  it("takes pay only from someone who may read it", async () => {
    const paid = someone({ pay: { sealed: SEALED, unit: "month" } });
    await expect(hire(team.admin, [paid])).rejects.toThrow("pay_not_allowed");
    const [made] = await hire(team.payroll_manager, [paid]);
    expect(await openPay(team.owner, made!.worker_id)).toHaveLength(1);
  });

  it("can be undone for someone who has not joined, invitation included", async () => {
    const [made] = await hire(team.owner, [someone()]);
    await expect(as(team.auditor, "select delete_worker($1)", [made!.worker_id])).rejects.toThrow(
      "not_allowed",
    );
    await as(team.payroll_manager, "select delete_worker($1)", [made!.worker_id]);
    const [invitation] = await as<{ problem: string }>(
      null,
      "select problem from preview_invitation($1)",
      [made!.invitation_id],
    );
    expect(invitation!.problem).toBe("invitation_invalid");
    await expect(
      as(team.owner, "select delete_worker($1)", [(await workerOf(team.employee)).id]),
    ).rejects.toThrow("not_allowed");
  });
});

describe("agreed pay", () => {
  it("is stored only as ciphertext, and only by those who may read it", async () => {
    const { id } = await workerOf(team.employee);
    await expect(
      as(team.owner, "select set_compensation($1, '5000', 'month', null)", [id]),
    ).rejects.toThrow(/violates check constraint/);
    await setPay(team.owner, id);
    await setPay(team.payroll_manager, id);
    for (const who of [team.admin, team.auditor, team.employee, rival]) {
      await expect(setPay(who, id)).rejects.toThrow("pay_not_allowed");
      await expect(openPay(who, id)).rejects.toThrow("not_allowed");
      expect(await as(who, "select id from compensation")).toEqual([]);
    }
    expect(await openPay(team.payroll_manager, id)).toHaveLength(2);
  });

  it("does not give the ciphertext to a plain query, whoever asks", async () => {
    await expect(as(team.owner, "select sealed_amount from compensation")).rejects.toThrow(
      /permission denied/,
    );
    await expect(as(team.owner, "delete from compensation")).rejects.toThrow(/permission denied/);
  });

  it("opens to administrators and auditors only when an owner says so", async () => {
    const { id } = await workerOf(team.employee);
    await expect(setting(team.admin, "admins_read_pay", true)).rejects.toThrow("not_allowed");
    await setting(team.owner, "admins_read_pay", true);
    await setting(team.owner, "auditors_read_pay", true);
    expect((await openPay(team.admin, id)).length).toBeGreaterThan(0);
    expect((await openPay(team.auditor, id)).length).toBeGreaterThan(0);
    // Reading is all an auditor gets.
    await expect(setPay(team.auditor, id)).rejects.toThrow("pay_not_allowed");
    await setting(team.owner, "admins_read_pay", false);
    await setting(team.owner, "auditors_read_pay", false);
    await expect(openPay(team.admin, id)).rejects.toThrow("not_allowed");
  });

  it("leaves a trace when it is opened, once an hour", async () => {
    const { id } = await workerOf(team.contractor);
    await setPay(team.owner, id);
    await openPay(team.payroll_manager, id);
    await openPay(team.payroll_manager, id);
    const entries = await as<{ actor_id: string }>(
      team.auditor,
      "select actor_id from audit_log where action = 'pay.opened' and details ->> 'worker' = $1",
      [id],
    );
    expect(entries).toEqual([{ actor_id: team.payroll_manager.id }]);
  });
});

describe("suspending, leaving and coming back", () => {
  it("stops pay at once and tells the person", async () => {
    const who = await person("Sam");
    await join(who, team.owner, acme, "employee");
    await choosePayWallet(who);
    const { id } = await workerOf(who);
    expect(await payable(who)).toBe(true);

    for (const other of [team.auditor, team.employee, rival]) {
      await expect(setStatus(other, id, "suspended")).rejects.toThrow("not_allowed");
    }
    await setStatus(team.payroll_manager, id, "suspended");
    expect(await payable(who)).toBe(false);
    expect(await payState(who)).toBe("suspended");
    expect(await news(who)).toContain("people.status");

    await setStatus(team.admin, id, "active");
    expect(await payable(who)).toBe(true);
    await as(team.admin, "update workers set payroll_eligible = false where id = $1", [id]);
    expect(await payable(who)).toBe(false);
    expect(await payState(who)).toBe("excluded");
  });

  it("ends the record with the role and starts a new one when they return", async () => {
    const who = await person("Robin");
    await join(who, team.owner, acme, "employee");
    const { id } = await workerOf(who);
    await setStatus(team.owner, id, "ended");
    // They keep reading their own records until access is removed.
    expect(await as(who, "select status from my_employment()")).toEqual([{ status: "ended" }]);
    await setStatus(team.owner, id, "active");

    await as(team.owner, "select remove_member_role($1, $2, 'employee')", [acme, who.id]);
    const { rows } = await db.query("select status, full_name from workers where id = $1", [id]);
    expect(rows).toEqual([{ status: "ended", full_name: "Robin" }]);
    await expect(setStatus(team.owner, id, "active")).rejects.toThrow("worker_left");

    await join(who, team.owner, acme, "contractor");
    expect(await workerOf(who)).toMatchObject({ status: "active", classification: "contractor" });
    expect((await workerOf(who)).id).not.toBe(id);
  });
});

describe("where money goes", () => {
  it("needs approval once an owner asks for it, by someone other than who prepares pay", async () => {
    const who = await person("Pat");
    await join(who, team.owner, acme, "employee");
    await choosePayWallet(who);
    const { id } = await workerOf(who);
    const approve = (by: Person, address = who.wallet) =>
      as(by, "select approve_payout_wallet($1, $2)", [id, address]);

    await expect(setting(team.payroll_manager, "approve_payout_wallets", true)).rejects.toThrow(
      "not_allowed",
    );
    await setting(team.owner, "approve_payout_wallets", true);
    expect(await payable(who)).toBe(false);
    expect(await payState(who)).toBe("unapproved");
    for (const by of [team.payroll_manager, team.auditor, who, rival]) {
      await expect(approve(by)).rejects.toThrow("not_allowed");
    }
    await expect(approve(team.admin, newAddress())).rejects.toThrow("payout_changed");
    await approve(team.admin);
    expect(await payable(who)).toBe(true);
    expect(await payState(who)).toBe("ready");

    // A new wallet starts over, which is the point: it is what someone who stole a session would do.
    const next = newAddress();
    await server("select link_wallet($1, $2, $3, 'externally_owned')", [who.id, who.session, next]);
    await choosePayWallet(who, next);
    expect(await payable(who, next)).toBe(false);
    expect(await news(team.payroll_manager)).toContain("people.payout_wallet");
    expect(await news(who)).toContain("security.wallet_added");
    await setting(team.owner, "approve_payout_wallets", false);
    expect(await payable(who, next)).toBe(true);
  });

  it("keeps every earlier address, and shows an employer none from before their time", async () => {
    const who = await person("Kim");
    await choosePayWallet(who);
    const next = newAddress();
    await server("select link_wallet($1, $2, $3, 'externally_owned')", [who.id, who.session, next]);
    await choosePayWallet(who, next);
    const history =
      "select address from payment_destination_history where user_id = $1 order by id";
    expect(await as(who, history, [who.id])).toEqual([{ address: who.wallet }, { address: next }]);
    expect(await as(team.owner, history, [who.id])).toEqual([]);
    await join(who, team.owner, acme, "employee");
    expect(await as(team.owner, history, [who.id])).toEqual([{ address: next }]);
    expect(await as(team.employee, history, [who.id])).toEqual([]);
  });

  it("never shows the treasury to the people who are paid", async () => {
    const treasury = newAddress();
    await server("select save_treasury_wallet($1, $2, $3, 'externally_owned')", [
      team.owner.id,
      acme,
      treasury,
    ]);
    const history = "select address from payment_destination_history where purpose = 'treasury'";
    expect(await as(team.auditor, history)).toEqual([{ address: treasury }]);
    for (const who of [team.employee, team.contractor, rival]) {
      expect(await as(who, history)).toEqual([]);
      expect(await as(who, "select * from treasury_wallets")).toEqual([]);
      expect(
        await as(who, "select * from organisation_settings where organisation_id = $1", [acme]),
      ).toEqual([]);
    }
    const { fields } = await db.query("select * from my_payments()");
    expect(fields.map(({ name }) => name).join()).not.toMatch(/payer|treasury|amount$/);
  });
});

describe("documents", () => {
  it("are for those who run the workforce, and the person once they are shared", async () => {
    const { id: worker } = await workerOf(team.employee);
    const contract = await file({ by: team.admin, worker });
    for (const by of [team.owner, team.admin, team.payroll_manager]) {
      expect(await open(by, contract.version)).toHaveLength(1);
    }
    for (const by of [team.auditor, team.employee, team.contractor, rival]) {
      await expect(open(by, contract.version)).rejects.toThrow("not_allowed");
      expect((await documentsOf(by)).map(({ id }) => id)).not.toContain(contract.id);
    }
    const share = (by: Person) => as(by, "select share_document($1, true)", [contract.id]);
    await expect(share(team.employee)).rejects.toThrow("not_allowed");
    await expect(share(team.auditor)).rejects.toThrow("not_allowed");
    await share(team.payroll_manager);
    expect(await open(team.employee, contract.version)).toHaveLength(1);
    expect(await news(team.employee)).toContain("document.shared");
    await expect(open(team.contractor, contract.version)).rejects.toThrow("not_allowed");
    // Reading it does not make it theirs to delete.
    await expect(as(team.employee, "select delete_document($1)", [contract.id])).rejects.toThrow(
      "not_allowed",
    );
  });

  it("follow the rule for pay when they say what people earn", async () => {
    const statement = await file({ by: team.owner, kind: "statement" });
    await expect(file({ by: team.admin, kind: "statement" })).rejects.toThrow("not_allowed");
    for (const by of [team.admin, team.auditor, team.employee]) {
      await expect(open(by, statement.version)).rejects.toThrow("not_allowed");
    }
    await setting(team.owner, "auditors_read_pay", true);
    expect(await open(team.auditor, statement.version)).toHaveLength(1);
    await expect(as(team.auditor, "select delete_document($1)", [statement.id])).rejects.toThrow(
      "not_allowed",
    );
    await setting(team.owner, "auditors_read_pay", false);
  });

  it("let a person add their own papers, never something in their employer's name", async () => {
    const { id: worker } = await workerOf(team.employee);
    const other = await workerOf(team.contractor);
    const mine = await file({ by: team.employee, worker, kind: "identity" });
    expect(await open(team.employee, mine.version)).toHaveLength(1);
    expect(await news(team.owner)).toContain("document.received");
    for (const kind of ["payslip", "contract", "statement"]) {
      await expect(file({ by: team.employee, worker, kind })).rejects.toThrow("not_allowed");
    }
    await expect(file({ by: team.employee, worker: other.id, kind: "other" })).rejects.toThrow(
      "not_allowed",
    );
    await expect(file({ by: rival, worker, kind: "other" })).rejects.toThrow("not_allowed");

    const theirs = await file({ by: team.owner, worker, kind: "tax", shared: true });
    await expect(
      file({ by: team.employee, worker, kind: "tax", document: theirs.id }),
    ).rejects.toThrow("not_allowed");
    expect(await as(team.employee, "select * from delete_document($1)", [mine.id])).toHaveLength(1);
  });

  it("keep their versions, and stay with the record they were filed under", async () => {
    const { id: worker } = await workerOf(team.employee);
    const { id: other } = await workerOf(team.contractor);
    const { id } = await file({ by: team.owner, worker });
    await file({ by: team.payroll_manager, worker, document: id });
    expect(
      await as(
        team.admin,
        "select version from document_versions where document_id = $1 order by 1",
        [id],
      ),
    ).toEqual([{ version: 1 }, { version: 2 }]);
    await expect(file({ by: team.owner, worker: other, document: id })).rejects.toThrow(
      "not_allowed",
    );
    expect(await as(team.owner, "select * from delete_document($1)", [id])).toHaveLength(2);
  });

  it("close with the person's access", async () => {
    const who = await person("Leaving");
    await join(who, team.owner, acme, "employee");
    const { version } = await file({
      by: team.owner,
      worker: (await workerOf(who)).id,
      shared: true,
    });
    expect(await open(who, version)).toHaveLength(1);
    await as(team.owner, "select remove_member_role($1, $2, 'employee')", [acme, who.id]);
    await expect(open(who, version)).rejects.toThrow("not_allowed");
  });

  it("are recorded by the server alone", async () => {
    await expect(
      as(
        team.owner,
        "select record_document($1, $2, null, $3, 'other', 'x', false, $4, 'x.pdf', 'application/pdf', 1)",
        [team.owner.id, acme, randomUUID(), randomUUID()],
      ),
    ).rejects.toThrow(/permission denied/);
    await expect(as(team.owner, "delete from documents")).rejects.toThrow(/permission denied/);
  });
});

describe("notifications and settings", () => {
  it("are one person's own", async () => {
    await as(team.employee, "insert into user_settings (user_id, theme) values ($1, 'dark')", [
      team.employee.id,
    ]);
    await expect(
      as(team.owner, "insert into user_settings (user_id) values ($1)", [team.contractor.id]),
    ).rejects.toThrow(/row-level security/);
    expect(await as(team.owner, "select * from user_settings")).toEqual([]);
    expect(
      await as(
        team.owner,
        "update notifications set read_at = now() where user_id = $1 returning id",
        [team.employee.id],
      ),
    ).toEqual([]);
    await expect(
      as(team.owner, "insert into notifications (user_id, kind) values ($1, 'x')", [team.owner.id]),
    ).rejects.toThrow(/permission denied/);
  });

  it("respect what someone turned off, except about their account's security", async () => {
    const who = await person("Quiet");
    await join(who, team.owner, acme, "employee");
    await as(
      who,
      "insert into user_settings (user_id, app_people, app_documents) values ($1, false, false)",
      [who.id],
    );
    const { id } = await workerOf(who);
    await setStatus(team.owner, id, "suspended");
    await file({ by: team.owner, worker: id, shared: true });
    await server("select link_wallet($1, $2, $3, 'externally_owned')", [
      who.id,
      who.session,
      newAddress(),
    ]);
    expect(await news(who)).toEqual(["security.wallet_added", "people.welcome"]);
  });

  it("let someone choose how long a sign-in lasts and end one of their own", async () => {
    const who = await person();
    await as(who, "insert into user_settings (user_id, session_hours) values ($1, 1)", [who.id]);
    const session = randomUUID();
    await server("select start_wallet_session($1, $2, $3)", [session, who.id, who.wallet]);
    const hours = "extract(epoch from expires_at - signed_in_at) / 3600";
    expect(
      await as(who, `select (${hours})::int as hours from wallet_sessions order by 1`),
    ).toEqual([{ hours: 1 }, { hours: 24 }]);

    await as(rival, "select end_wallet_session($1)", [session]);
    const other = { id: who.id, session };
    expect(await as(other, "select id from profiles")).toHaveLength(1);
    await as(who, "select end_wallet_session($1)", [session]);
    expect(await as(other, "select id from profiles")).toEqual([]);
  });

  it("tell approvers about a payment without saying how much", async () => {
    await choosePayWallet(team.employee);
    await as(team.payroll_manager, "select request_payment($1, 'January', $2, $3, $4)", [
      acme,
      `0x${"1".repeat(64)}`,
      `0x${"2".repeat(64)}`,
      JSON.stringify([
        { recipient: team.employee.id, address: team.employee.wallet, amount: "7654321" },
      ]),
    ]);
    expect(await news(team.owner)).toContain("payment.requested");
    expect(await news(team.auditor)).not.toContain("payment.requested");
    const everything = await db.query("select details from notifications");
    expect(JSON.stringify(everything.rows)).not.toContain("7654321");
  });
});

it("holds nothing of one organisation open to another", async () => {
  for (const [table, column] of [
    ["workers", "organisation_id"],
    ["documents", "organisation_id"],
    ["organisation_settings", "organisation_id"],
    ["payment_destination_history", "organisation_id"],
    ["notifications", "organisation_id"],
  ]) {
    expect(await as(rival, `select 1 from ${table} where ${column} = $1`, [acme])).toEqual([]);
  }
  await expect(setting(rival, "notify_approvers", false)).rejects.toThrow("not_allowed");
  await setting(rival, "notify_approvers", false, rivalOrg);
});

describe("the upgrade", () => {
  const MIGRATION = "20261229000000_workforce.sql";

  it("gives everyone who was already here or invited a record, and can be undone", async () => {
    const old = await migratedDatabase(MIGRATION);
    const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
    const address = (n: number) => `0x${String(n).padStart(40, "0")}`;
    await old.exec(`
      insert into auth.users values ('${id(1)}', 'a@wallet.invalid', now()), ('${id(2)}', 'b@wallet.invalid', now());
      insert into organisations (id, name) values ('${id(9)}', 'Before');
      insert into payment_policies (organisation_id) values ('${id(9)}');
      insert into organisation_members (organisation_id, user_id, wallet_address) values
        ('${id(9)}', '${id(1)}', null), ('${id(9)}', '${id(2)}', '${address(2)}');
      insert into member_roles (organisation_id, user_id, role) values
        ('${id(9)}', '${id(1)}', 'owner'), ('${id(9)}', '${id(2)}', 'contractor');
      insert into wallets (user_id, address, kind, verified_at) values ('${id(2)}', '${address(2)}', 'externally_owned', now());
      insert into personal_wallets (user_id, address) values ('${id(2)}', '${address(2)}');
      insert into invitations (organisation_id, wallet_address, role) values
        ('${id(9)}', '${address(3)}', 'employee'), ('${id(9)}', '${address(4)}', 'auditor');
    `);
    await runFile(old, `migrations/${MIGRATION}`);
    const workers = await old.query(
      "select status, classification, user_id from workers order by 1",
    );
    expect(workers.rows).toEqual([
      { status: "active", classification: "contractor", user_id: id(2) },
      { status: "invited", classification: "employee", user_id: null },
    ]);
    const { rows } = await old.query<{ ok: boolean }>(
      "select private.is_payout_wallet($1, $2, $3) as ok",
      [id(9), id(2), address(2)],
    );
    expect(rows).toEqual([{ ok: true }]);
    const linked = await old.query("select role from invitations where worker_id is not null");
    expect(linked.rows).toEqual([{ role: "employee" }]);

    await runFile(old, `rollback/${MIGRATION}`);
    expect((await old.query("select 1 from member_roles")).rows).toHaveLength(2);
    await runFile(old, `migrations/${MIGRATION}`);
  });
});
