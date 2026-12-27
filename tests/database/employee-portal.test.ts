import { randomBytes, randomUUID } from "node:crypto";
import { beforeAll, describe, expect, it } from "vitest";
import { createDatabase, migratedDatabase, type Person, runFile } from "./harness";

const { db, person, as, server, newAddress } = await createDatabase();
const hex = () => `0x${randomBytes(32).toString("hex")}`;
const sealed = (mark: string) => `v1.${mark.repeat(60)}`;
const day = (offset: number) =>
  new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);

type Firm = { id: string; owner: Person };
let acme: Firm, globex: Firm;
/** Ada works for both, Ben for Acme alone. Eve has an account and no employer. */
let ada: Person, ben: Person, eve: Person;

async function firm(name: string): Promise<Firm> {
  const owner = await person(`Owner of ${name}`);
  const [row] = await as<{ id: string }>(owner, "select create_organisation($1, 'test') as id", [
    name,
  ]);
  await server("select save_treasury_wallet($1, $2, $3, 'externally_owned')", [
    owner.id,
    row!.id,
    newAddress(),
  ]);
  await as(owner, "select set_payment_executor($1, $2, true)", [row!.id, owner.id]);
  return { id: row!.id, owner };
}
async function join({ id, owner }: Firm, who: Person, role = "employee") {
  const [row] = await as<{ id: string }>(owner, "select create_invitation($1, $2, $3) as id", [
    id,
    who.wallet,
    role,
  ]);
  await as(who, "select * from accept_invitation($1)", [row!.id]);
}
const workerOf = async (at: Firm, who: Person) =>
  (
    await db.query<{ id: string }>(
      "select id from workers where user_id = $1 and organisation_id = $2",
      [who.id, at.id],
    )
  ).rows[0]!.id;

type Item = { id: string; user_id: string; address: string };
/** A pay run for these people, up to the point asked for. */
async function run(
  at: Firm,
  people: Person[],
  {
    due = day(2),
    until = "signed" as "saved" | "submitted" | "approved" | "signed",
    kind = "one_time",
  } = {},
) {
  const [made] = await as<{ id: string }>(
    at.owner,
    "select create_payroll_run($1, $2, $3, 'Pay', $4, null) as id",
    [at.id, randomUUID(), kind, due],
  );
  const id = made!.id;
  const version = async () =>
    (await db.query<{ version: number }>("select version from payroll_runs where id = $1", [id]))
      .rows[0]!.version;
  const lines = await Promise.all(
    people.map(async (who, index) => ({
      worker: await workerOf(at, who),
      sealed: sealed(index === 0 ? "a" : "b"),
      note: index === 0 ? "Thank you" : null,
    })),
  );
  await as(at.owner, "select save_payroll_run($1, $2, 'Pay', $3, $4, null)", [
    id,
    await version(),
    due,
    JSON.stringify(lines),
  ]);
  const items = (
    await db.query<Item>(
      `select i.id, w.user_id, p.address from payroll_run_items i join workers w on w.id = i.worker_id
       join personal_wallets p on p.user_id = w.user_id where i.run_id = $1`,
      [id],
    )
  ).rows;
  if (until !== "saved") {
    await as(at.owner, "select submit_payroll_run($1, $2, $3, $4, $5)", [
      id,
      await version(),
      hex(),
      hex(),
      JSON.stringify(
        items.map((item) => ({
          item: item.id,
          recipient: item.user_id,
          address: item.address,
          amount: item.user_id === people[0]!.id ? "1500000" : "2750000",
        })),
      ),
    ]);
  }
  const request = async () =>
    (
      await db.query<{ request_id: string }>(
        "select request_id from payroll_batches where run_id = $1",
        [id],
      )
    ).rows[0]!.request_id;
  if (until === "approved" || until === "signed") {
    await as(at.owner, "select decide_payment($1, true)", [await request()]);
  }
  if (until === "signed") {
    await server("select authorise_payment($1, $2, $3, $4, '0xsigned')", [
      at.owner.id,
      await request(),
      at.owner.wallet,
      randomUUID(),
    ]);
  }
  const itemOf = (who: Person) => items.find((item) => item.user_id === who.id)!.id;
  return { id, itemOf, request };
}
type Run = Awaited<ReturnType<typeof run>>;

