import { randomBytes, randomUUID } from "node:crypto";
import { beforeAll, describe, expect, it } from "vitest";
import type { MemberRole } from "@/features/access/roles";
import { createDatabase, migratedDatabase, type Person, runFile } from "./harness";

const { db, person, as, server, newAddress } = await createDatabase();
const TEAM = ["admin", "payroll_manager", "auditor", "employee", "contractor"] as const;
const team = {} as Record<MemberRole, Person>;
let acme: string;
let rival: Person;

const hex = () => `0x${randomBytes(32).toString("hex")}`;
/** Shaped like what the server makes. The database never learns more than this. */
const sealed = (mark = "a") => `v1.${mark.repeat(60)}`;
const day = (offset: number) =>
  new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);

const workerOf = async (who: Person) =>
  (await db.query<{ id: string }>("select id from workers where user_id = $1", [who.id])).rows[0]!
    .id;
const choosePayWallet = (who: Person) =>
  as(who, "select set_payout_wallet((select id from wallets where address = $1))", [who.wallet]);
async function join(who: Person, role: MemberRole) {
  const [row] = await as<{ id: string }>(team.owner, "select create_invitation($1, $2, $3) as id", [
    acme,
    who.wallet,
    role,
  ]);
  await as(who, "select * from accept_invitation($1)", [row!.id]);
}
const setting = (name: string, on: boolean) =>
  as(team.owner, "select change_organisation_setting($1, $2, $3)", [acme, name, on]);
const news = async (who: Person) =>
  (await as<{ kind: string }>(who, "select kind from notifications order by id desc")).map(
    ({ kind }) => kind,
  );

type PlanInput = {
  by?: Person;
  id?: string | null;
  name?: string;
  rule?: object;
  members?: { worker: string; sealed?: string | null }[];
  approvals?: number;
  separate?: boolean;
  owner?: Person;
};
async function savePlan({
  by = team.payroll_manager,
  id = null,
  name = `Plan ${randomUUID().slice(0, 8)}`,
  rule = {},
  members,
  approvals = 1,
  separate = false,
  owner = team.owner,
}: PlanInput = {}) {
  const [row] = await as<{ id: string }>(
    by,
    "select save_payroll_plan($1, $2, $3, $4, $5, $6, $7, $8) as id",
    [
      acme,
      id,
      name,
      owner.id,
      JSON.stringify({
        frequency: "weekly",
        starts_on: day(0),
        rolls: "none",
        cutoff_days: 0,
        ...rule,
      }),
      approvals,
      separate,
      JSON.stringify(
        members ?? [
          { worker: await workerOf(team.employee), sealed: sealed("e") },
          { worker: await workerOf(team.contractor), sealed: sealed("c") },
        ],
      ),
    ],
  );
  return row!.id;
}
/** What the scheduler does, at a time of our choosing. */
const tick = async (at = new Date().toISOString()) =>
  (await db.query<{ made: number }>("select private.run_payroll_schedules($1) as made", [at]))
    .rows[0]!.made;
const at = (date: string, time = "06:00") => `${date}T${time}:00Z`;

type Run = {
  id: string;
  status: string;
  version: number;
  cycle: string;
  pay: string;
  late: boolean;
  submitted_at: string | null;
};
const runsOf = async (plan: string) =>
  (
    await db.query<Run>(
      "select *, cycle_date::text as cycle, pay_date::text as pay from payroll_runs where plan_id = $1 order by cycle_date",
      [plan],
    )
  ).rows;
const run = async (id: string) =>
  (await db.query<Run>("select * from payroll_runs where id = $1", [id])).rows[0]!;
const planRow = async (id: string) =>
  (
    await db.query<{ next_cycle: string | null; next_run_at: Date | null; status: string }>(
      "select status, next_cycle::text, next_run_at from payroll_plans where id = $1",
      [id],
    )
  ).rows[0]!;
const itemsOf = async (id: string) =>
  (
    await db.query<{
      id: string;
      worker_id: string;
      sealed: string | null;
      excluded_reason: string | null;
      user_id: string;
      address: string;
    }>(
      `select i.*, w.user_id, p.address from payroll_run_items i
       left join workers w on w.id = i.worker_id left join personal_wallets p on p.user_id = w.user_id
       where run_id = $1 order by i.id`,
      [id],
    )
  ).rows;

const createRun = async (by: Person, details: Record<string, unknown> = {}) =>
  (
    await as<{ id: string }>(by, "select create_payroll_run($1, $2, $3, $4, $5, $6) as id", [
      acme,
      details.key ?? randomUUID(),
      details.kind ?? "one_time",
      details.name ?? "One time",
      details.due ?? day(3),
      details.corrects ?? null,
    ])
  )[0]!.id;
const saveItems = async (
  by: Person,
  id: string,
  items: object[],
  extra: { version?: number; due?: string; source?: object } = {},
) =>
  as(by, "select save_payroll_run($1, $2, 'One time', $3, $4, $5)", [
    id,
    extra.version ?? (await run(id)).version,
    extra.due ?? day(3),
    JSON.stringify(items),
    extra.source ? JSON.stringify(extra.source) : null,
  ]);

/** What the server does after opening the amounts: one payment for everyone still to be paid. */
async function submit(
  by: Person,
  id: string,
  changes: { version?: number; items?: object[]; amount?: string } = {},
) {
  const unpaid = (
    await db.query<{ item_id: string }>(
      "select item_id from private.run_progress($1) where state <> 'paid'",
      [id],
    )
  ).rows.map((row) => row.item_id);
  const items =
    changes.items ??
    (await itemsOf(id))
      .filter((item) => unpaid.includes(item.id))
      .map((item) => ({
        item: item.id,
        recipient: item.user_id,
        address: item.address,
        amount: changes.amount ?? "1000000",
      }));
  const [row] = await as<{ id: string }>(
    by,
    "select submit_payroll_run($1, $2, $3, $4, $5) as id",
    [id, changes.version ?? (await run(id)).version, hex(), hex(), JSON.stringify(items)],
  );
  return row!.id;
}
const requestOf = async (id: string) =>
  (
    await db.query<{ id: string; status: string; required_approvals: number; payee_count: number }>(
      `select r.* from payroll_batches b join payment_requests r on r.id = b.request_id
       where b.run_id = $1 order by b.number desc limit 1`,
      [id],
    )
  ).rows[0]!;
const decide = async (by: Person, id: string, approve = true) =>
  as(by, "select decide_payment($1, $2)", [(await requestOf(id)).id, approve]);
const authorise = async (by: Person, id: string) =>
  server("select authorise_payment($1, $2, $3, $4, '0xsigned')", [
    by.id,
    (await requestOf(id)).id,
    by.wallet,
    randomUUID(),
  ]);
const paymentItems = async (id: string) =>
  (
    await db.query<{ id: string; recipient_id: string }>(
      "select * from payment_items where request_id = $1 order by recipient_id",
      [(await requestOf(id)).id],
    )
  ).rows;
const start = async (by: Person, paymentItem: string) =>
  (
    await server<{ id: string }>("select start_transfer($1, $2, 1, $3) as id", [
      by.id,
      paymentItem,
      hex(),
    ])
  )[0]!.id;
const settle = (by: Person, transfer: string, found = true) =>
  server("select settle_transfer($1, $2, $3, $4)", [
    by.id,
    transfer,
    hex(),
    found
      ? JSON.stringify({
          encrypted_amount: hex(),
          log_index: 1,
          block_number: 5,
          confirmed_at: new Date().toISOString(),
        })
      : null,
  ]);
const check = (by: Person, transfer: string, inFull = true) =>
  server("select check_transfer($1, $2, $3)", [by.id, transfer, inFull]);
async function pay(by: Person, paymentItem: string) {
  const transfer = await start(by, paymentItem);
  await settle(by, transfer);
  await check(by, transfer);
}

/** A run of two people, submitted, approved and signed for. */
async function signedRun() {
  const id = await createRun(team.payroll_manager);
  await saveItems(team.payroll_manager, id, [
    { worker: await workerOf(team.employee), sealed: sealed() },
    { worker: await workerOf(team.contractor), sealed: sealed() },
  ]);
  await submit(team.payroll_manager, id);
  await decide(team.owner, id);
  await authorise(team.admin, id);
  return id;
}

beforeAll(async () => {
  team.owner = await person("Olu");
  [{ id: acme }] = (await as<{ id: string }>(
    team.owner,
    "select create_organisation('Acme', 'test') as id",
  )) as [{ id: string }];
  for (const role of TEAM) {
    team[role] = await person(role);
    await join(team[role], role);
  }
  await choosePayWallet(team.employee);
  await choosePayWallet(team.contractor);
  await server("select save_treasury_wallet($1, $2, $3, 'smart_contract')", [
    team.owner.id,
    acme,
    newAddress(),
  ]);
  await as(team.owner, "select set_payment_executor($1, $2, true)", [acme, team.admin.id]);
  rival = await person("Rival");
  await as(rival, "select create_organisation('Rival Ltd', 'test')");
});

describe("plans", () => {
  it("are made by those who prepare payroll and may read pay", async () => {
    for (const role of ["auditor", "employee", "contractor"] as const) {
      await expect(savePlan({ by: team[role] }), role).rejects.toThrow("not_allowed");
    }
    await expect(savePlan({ by: rival })).rejects.toThrow("not_allowed");
    // An administrator joins them once an owner lets administrators read pay.
    await expect(savePlan({ by: team.admin })).rejects.toThrow("not_allowed");
    await setting("admins_read_pay", true);
    const id = await savePlan({ by: team.admin });
    await setting("admins_read_pay", false);
    expect(await as(team.auditor, "select 1 from payroll_plans where id = $1", [id])).toHaveLength(
      1,
    );
    expect(await as(team.employee, "select 1 from payroll_plans")).toEqual([]);
    expect(await as(rival, "select 1 from payroll_plans")).toEqual([]);
  });

  it("hold amounts nobody can read from the database", async () => {
    const id = await savePlan();
    await expect(as(team.owner, "select sealed from payroll_plan_members")).rejects.toThrow(
      "permission denied",
    );
    const open = (by: Person) => as(by, "select * from open_payroll_plan($1)", [id]);
    expect(await open(team.payroll_manager)).toHaveLength(2);
    // Auditors read pay only when an owner says so.
    expect(await open(team.auditor)).toEqual([]);
    expect(await open(rival)).toEqual([]);
  });

  it("keep one name each, one supported asset, and people of the organisation only", async () => {
    await savePlan({ name: "Monthly salaries" });
    await expect(savePlan({ name: "monthly SALARIES " })).rejects.toThrow("plan_name_taken");
    await expect(savePlan({ rule: { frequency: "custom" } })).rejects.toThrow("plan_invalid");
    await expect(savePlan({ owner: team.employee })).rejects.toThrow("plan_owner_unknown");
    await expect(savePlan({ members: [{ worker: randomUUID() }] })).rejects.toThrow(
      "person_unknown",
    );
    await expect(db.query("update payroll_plans set asset = 'USDT'")).rejects.toThrow("asset");
  });

  it("do not let anyone write past the functions", async () => {
    for (const statement of [
      "update payroll_plans set next_run_at = now()",
      "update payroll_runs set status = 'completed'",
      "insert into payroll_run_events (run_id, to_status) values (gen_random_uuid(), 'completed')",
      "delete from payroll_run_items",
      "update payroll_batches set number = 9",
    ]) {
      await expect(as(team.owner, statement), statement).rejects.toThrow("permission denied");
    }
    await expect(as(team.owner, "select private.run_payroll_schedules()")).rejects.toThrow(
      "permission denied",
    );
  });
});