const start = async (at: Firm, { request }: Run, who: Person) => {
  const [item] = (
    await db.query<{ id: string }>(
      "select id from payment_items where request_id = $1 and recipient_id = $2",
      [await request(), who.id],
    )
  ).rows;
  const [row] = await server<{ id: string }>("select start_transfer($1, $2, 1, $3) as id", [
    at.owner.id,
    item!.id,
    hex(),
  ]);
  return row!.id;
};
const record = (at: Firm, transfer: string, hash = hex()) =>
  server("select record_transfer($1, $2, $3)", [at.owner.id, transfer, hash]);
const settle = (at: Firm, transfer: string, found = true) =>
  server("select settle_transfer($1, $2, $3, $4)", [
    at.owner.id,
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
const check = (at: Firm, transfer: string, inFull = true) =>
  server("select check_transfer($1, $2, $3)", [at.owner.id, transfer, inFull]);
async function pay(at: Firm, which: Run, who: Person) {
  const transfer = await start(at, which, who);
  await settle(at, transfer);
  await check(at, transfer);
  return transfer;
}

type Payment = { id: string; state: string; organisation_id: string; payslip_id: string | null };
const payments = (who: Person) => as<Payment>(who, "select * from my_payments()");
type Slip = { id: string; organisation_id: string };
const payslips = (who: Person) => as<Slip>(who, "select * from my_payslips()");
const told = async (who: Person, about: string) =>
  (
    await as<{ kind: string }>(
      who,
      "select kind from notifications where details ->> 'item' = $1 or details ->> 'transfer' = $1 order by id",
      [about],
    )
  ).map(({ kind }) => kind);

beforeAll(async () => {
  [ada, ben, eve] = [await person("Ada"), await person("Ben"), await person("Eve")];
  acme = await firm("Acme");
  globex = await firm("Globex");
  await join(acme, ada);
  await join(acme, ben, "contractor");
  await join(globex, ada);
  for (const who of [ada, ben]) {
    await as(who, "select set_payout_wallet((select id from wallets where address = $1))", [
      who.wallet,
    ]);
  }
});

describe("a payslip", () => {
  it("exists once the money was found to have arrived in full, and once only", async () => {
    const paid = await run(acme, [ada, ben]);
    const transfer = await start(acme, paid, ada);
    await settle(acme, transfer);
    expect(await payslips(ada)).toEqual([]);
    expect(await payments(ada)).toMatchObject([{ state: "arrived", payslip_id: null }]);
    await check(acme, transfer);
    await check(acme, transfer).catch(() => {});
    const [slip, ...more] = await payslips(ada);
    expect(more).toEqual([]);
    expect(await payments(ada)).toMatchObject([{ state: "paid", payslip_id: slip!.id }]);

    const [full] = await as(ada, "select * from my_payslip($1)", [slip!.id]);
    expect(full).toMatchObject({
      organisation_name: "Acme",
      person: "Ada",
      classification: "employee",
      run_name: "Pay",
      sealed: sealed("a"),
      amount: 1500000,
      note: "Thank you",
      transfer_id: transfer,
    });
  });

  it("keeps saying what it said", async () => {
    const [slip] = await payslips(ada);
    await db.query("update workers set job_title = 'Chief' where id = $1", [
      await workerOf(acme, ada),
    ]);
    await db.query("update organisations set name = 'Acme Renamed' where id = $1", [acme.id]);
    expect(await as(ada, "select * from my_payslip($1)", [slip!.id])).toMatchObject([
      { organisation_name: "Acme", job_title: null },
    ]);
    await expect(db.query("update payslips set note = 'x'")).rejects.toThrow("payslip_final");
  });

  it("is not made for a payment in which too little moved", async () => {
    const before = (await payslips(ben)).length;
    const bad = await run(acme, [ben]);
    const transfer = await start(acme, bad, ben);
    await settle(acme, transfer);
    await check(acme, transfer, false);
    expect(await payslips(ben)).toHaveLength(before);
    expect(await payments(ben)).toMatchObject([{ id: transfer, state: "short" }]);
    expect(await told(ben, transfer)).toEqual(["payment.received", "payment.failed"]);

    // A second try that works takes its place.
    const again = await start(acme, bad, ben);
    await settle(acme, again);
    await check(acme, again);
    expect(await payments(ben)).toMatchObject([{ id: again, state: "paid" }]);
  });
});

describe("someone who is paid", () => {
  it("gets nothing of a colleague's, by any road", async () => {
    const [slip] = await payslips(ada);
    const [payment] = await payments(ada);
    const { rows } = await db.query<{ run_item_id: string }>(
      "select run_item_id from payslips where id = $1",
      [slip!.id],
    );
    const item = rows[0]!.run_item_id;
    expect(await as(ada, "select * from my_pay_record($1)", [payment!.id])).toHaveLength(1);
    expect(await as(ada, "select * from my_pay_record(null, $1)", [item])).toHaveLength(1);
    expect(await as(ada, "select my_payment_sender($1) as from", [payment!.id])).not.toEqual([
      { from: null },
    ]);

    // Ben knows every identifier of Ada's. So does Eve, and Acme's own owner: these are Ada's.
    for (const other of [ben, eve, acme.owner, globex.owner]) {
      expect(await as(other, "select * from my_payslip($1)", [slip!.id])).toEqual([]);
      expect((await payslips(other)).map(({ id }) => id)).not.toContain(slip!.id);
      expect((await payments(other)).map(({ id }) => id)).not.toContain(payment!.id);
      expect(await as(other, "select * from my_pay_record($1)", [payment!.id])).toEqual([]);
      expect(await as(other, "select * from my_pay_record(null, $1)", [item])).toEqual([]);
      expect(await as(other, "select my_payment_sender($1) as from", [payment!.id])).toEqual([
        { from: null },
      ]);
    }
    for (const call of [
      "my_payslips()",
      "my_payments()",
      "my_paydays()",
      `my_payslip('${slip!.id}')`,
      `my_pay_record('${payment!.id}')`,
    ]) {
      await expect(as(null, `select * from ${call}`), call).rejects.toThrow("permission denied");
    }
  });

  it("reads and writes no table behind it", async () => {
    await expect(as(ada, "select * from payslips")).rejects.toThrow("permission denied");
    await expect(as(acme.owner, "select * from payslips")).rejects.toThrow("permission denied");
    for (const table of [
      "payment_requests",
      "payment_items",
      "payment_transfers",
      "payment_transfer_events",
      "payment_policies",
      "payment_executors",
      "payment_authorisations",
      "treasury_wallets",
      "payroll_runs",
      "payroll_run_items",
      "payroll_plans",
      "workers",
      "organisation_settings",
      "audit_log",
    ]) {
      const read = await as(ada, `select 1 from ${table}`).catch(({ message }) => message);
      expect(Array.isArray(read) ? read : /permission denied/.test(read), table).toEqual(
        Array.isArray(read) ? [] : true,
      );
    }
    await expect(as(ada, "delete from announcements")).rejects.toThrow("permission denied");
    await expect(as(ada, "update member_roles set role = 'owner'")).rejects.toThrow(
      "permission denied",
    );
    await expect(as(ada, "update workers set payroll_eligible = true")).resolves.toEqual([]);
  });

  it("cannot approve, sign, pay, change a role or a schedule", async () => {
    const waiting = await run(acme, [ada], { until: "submitted" });
    const request = await waiting.request();
    const version = (
      await db.query<{ version: number }>("select version from payroll_runs where id = $1", [
        waiting.id,
      ])
    ).rows[0]!.version;
    for (const [sql, params] of [
      ["select decide_payment($1, true)", [request]],
      ["select cancel_payment($1)", [request]],
      ["select cancel_payroll_run($1, 'no')", [waiting.id]],
      ["select save_payroll_run($1, $2, 'Mine', $3, '[]', null)", [waiting.id, version, day(1)]],
      [
        "select create_payroll_run($1, $2, 'bonus', 'Mine', $3, null)",
        [acme.id, randomUUID(), day(1)],
      ],
      ["select set_payment_executor($1, $2, true)", [acme.id, ada.id]],
      ["select change_organisation_setting($1, 'approve_payout_wallets', false)", [acme.id]],
      ["select approve_payout_wallet($1, $2)", [await workerOf(acme, ada), ada.wallet]],
      ["select create_invitation($1, $2, 'owner')", [acme.id, newAddress()]],
      ["select post_announcement($1, 'Hi', 'All')", [acme.id]],
    ] as const) {
      await expect(as(ada, sql, [...params]), sql).rejects.toThrow(/not_allowed|does not exist/);
    }
    for (const sql of [
      "select start_transfer(gen_random_uuid(), gen_random_uuid(), 1, 'x')",
      "select authorise_payment(gen_random_uuid(), gen_random_uuid(), 'x', 'x', 'x')",
      "select private.issue_payslip(gen_random_uuid())",
      "select private.announce_paydays()",
    ]) {
      await expect(as(ada, sql), sql).rejects.toThrow("permission denied");
    }
  });

  it("keeps two employers apart", async () => {
    const other = await run(globex, [ada]);
    await pay(globex, other, ada);
    const all = await payments(ada);
    expect(new Set(all.map((row) => row.organisation_id))).toEqual(new Set([acme.id, globex.id]));
    expect(new Set((await payslips(ada)).map((row) => row.organisation_id))).toEqual(
      new Set([acme.id, globex.id]),
    );
    // Neither employer learns of the other, nor does a colleague at one.
    for (const [who, foreign] of [
      [acme.owner, globex],
      [globex.owner, acme],
      [ben, globex],
    ] as const) {
      for (const table of ["workers", "payroll_runs", "payment_requests", "announcements"]) {
        expect(
          await as(who, `select 1 from ${table} where organisation_id = $1`, [foreign.id]),
          table,
        ).toEqual([]);
      }
    }
  });
});

describe("the approved amount of a coming payday", () => {
  type Payday = { item_id: string | null; stage: string; asset: string; today: Date };
  const payday = async (who: Person, item: string) =>
    (await as<Payday>(who, "select * from my_paydays()")).find(({ item_id }) => item_id === item);
  const recordOf = (who: Person, item: string) =>
    as(who, "select amount::text from my_pay_record(null, $1)", [item]);

  it("is only there once it is approved, and only for the person", async () => {
    const waiting = await run(acme, [ada, ben], { until: "submitted" });
    expect(await payday(ada, waiting.itemOf(ada))).toBeUndefined();
    expect(await recordOf(ada, waiting.itemOf(ada))).toEqual([]);
    await as(acme.owner, "select decide_payment($1, true)", [await waiting.request()]);
    expect(await payday(ada, waiting.itemOf(ada))).toMatchObject({
      stage: "approved",
      asset: "cUSDCMock",
    });
    expect(await recordOf(ada, waiting.itemOf(ada))).toEqual([{ amount: "1500000" }]);
    expect(await recordOf(ben, waiting.itemOf(ada))).toEqual([]);
    expect(await recordOf(ben, waiting.itemOf(ben))).toEqual([{ amount: "2750000" }]);
  });

  it("says when a payment did not go through", async () => {
    const bad = await run(acme, [ada]);
    const transfer = await start(acme, bad, ada);
    await settle(acme, transfer, false);
    expect(await payday(ada, bad.itemOf(ada))).toMatchObject({ stage: "failed" });
  });

  it("gives the day it is where the organisation is", async () => {
    await as(
      acme.owner,
      "select save_payroll_calendar($1, 'Pacific/Kiritimati', '{1,2,3,4,5}', '[]')",
      [acme.id],
    );
    const [row] = await as<{ ahead: string; zone: string }>(
      ada,
      "select today::text as ahead, time_zone as zone from my_paydays() where organisation_id = $1 limit 1",
      [acme.id],
    );
    expect(row).toEqual({
      ahead: new Intl.DateTimeFormat("en-CA", { timeZone: "Pacific/Kiritimati" }).format(),
      zone: "Pacific/Kiritimati",
    });
    await as(acme.owner, "select save_payroll_calendar($1, 'UTC', '{1,2,3,4,5}', '[]')", [acme.id]);
  });
});

describe("what someone is told", () => {
  it("follows a payday step by step, once each, without amounts", async () => {
    const next = await run(acme, [ada], { until: "approved" });
    const item = next.itemOf(ada);
    expect(await told(ada, item)).toEqual(["payday.approved"]);
    await db.query("select private.announce_paydays()");
    await db.query("select private.announce_paydays()");
    expect(await told(ada, item)).toEqual(["payday.approved", "payday.soon"]);

    await server("select authorise_payment($1, $2, $3, $4, '0xsigned')", [
      acme.owner.id,
      await next.request(),
      acme.owner.wallet,
      randomUUID(),
    ]);
    const transfer = await start(acme, next, ada);
    const hash = hex();
    await record(acme, transfer, hash);
    expect(await told(ada, transfer)).toEqual(["payment.sending"]);
    await server("select settle_transfer($1, $2, $3, $4)", [
      acme.owner.id,
      transfer,
      hash,
      JSON.stringify({
        encrypted_amount: hex(),
        log_index: 1,
        block_number: 5,
        confirmed_at: new Date().toISOString(),
      }),
    ]);
    await check(acme, transfer);
    expect(await told(ada, transfer)).toEqual([
      "payment.sending",
      "payment.received",
      "payslip.ready",
    ]);
    const unread = await as<{ kind: string }>(
      ada,
      "select kind from notifications where read_at is null and ($1 = details ->> 'item' or $2 = details ->> 'transfer') order by id",
      [item, transfer],
    );
    expect(unread.map(({ kind }) => kind)).toEqual(["payment.received", "payslip.ready"]);
    const all = await db.query<{ details: object }>("select details from notifications");
    expect(JSON.stringify(all.rows)).not.toMatch(/1500000|2750000|1\.5\b|v1\./);
  });

  it("does not announce extra pay before it is approved, nor a payday far away", async () => {
    const secret = await run(acme, [ada], { until: "submitted", kind: "bonus" });
    const far = await run(acme, [ada], { until: "approved", due: day(20) });
    await db.query("select private.announce_paydays()");
    expect(await told(ada, secret.itemOf(ada))).toEqual([]);
    expect(await told(ada, far.itemOf(ada))).toEqual(["payday.approved"]);
  });

  it("includes joining, and always a changed pay wallet", async () => {
    const kinds = async (who: Person) =>
      (await as<{ kind: string }>(who, "select kind from notifications")).map(({ kind }) => kind);
    expect(await kinds(ben)).toEqual(
      expect.arrayContaining(["people.welcome", "security.payout_wallet"]),
    );
    expect(await kinds(acme.owner)).not.toContain("people.welcome");
  });
});

describe("announcements", () => {
  const post = (by: Person, at = acme.id, title = "Closed on Friday") =>
    as<{ id: string }>(by, "select post_announcement($1, $2, ' Enjoy the day. ') as id", [
      at,
      title,
    ]);
  const heard = (who: Person) =>
    as(who, "select 1 from notifications where kind = 'announcement.posted'");

  it("reach the people of one organisation, unless they turned them off", async () => {
    await as(ben, "insert into user_settings (user_id, app_announcements) values ($1, false)", [
      ben.id,
    ]);
    const [made] = await post(acme.owner);
    expect(await heard(ada)).toHaveLength(1);
    expect(await heard(ben)).toEqual([]);
    const read = "select title, body from announcements where id = $1";
    for (const who of [ada, ben, acme.owner]) {
      expect(await as(who, read, [made!.id])).toEqual([
        { title: "Closed on Friday", body: "Enjoy the day." },
      ]);
    }
    for (const who of [eve, globex.owner]) expect(await as(who, read, [made!.id])).toEqual([]);

    for (const who of [ada, eve, globex.owner]) {
      await expect(post(who)).rejects.toThrow("not_allowed");
      await expect(as(who, "select remove_announcement($1)", [made!.id])).rejects.toThrow(
        "not_allowed",
      );
    }
    await as(acme.owner, "select remove_announcement($1)", [made!.id]);
    expect(await heard(ada)).toEqual([]);
  });

  it("are limited to ten a day", async () => {
    for (let n = 0; n < 10; n++) await post(globex.owner, globex.id, `News ${n}`);
    await expect(post(globex.owner, globex.id)).rejects.toThrow("too_many_announcements");
  });
});

it("can be undone and done again, on people who were paid", async () => {
  const before = (await payslips(ada)).length;
  expect(before).toBeGreaterThan(0);
  await runFile(db, "rollback/20270103000000_employee_portal.sql");
  expect(await as(ada, "select * from my_payments()")).not.toEqual([]);
  expect(await as(ada, "select * from my_paydays()")).not.toEqual([]);
  await runFile(db, "migrations/20270103000000_employee_portal.sql");
  expect(await payslips(ada)).toHaveLength(before);

  // The functions it replaced read exactly as they did before it.
  const fresh = await migratedDatabase("20270103");
  await runFile(fresh, "migrations/20270103000000_employee_portal.sql");
  await runFile(fresh, "rollback/20270103000000_employee_portal.sql");
  const plain = await migratedDatabase("20270103");
  const functions = `select n.nspname || '.' || p.proname as name, pg_get_functiondef(p.oid) as body
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname in ('public', 'private') order by 1, 2`;
  expect((await fresh.query(functions)).rows).toEqual((await plain.query(functions)).rows);
});