describe("the scheduler", () => {
  it("prepares a real run when a plan is due, tells people, and moves no money", async () => {
    const before = (await db.query("select 1 from payment_requests")).rows.length;
    await tick();
    const plan = await savePlan({ rule: { cutoff_days: 0, starts_on: day(2) } });
    expect(await tick()).toBe(0);
    expect(await tick(at(day(2)))).toBe(1);
    const [prepared] = await runsOf(plan);
    expect(prepared).toMatchObject({
      status: "review_required",
      cycle: day(2),
      submitted_at: null,
    });
    // The amounts came along unread.
    expect((await itemsOf(prepared!.id)).map((item) => item.sealed).sort()).toEqual([
      sealed("c"),
      sealed("e"),
    ]);
    expect((await news(team.owner))[0]).toBe("payroll.prepared");
    expect(await news(team.employee)).not.toContain("payroll.prepared");
    expect((await db.query("select 1 from payment_requests")).rows).toHaveLength(before);
    expect((await planRow(plan)).next_cycle).toBe(day(9));
    const [events] = (
      await db.query<{ steps: string[] }>(
        "select array_agg(to_status order by id) as steps from payroll_run_events where run_id = $1",
        [prepared!.id],
      )
    ).rows;
    expect(events!.steps).toEqual(["preparing", "review_required"]);
  });

  it("prepares a cycle once, however often and from wherever it is asked", async () => {
    const plan = await savePlan({ rule: { starts_on: day(1) } });
    await tick(at(day(1)));
    await tick(at(day(1), "06:05"));
    // Even if a second scheduler had read the plan before the first one was done with it.
    await db.query(
      "update payroll_plans set last_cycle = null, next_cycle = $1, next_run_at = $2 where id = $3",
      [day(1), at(day(1)), plan],
    );
    expect(await tick(at(day(1), "06:10"))).toBe(0);
    expect(await runsOf(plan)).toHaveLength(1);
    expect((await planRow(plan)).next_cycle).toBe(day(8));

    const [ahead] = await as<{ id: string }>(
      team.payroll_manager,
      "select prepare_next_cycle($1) as id",
      [plan],
    );
    expect((await runsOf(plan)).map(({ id }) => id)).toContain(ahead!.id);
    await tick(at(day(8)));
    expect(await runsOf(plan)).toHaveLength(2);
  });

  it("catches up on every cycle it missed and says they are late", async () => {
    const plan = await savePlan({ rule: { starts_on: day(1) } });
    await tick(at(day(16)));
    expect((await runsOf(plan)).map(({ cycle, late }) => [cycle, late])).toEqual([
      [day(1), true],
      [day(8), true],
      [day(15), true],
    ]);
    expect((await planRow(plan)).next_cycle).toBe(day(22));
  });

  it("makes up nothing for the time a plan was paused", async () => {
    const plan = await savePlan({ rule: { starts_on: day(1) } });
    const status = (to: string, by = team.payroll_manager) =>
      as(by, "select set_payroll_plan_status($1, $2)", [plan, to]);
    await expect(status("paused", team.auditor)).rejects.toThrow("not_allowed");
    await status("paused");
    expect((await planRow(plan)).next_run_at).toBeNull();
    await tick(at(day(16)));
    expect(await runsOf(plan)).toEqual([]);
    await status("active");
    // As if it had been resumed on day 16.
    await db.query("update payroll_plans set resumes_from = $1 where id = $2", [day(16), plan]);
    await db.query("select private.plan_ahead($1)", [plan]);
    expect((await planRow(plan)).next_cycle).toBe(day(22));
    await status("archived");
    await expect(status("active")).rejects.toThrow("plan_archived");
    await tick(at(day(30)));
    expect(await runsOf(plan)).toEqual([]);
  });

  it("follows a changed schedule from today, and leaves prepared runs alone", async () => {
    const plan = await savePlan({ name: "Changing", rule: { starts_on: day(-20) } });
    // Dates before the plan existed are nobody's payday.
    await tick();
    const [first] = await runsOf(plan);
    expect(first === undefined || first.pay >= day(0)).toBe(true);
    await as(team.payroll_manager, "select prepare_next_cycle($1)", [plan]);
    const prepared = await runsOf(plan);
    await savePlan({
      id: plan,
      name: "Changing",
      rule: { frequency: "custom", every: 30, every_unit: "day", starts_on: day(40) },
      members: [{ worker: await workerOf(team.employee), sealed: null }],
    });
    expect((await planRow(plan)).next_cycle).toBe(day(40));
    expect(await runsOf(plan)).toEqual(prepared);
    expect(await itemsOf(prepared.at(-1)!.id)).toHaveLength(2);
  });

  it("lists who cannot take part, with the reason, and drops those who left", async () => {
    const [idle, left] = [await person("Idle"), await person("Left")];
    for (const who of [idle, left]) await join(who, "employee");
    const [invited] = await as<{ worker_id: string }>(
      team.owner,
      "select worker_id from invite_workers($1, $2)",
      [
        acme,
        JSON.stringify([
          { id: randomUUID(), wallet: newAddress(), classification: "employee", full_name: "Ivo" },
        ]),
      ],
    );
    const plan = await savePlan({
      rule: { starts_on: day(1) },
      members: [
        { worker: await workerOf(team.employee), sealed: sealed() },
        { worker: await workerOf(idle), sealed: sealed() },
        { worker: await workerOf(left), sealed: sealed() },
        { worker: invited!.worker_id, sealed: sealed() },
      ],
    });
    await as(team.owner, "select set_worker_status($1, 'suspended')", [await workerOf(idle)]);
    await as(team.owner, "select set_worker_status($1, 'ended')", [await workerOf(left)]);
    await tick(at(day(1)));
    const items = await itemsOf((await runsOf(plan))[0]!.id);
    expect(items.map((item) => item.excluded_reason).sort()).toEqual([
      "Had not joined yet",
      "Was suspended",
      null,
    ]);
  });

  it("goes on when one plan fails, and tries it again next time", async () => {
    const [broken, fine] = [
      await savePlan({ rule: { starts_on: day(1) } }),
      await savePlan({ rule: { starts_on: day(1) } }),
    ];
    await db.exec(`create function private.trip() returns trigger language plpgsql as $$
      begin if new.plan_id = '${broken}' then raise exception 'tripped'; end if; return new; end $$;
      create trigger trip before insert on payroll_runs for each row execute function private.trip();`);
    await tick(at(day(1)));
    expect([await runsOf(broken), await runsOf(fine)].map((runs) => runs.length)).toEqual([0, 1]);
    await db.exec("drop trigger trip on payroll_runs; drop function private.trip();");
    await tick(at(day(1), "06:05"));
    expect(await runsOf(broken)).toHaveLength(1);

    await tick(at(day(1), "06:15"));
    const ran = "select payroll_scheduler_last_ran() as at";
    expect((await as<{ at: Date }>(team.auditor, ran))[0]!.at.toISOString()).toBe(
      new Date(at(day(1), "06:15")).toISOString(),
    );
  });

  it("says once that payday has come and a run is not paid", async () => {
    const id = await createRun(team.payroll_manager, { due: day(1) });
    await saveItems(
      team.payroll_manager,
      id,
      [{ worker: await workerOf(team.employee), sealed: sealed() }],
      { due: day(1) },
    );
    await submit(team.payroll_manager, id);
    const reminders = async () =>
      (
        await db.query(
          "select 1 from notifications where kind = 'payroll.due' and details ->> 'id' = $1 and user_id = $2",
          [id, team.owner.id],
        )
      ).rows.length;
    await tick();
    expect(await reminders()).toBe(0);
    await tick(at(day(1), "07:00"));
    await tick(at(day(1), "07:05"));
    expect(await reminders()).toBe(1);
  });

  it("uses the organisation's own calendar, which owners and administrators keep", async () => {
    const save = (by: Person, zone: string, holidays: object[] = []) =>
      as(by, "select save_payroll_calendar($1, $2, '{1,2,3,4,5}', $3)", [
        acme,
        zone,
        JSON.stringify(holidays),
      ]);
    await expect(save(team.payroll_manager, "UTC")).rejects.toThrow("not_allowed");
    await expect(save(team.admin, "Mars/Olympus")).rejects.toThrow("unknown_time_zone");
    const plan = await savePlan({ rule: { starts_on: day(20) } });
    const before = (await planRow(plan)).next_run_at!;
    await save(team.admin, "Africa/Lagos");
    // Midnight comes an hour earlier in Lagos.
    expect(before.getTime() - (await planRow(plan)).next_run_at!.getTime()).toBe(3_600_000);
    await save(team.admin, "UTC");
  });
});

describe("preparing a run by hand", () => {
  it("happens once for each click, and only for those who prepare payroll", async () => {
    const key = randomUUID();
    const id = await createRun(team.payroll_manager, { key });
    expect(await createRun(team.payroll_manager, { key })).toBe(id);
    expect(await run(id)).toMatchObject({ status: "draft" });
    for (const by of [team.admin, team.auditor, team.employee, rival]) {
      await expect(createRun(by)).rejects.toThrow("not_allowed");
    }
    await expect(createRun(team.owner, { kind: "regular" })).rejects.toThrow("run_invalid");
    await expect(createRun(team.owner, { due: day(-2) })).rejects.toThrow("pay_date_passed");
    expect(await as(team.employee, "select 1 from payroll_runs")).toEqual([]);
    expect(await as(rival, "select 1 from payroll_runs")).toEqual([]);
    expect(await as(rival, "select 1 from payroll_run_items")).toEqual([]);
  });

  it("does not overwrite what a colleague saved meanwhile", async () => {
    const id = await createRun(team.owner);
    const items = [{ worker: await workerOf(team.employee), sealed: sealed() }];
    await saveItems(team.owner, id, items, { version: 1 });
    await expect(saveItems(team.payroll_manager, id, items, { version: 1 })).rejects.toThrow(
      "run_changed",
    );
    await expect(submit(team.owner, id, { version: 1 })).rejects.toThrow("run_changed");
    // The same person twice would be two payments.
    await expect(saveItems(team.owner, id, [...items, ...items])).rejects.toThrow();
  });

  it("keeps where imported amounts came from", async () => {
    const id = await createRun(team.payroll_manager);
    const source = {
      file_name: "december.csv",
      file_hash: "ab".repeat(32),
      rows_read: 3,
      rows_used: 2,
    };
    await saveItems(
      team.payroll_manager,
      id,
      [{ worker: await workerOf(team.employee), sealed: sealed(), imported: true }],
      { source },
    );
    const imports = "select file_name, rows_read from payroll_imports where run_id = $1";
    expect(await as(team.auditor, imports, [id])).toEqual([
      { file_name: "december.csv", rows_read: 3 },
    ]);
    expect(await as(team.employee, imports, [id])).toEqual([]);
    expect((await itemsOf(id))[0]).toHaveProperty("import_id", expect.any(String));
  });

  it("leaves out people with a reason on record", async () => {
    const id = await createRun(team.payroll_manager);
    await saveItems(team.payroll_manager, id, [
      { worker: await workerOf(team.employee), sealed: sealed() },
      { worker: await workerOf(team.contractor), sealed: sealed(), excluded: "On unpaid leave" },
    ]);
    await submit(team.payroll_manager, id);
    expect((await requestOf(id)).payee_count).toBe(1);
    expect(
      await as(
        team.auditor,
        "select person, excluded_reason from payroll_run_items where excluded_reason is not null and run_id = $1",
        [id],
      ),
    ).toEqual([{ person: "contractor", excluded_reason: "On unpaid leave" }]);
  });
});

it("does not let someone vanish from a scheduled run without a reason", async () => {
  const plan = await savePlan({ name: "Nobody vanishes" });
  const [cycle] = await as<{ id: string }>(
    team.payroll_manager,
    "select prepare_next_cycle($1) as id",
    [plan],
  );
  const employee = { worker: await workerOf(team.employee), sealed: sealed() };
  const contractor = { worker: await workerOf(team.contractor), sealed: sealed() };
  const save = (items: object[]) => saveItems(team.payroll_manager, cycle!.id, items);
  await expect(save([employee])).rejects.toThrow("reason_missing");
  await save([employee, { ...contractor, excluded: "Contract ended" }]);
  expect((await itemsOf(cycle!.id)).filter((item) => item.excluded_reason)).toHaveLength(1);
});

describe("approval", () => {
  const ready = async (by = team.payroll_manager) => {
    const id = await createRun(by);
    await saveItems(by, id, [{ worker: await workerOf(team.employee), sealed: sealed() }]);
    return id;
  };

  it("takes exactly the people of the run, and locks it", async () => {
    const id = await ready();
    const [item] = await itemsOf(id);
    const line = { item: item!.id, recipient: item!.user_id, address: item!.address, amount: "5" };
    for (const items of [[], [line, line], [{ ...line, item: randomUUID() }]]) {
      await expect(submit(team.payroll_manager, id, { items })).rejects.toThrow("run_changed");
    }
    await expect(
      submit(team.payroll_manager, id, { items: [{ ...line, recipient: team.contractor.id }] }),
    ).rejects.toThrow("recipient_unverified");
    await expect(
      submit(team.payroll_manager, id, { items: [{ ...line, address: newAddress() }] }),
    ).rejects.toThrow("recipient_unverified");
    // Nothing of the failed attempts is left behind.
    expect(await run(id)).toMatchObject({ status: "draft", submitted_at: null });

    await submit(team.payroll_manager, id);
    expect(await run(id)).toMatchObject({ status: "review_required" });
    await expect(submit(team.owner, id)).rejects.toThrow("run_submitted");
    await expect(saveItems(team.payroll_manager, id, [])).rejects.toThrow("run_locked");
    await expect(
      db.query("update payroll_run_items set sealed = $1 where run_id = $2", [sealed("z"), id]),
    ).rejects.toThrow("run_locked");
  });

  it("asks for as many people as the stricter of plan and policy, and someone else if so set", async () => {
    const plan = await savePlan({ approvals: 2, separate: true, rule: { starts_on: day(1) } });
    await tick(at(day(1)));
    const [prepared] = await runsOf(plan);
    await submit(team.owner, prepared!.id);
    expect((await requestOf(prepared!.id)).required_approvals).toBe(2);
    await expect(decide(team.owner, prepared!.id)).rejects.toThrow("own_payment");
    await expect(decide(team.payroll_manager, prepared!.id)).rejects.toThrow("not_allowed");
    await decide(team.admin, prepared!.id);
    expect((await run(prepared!.id)).status).toBe("review_required");
    // Nobody else is left who could approve it, so it cannot be signed for either.
    await expect(authorise(team.admin, prepared!.id)).rejects.toThrow("payment_not_approved");
  });

  it("is not a signature, and gives none away", async () => {
    const id = await ready();
    await submit(team.payroll_manager, id);
    await expect(authorise(team.admin, id)).rejects.toThrow("payment_not_approved");
    await decide(team.owner, id);
    expect((await run(id)).status).toBe("approved");
    // The person who prepared it, and the owner who approved it, cannot sign.
    await expect(authorise(team.payroll_manager, id)).rejects.toThrow("not_allowed");
    await expect(authorise(team.owner, id)).rejects.toThrow("not_allowed");
    await authorise(team.admin, id);
    expect((await run(id)).status).toBe("execution_queued");
    const [event] = (
      await db.query<{ actor_id: string }>(
        "select actor_id from payroll_run_events where run_id = $1 order by id desc limit 1",
        [id],
      )
    ).rows;
    expect(event!.actor_id).toBe(team.admin.id);
  });

  it("can be refused or taken back, after which the run can be corrected", async () => {
    const id = await ready();
    await submit(team.payroll_manager, id);
    await decide(team.owner, id, false);
    expect(await run(id)).toMatchObject({ status: "rejected", submitted_at: null });
    await saveItems(team.payroll_manager, id, [
      { worker: await workerOf(team.employee), sealed: sealed("b") },
    ]);
    expect((await run(id)).status).toBe("review_required");
    await submit(team.payroll_manager, id);
    await decide(team.owner, id);
    await as(team.payroll_manager, "select withdraw_payroll_run($1)", [id]);
    expect(await run(id)).toMatchObject({ status: "review_required", submitted_at: null });
    expect((await requestOf(id)).status).toBe("cancelled");
    await submit(team.payroll_manager, id);
    expect(
      (await db.query("select 1 from payroll_batches where run_id = $1", [id])).rows,
    ).toHaveLength(3);
    // What was sent on and taken back is on record, though the status is the same.
    const events = await db.query<{ submitted: boolean }>(
      "select submitted from payroll_run_events where run_id = $1 and to_status = 'review_required' order by id",
      [id],
    );
    expect(events.rows.map(({ submitted }) => submitted)).toContain(true);
    expect(events.rows.map(({ submitted }) => submitted)).toContain(false);
  });

  it("runs out, and the run comes back for another look", async () => {
    const id = await ready();
    await submit(team.payroll_manager, id);
    await decide(team.owner, id);
    await db.query("update payment_requests set expires_at = now() where id = $1", [
      (await requestOf(id)).id,
    ]);
    await tick();
    expect(await run(id)).toMatchObject({ status: "review_required", submitted_at: null });
  });

  it("does not pay to a wallet or treasury that changed", async () => {
    const id = await ready();
    await submit(team.payroll_manager, id);
    await decide(team.owner, id);
    await setting("approve_payout_wallets", true);
    await expect(authorise(team.admin, id)).rejects.toThrow("recipient_changed");
    await setting("approve_payout_wallets", false);
    const [{ address }] = (
      await db.query<{ address: string }>(
        "select address from treasury_wallets where organisation_id = $1",
        [acme],
      )
    ).rows as [{ address: string }];
    const move = (to: string) =>
      server("select save_treasury_wallet($1, $2, $3, 'smart_contract')", [
        team.owner.id,
        acme,
        to,
      ]);
    await move(newAddress());
    await expect(authorise(team.admin, id)).rejects.toThrow("treasury_changed");
    await move(address);
  });
});

describe("paying a run", () => {
  it("is complete only when every amount was found on chain and checked", async () => {
    const id = await signedRun();
    const [first, second] = await paymentItems(id);
    const transfer = await start(team.admin, first!.id);
    expect((await run(id)).status).toBe("processing");
    await settle(team.admin, transfer);
    await pay(team.admin, second!.id);
    // On chain, but nobody has looked whether the full amount moved.
    expect((await run(id)).status).toBe("processing");
    await check(team.admin, transfer);
    expect((await run(id)).status).toBe("completed");
    expect((await news(team.owner))[0]).toBe("payroll.completed");

    for (const statement of [
      "update payroll_runs set status = 'draft' where id = $1",
      "update payroll_runs set status = 'cancelled' where id = $1",
    ]) {
      await expect(db.query(statement, [id]), statement).rejects.toThrow("run_state");
    }
    await expect(submit(team.owner, id, { items: [] })).rejects.toThrow("run_submitted");
    await expect(as(team.owner, "select cancel_payroll_run($1, 'x')", [id])).rejects.toThrow(
      "run_moving",
    );
    // A correction is a run of its own that says what it corrects.
    const correction = await createRun(team.owner, { kind: "adjustment", corrects: id });
    expect(await run(correction)).toMatchObject({ corrects_id: id, status: "draft" });
    await expect(
      createRun(team.owner, { kind: "adjustment", corrects: correction }),
    ).rejects.toThrow("run_not_finished");
  });

  it("never sends the same person twice, however many try", async () => {
    const id = await signedRun();
    const [first] = await paymentItems(id);
    await start(team.admin, first!.id);
    await expect(start(team.admin, first!.id)).rejects.toThrow("transfer_exists");
    await expect(submit(team.owner, id)).rejects.toThrow("run_submitted");
    await expect(as(team.owner, "select withdraw_payroll_run($1)", [id])).rejects.toThrow(
      "run_state",
    );
  });

  it("ends in part when someone could not be paid, and only they are tried again", async () => {
    const id = await signedRun();
    const [first, second] = await paymentItems(id);
    await pay(team.admin, first!.id);
    const missed = await start(team.admin, second!.id);
    await settle(team.admin, missed, false);
    expect((await run(id)).status).toBe("partially_completed");
    expect((await news(team.owner))[0]).toBe("payroll.partially_completed");

    // A second batch holds the one person who is left, and the first can pay nobody any more.
    const paid = (await itemsOf(id)).find((item) => item.user_id === first!.recipient_id)!;
    const line = { item: paid.id, recipient: paid.user_id, address: paid.address, amount: "5" };
    await expect(submit(team.owner, id, { items: [line] })).rejects.toThrow("run_changed");
    await submit(team.owner, id);
    expect((await requestOf(id)).payee_count).toBe(1);
    await expect(start(team.admin, second!.id)).rejects.toThrow("payment_not_authorised");
    await decide(team.owner, id);
    await authorise(team.admin, id);
    const [again] = await paymentItems(id);
    expect(again!.recipient_id).toBe(second!.recipient_id);
    await pay(team.admin, again!.id);
    expect((await run(id)).status).toBe("completed");
  });

  it("goes back to partly paid when the second attempt is refused", async () => {
    const id = await signedRun();
    const [first, second] = await paymentItems(id);
    await pay(team.admin, first!.id);
    await settle(team.admin, await start(team.admin, second!.id), false);
    await submit(team.owner, id);
    await decide(team.owner, id, false);
    expect((await run(id)).status).toBe("partially_completed");
    // Or they are left out for good, with a reason, and the run is finished.
    const items = await itemsOf(id);
    const unpaid = items.find((item) => item.user_id === second!.recipient_id)!;
    const paid = items.find((item) => item.user_id === first!.recipient_id)!;
    const leaveOut = (item: string, by = team.payroll_manager) =>
      as(by, "select leave_out_unpaid($1, 'Paid another way')", [item]);
    await expect(leaveOut(unpaid.id, team.auditor)).rejects.toThrow("not_allowed");
    await expect(leaveOut(paid.id)).rejects.toThrow("run_state");
    await leaveOut(unpaid.id);
    expect((await run(id)).status).toBe("completed");
  });

  it("lets go of someone who has not been paid, but not while anything is on its way", async () => {
    const id = await signedRun();
    const [first, second] = await paymentItems(id);
    const items = await itemsOf(id);
    const unpaid = items.find((item) => item.user_id === second!.recipient_id)!;
    const leaveOut = () =>
      as(team.payroll_manager, "select leave_out_unpaid($1, 'On leave')", [unpaid.id]);
    // Nothing has been sent, so the run can be taken back and changed instead.
    await expect(leaveOut()).rejects.toThrow("run_state");
    await pay(team.admin, first!.id);
    const attempt = await start(team.admin, second!.id);
    await expect(leaveOut()).rejects.toThrow("run_state");
    await server("select release_transfer($1, $2, 'declined')", [team.admin.id, attempt]);
    await leaveOut();
    expect((await run(id)).status).toBe("completed");
    await expect(start(team.admin, second!.id)).rejects.toThrow("run_left_out");
  });

  it("fails when nobody could be paid, and stays open to another try", async () => {
    const id = await signedRun();
    const items = await paymentItems(id);
    for (const item of items) {
      const transfer = await start(team.admin, item.id);
      await settle(team.admin, transfer);
      // The balance was too low: the transfer is on chain and moved nothing.
      await check(team.admin, transfer, false);
    }
    expect((await run(id)).status).toBe("failed");
    for (const item of items) await pay(team.admin, item.id);
    expect((await run(id)).status).toBe("completed");
  });

  it("stops while a run is on hold", async () => {
    const id = await signedRun();
    const hold = (by: Person, held: boolean) =>
      as(by, "select hold_payroll_run($1, $2)", [id, held]);
    await expect(hold(team.auditor, true)).rejects.toThrow("not_allowed");
    await hold(team.payroll_manager, true);
    const [first] = await paymentItems(id);
    await expect(start(team.admin, first!.id)).rejects.toThrow("run_on_hold");
    await hold(team.payroll_manager, false);
    expect((await run(id)).status).toBe("execution_queued");

    const waiting = await createRun(team.owner);
    await saveItems(team.owner, waiting, [
      { worker: await workerOf(team.employee), sealed: sealed() },
    ]);
    await submit(team.owner, waiting);
    await as(team.owner, "select hold_payroll_run($1, true)", [waiting]);
    await decide(team.admin, waiting);
    await expect(authorise(team.admin, waiting)).rejects.toThrow("run_on_hold");
    await as(team.owner, "select hold_payroll_run($1, false)", [waiting]);
    expect((await run(waiting)).status).toBe("approved");
  });

  it("is over when the run is cancelled, for its payment too", async () => {
    const id = await signedRun();
    const cancel = (reason: string) =>
      as(team.owner, "select cancel_payroll_run($1, $2)", [id, reason]);
    await expect(cancel(" ")).rejects.toThrow("reason_missing");
    await cancel("Prepared by mistake");
    expect((await run(id)).status).toBe("cancelled");
    expect((await requestOf(id)).status).toBe("cancelled");
    const [first] = await paymentItems(id);
    await expect(start(team.admin, first!.id)).rejects.toThrow("payment_not_authorised");
    await expect(submit(team.owner, id)).rejects.toThrow("run_submitted");
  });
});

describe("what someone who is paid sees", () => {
  type Payday = { name: string; stage: string; kind: string; pay_date: Date };
  const paydays = (who: Person) => as<Payday>(who, "select * from my_paydays()");

  it("is their own paydays, without amounts or anyone else", async () => {
    const loner = await person("Loner");
    await join(loner, "employee");
    await choosePayWallet(loner);
    expect(await paydays(loner)).toEqual([]);
    const plan = await savePlan({
      name: "Loner's pay",
      members: [{ worker: await workerOf(loner), sealed: sealed() }],
      rule: { starts_on: day(2) },
    });
    const planned = await paydays(loner);
    expect(planned).toHaveLength(12);
    expect(planned[0]).toMatchObject({ stage: "planned", name: "Loner's pay" });
    expect(Object.keys(planned[0]!).sort()).toEqual([
      "asset",
      "frequency",
      "id",
      "item_id",
      "kind",
      "name",
      "organisation_id",
      "pay_date",
      "stage",
      "time_zone",
      "today",
    ]);

    await as(team.payroll_manager, "select prepare_next_cycle($1)", [plan]);
    const [prepared] = await runsOf(plan);
    const stage = async () =>
      (await paydays(loner)).find(({ stage: at }) => at !== "planned")?.stage;
    expect(await stage()).toBe("preparing");
    await submit(team.payroll_manager, prepared!.id);
    expect(await stage()).toBe("approval");
    await decide(team.owner, prepared!.id);
    expect(await stage()).toBe("approved");
    await authorise(team.admin, prepared!.id);
    const [item] = await paymentItems(prepared!.id);
    const transfer = await start(team.admin, item!.id);
    expect(await stage()).toBe("sending");
    await settle(team.admin, transfer);
    await check(team.admin, transfer);
    expect(await stage()).toBe("paid");

    for (const table of [
      "payroll_runs",
      "payroll_batches",
      "payroll_batch_items",
      "payroll_run_events",
    ]) {
      expect(await as(loner, `select 1 from ${table}`), table).toEqual([]);
    }
    expect(await as(loner, "select * from open_payroll_run($1)", [prepared!.id])).toEqual([]);
    expect(await as(loner, "select * from payroll_run_flags($1)", [prepared!.id])).toEqual([]);
    expect(await as(loner, "select * from upcoming_pay_dates($1)", [acme])).toEqual([]);
  });

  it("does not give away extra pay before it is approved", async () => {
    const lucky = await person("Lucky");
    await join(lucky, "employee");
    await choosePayWallet(lucky);
    const id = await createRun(team.payroll_manager, { kind: "bonus", name: "Bonus" });
    await saveItems(team.payroll_manager, id, [
      { worker: await workerOf(lucky), sealed: sealed() },
    ]);
    expect(await paydays(lucky)).toEqual([]);
    await submit(team.payroll_manager, id);
    expect(await paydays(lucky)).toEqual([]);
    await decide(team.owner, id);
    expect(await paydays(lucky)).toMatchObject([{ stage: "approved", kind: "bonus" }]);
  });
});

describe("looking twice", () => {
  it("points out pay that changed since, and a second run around the same day", async () => {
    const worker = await workerOf(team.employee);
    const flags = async (id: string) =>
      (
        await as<{ flag: string }>(team.auditor, "select flag from payroll_run_flags($1)", [id])
      ).map(({ flag }) => flag);
    const make = async (kind: string, due: string) => {
      const id = await createRun(team.owner, { kind, due });
      await saveItems(team.owner, id, [{ worker, sealed: sealed() }], { due });
      return id;
    };
    const first = await make("contractor", day(200));
    expect(await flags(first)).toEqual([]);
    await as(team.owner, "select set_compensation($1, $2, 'month', null)", [worker, sealed("n")]);
    expect(await flags(first)).toEqual(["pay_changed"]);
    await submit(team.owner, first);
    expect(await flags(await make("contractor", day(202)))).toEqual(["paid_twice"]);
    expect(await flags(await make("contractor", day(210)))).toEqual([]);
  });
});

describe("the migration", () => {
  it("runs on a database in use, and can be undone", async () => {
    const old = await migratedDatabase("20261231");
    await old.query("insert into organisations (name) values ('Early Ltd')");
    await runFile(old, "migrations/20261231000000_payroll.sql");
    expect((await old.query("select time_zone from payroll_calendars")).rows).toEqual([
      { time_zone: "UTC" },
    ]);
    await runFile(old, "rollback/20261231000000_payroll.sql");
    const left = await old.query(
      "select 1 from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname in ('public', 'private') and relname like 'payroll%' and relname <> 'payroll_settings' and relname <> 'payroll_settings_pkey'",
    );
    expect(left.rows).toEqual([]);
    await runFile(old, "migrations/20261231000000_payroll.sql");
  });
});
