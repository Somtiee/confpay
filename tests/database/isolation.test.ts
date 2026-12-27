import { randomUUID } from "node:crypto";
import { beforeAll, describe, expect, it } from "vitest";
import { createDatabase, type Person } from "./harness";
import { day, hex, payroll, sealed, type Firm } from "./payroll-fixtures";

/**
 * Everything that a signed-in person can reach, tried by people it is not meant for. The lists come
 * from the database's own catalogue, so whatever is added later is tried as well.
 */
const database = await createDatabase();
const { db, person, as } = database;
const { firm, join, workerOf, run, pay } = payroll(database);

let acme: Firm;
let ada: Person, ben: Person, rival: Person;
/** The value to call each parameter with: something that really exists at Acme, about Ada. */
let victim: Record<string, unknown>;

const one = async (sql: string, params: unknown[] = []) =>
  (await db.query<{ id: string }>(sql, params)).rows[0]!.id;

beforeAll(async () => {
  [ada, ben] = [await person("Ada"), await person("Ben")];
  acme = await firm("Acme");
  rival = (await firm("Globex")).owner;
  await join(acme, ada);
  await join(acme, ben);
  for (const who of [ada, ben]) {
    await as(who, "select set_payout_wallet((select id from wallets where address = $1))", [
      who.wallet,
    ]);
  }
  const paid = await run(acme, [ada, ben]);
  const transfer = await pay(acme, paid, ada);
  const draft = await run(acme, [ada], { until: "submitted", due: day(9) });
  const worker = await workerOf(acme, ada);
  const { owner, id: organisation } = acme;

  await as(owner, "select set_compensation($1, $2, 'month', current_date)", [worker, sealed("a")]);
  const plan = await one(
    `insert into payroll_plans (organisation_id, name, frequency, starts_on, resumes_from, owner_id)
     values ($1, 'Weekly', 'weekly', current_date, current_date, $2) returning id`,
    [organisation, owner.id],
  );
  await db.query(
    "insert into payroll_plan_members (plan_id, worker_id, sealed) values ($1, $2, $3)",
    [plan, worker, sealed("a")],
  );
  const document = await one(
    `insert into documents (id, organisation_id, worker_id, kind, title, shared)
     values (gen_random_uuid(), $1, $2, 'contract', 'Contract', true) returning id`,
    [organisation, worker],
  );
  const version = await one(
    `insert into document_versions (id, document_id, version, file_name, media_type, size_bytes)
     values (gen_random_uuid(), $1, 1, 'contract.pdf', 'application/pdf', 10) returning id`,
    [document],
  );
  const announcement = await one(
    "insert into announcements (organisation_id, title, body) values ($1, 'Hi', 'All') returning id",
    [organisation],
  );
  const question = await one(
    `insert into copilot_requests (organisation_id, user_id, conversation_id, answered_by)
     values ($1, $2, gen_random_uuid(), 'checks') returning id`,
    [organisation, owner.id],
  );
  const action = await one(
    `insert into copilot_actions (request_id, organisation_id, user_id, tool, outcome)
     values ($1, $2, $3, 'propose_run', 'proposed') returning id`,
    [question, organisation, owner.id],
  );
  await db.query("insert into copilot_proposals (action_id, sealed) values ($1, $2)", [
    action,
    sealed("p"),
  ]);
  const message = await one(
    `insert into mail_messages (organisation_id, address, recipient, kind, idempotency_key, status)
     values ($1, 'someone@example.com', 's…@example.com', 'test', 'k', 'failed') returning id`,
    [organisation],
  );
  await db.query(
    "insert into organisation_settings (organisation_id) values ($1) on conflict do nothing",
    [organisation],
  );
  const stranger = await person("Stranger");
  const [invited] = await as<{ id: string }>(
    owner,
    "select create_invitation($1, $2, 'employee') as id",
    [organisation, stranger.wallet],
  );
  const invitation = invited!.id;

  const lines = JSON.stringify([{ worker, sealed: sealed("c"), note: null }]);
  victim = {
    target_organisation: organisation,
    target_worker: worker,
    target_run: draft.id,
    target_request: await draft.request(),
    target_plan: plan,
    target_document: document,
    target_version: version,
    target_announcement: announcement,
    target_action: action,
    target_message: message,
    target_transfer: transfer,
    target_item: paid.itemOf(ben),
    target_run_item: paid.itemOf(ada),
    target_payslip: await one("select id from payslips where transfer_id = $1", [transfer]),
    target_wallet: await one("select id from wallets where address = $1", [ada.wallet]),
    target_session: ada.session,
    target_user: ada.id,
    target_workspace: "employee",
    target_invitation: invitation,
    invitation_id: invitation,
    wallet_address: ada.wallet,
    invitee_wallet: `0x${"9".repeat(40)}`,
    invitee_role: "owner",
    new_role: "owner",
    corrected: null,
    conversation: randomUUID(),
    key: randomUUID(),
    run_kind: "one_time",
    run_name: "Stolen",
    plan_name: "Stolen",
    plan_owner: null,
    due: day(5),
    starts: day(0),
    seen_version: 1,
    items: lines,
    members: lines,
    people: JSON.stringify([{ name: "X", wallet: `0x${"8".repeat(40)}` }]),
    rule: JSON.stringify({ frequency: "weekly", starts_on: day(0) }),
    holidays: "[]",
    days: [1, 2, 3],
    zone: "UTC",
    payment_hash: hex(),
    payment_salt: hex(),
    payment_reference: "Stolen",
    approvals: 1,
    to_address: "thief@example.com",
    new_status: "ended",
    setting: "auditors_read_pay",
    sealed: sealed("x"),
    sealed_secrets: sealed("x"),
    given_state_hash: "0".repeat(64),
    pay_unit: "month",
    senders: "owners",
    note: null,
    reason: "Because",
    event: "invitation",
    how_many: 5,
    heading: "Hello",
    meant_for: "everyone",
    ai_provider: "x",
    ai_model: "x",
    outcome: "answered",
    result: "confirmed",
    tool_name: "propose_run",
    about: "{}",
    source: null,
  };
}, 60_000);

/** What the caller may do about themselves or nobody at all, whoever they are. */
const OWN_BUSINESS = new Set([
  "begin_address_check",
  "create_organisation",
  "end_wallet_sessions",
  // Says who invited whom to what, to whoever holds the link. Tested in access.test.ts.
  "preview_invitation",
]);

type Parameter = { name: string; type: string };
type Callable = { name: string; parameters: Parameter[] | null };
const callables = (
  await db.query<Callable>(`
    select p.proname as name,
      (select jsonb_agg(jsonb_build_object('name', p.proargnames[i + 1], 'type',
         format_type(p.proargtypes[i], null)) order by i)
       from generate_series(0, p.pronargs - 1) i) as parameters
    from pg_proc p
    where p.pronamespace = 'public'::regnamespace
      and has_function_privilege('authenticated', p.oid, 'execute')
      and p.prorettype <> 'trigger'::regtype
    order by p.proname`)
).rows.filter(({ name, parameters }) => !OWN_BUSINESS.has(name) && parameters);

const GUESS: Record<string, unknown> = { boolean: true, integer: 1, text: "x", uuid: randomUUID() };
const valueFor = ({ name, type }: Parameter) =>
  name in victim && !(name === "days" && type === "integer") ? victim[name] : GUESS[type];

const tables = (
  await db.query<{ name: string }>(`
    select format('%I.%I', schemaname, tablename) as name from pg_tables
    where schemaname in ('public', 'private') order by 1`)
).rows.map(({ name }) => name);
/** One fingerprint of every row in every table. */
const everything = async () =>
  (
    await db.query<{ mark: string }>(
      `select md5(string_agg(mark, '' order by mark)) as mark from (${tables
        .map((table) => `select md5('${table}' || t::text) as mark from ${table} t`)
        .join(" union all ")}) rows`,
    )
  ).rows[0]!.mark;

/** Whether an answer says anything: not when it is empty, false, zero or without any value. */
const says = (value: unknown): boolean =>
  Array.isArray(value)
    ? value.some(says)
    : value !== null && typeof value === "object"
      ? Object.values(value).some(says)
      : Boolean(value);

async function attempt(who: Person, { name, parameters }: Callable) {
  // A row of a table as the only parameter: a computed column, which row level security covers.
  if (parameters!.some(({ type }) => type === "workers")) return "computed column";
  const slots = parameters!.map(({ name: slot, type }, i) => `${slot} => $${i + 1}::${type}`);
  const sql = `select to_jsonb(answer) as answer from ${name}(${slots.join(", ")}) answer`;
  try {
    const rows = await as<{ answer: unknown }>(who, sql, parameters!.map(valueFor));
    return says(rows.map(({ answer }) => answer)) ? JSON.stringify(rows) : "nothing";
  } catch (error) {
    return `refused: ${(error as Error).message}`;
  }
}

/** Refusals that are about who is asking. Any other would mean that the attempt itself was wrong. */
const TURNED_AWAY =
  /^(nothing|computed column|refused: (pay_)?not_allowed|refused: \w+_wrong_wallet)$/;

describe.each([
  ["the owner of another organisation", () => rival],
  ["a colleague without a role in payroll", () => ben],
])("%s", (_, who) => {
  it("gets and changes nothing through any function", async () => {
    const before = await everything();
    expect(callables.length).toBeGreaterThan(60);
    for (const callable of callables) {
      expect(await attempt(who(), callable), callable.name).toMatch(TURNED_AWAY);
      expect(await everything(), `${callable.name} changed something`).toBe(before);
    }
  }, 60_000);

  it("reads nothing about someone else in any table", async () => {
    const { rows } = await db.query<{ name: string; readable: string[] }>(`
      select c.table_name as name, array_agg(c.column_name::text) as readable
      from information_schema.columns c
      where c.table_schema = 'public'
        and has_column_privilege('authenticated', format('public.%I', c.table_name), c.column_name, 'select')
      group by 1 order by 1`);
    expect(rows.length).toBeGreaterThan(35);
    const adas = [ada.id, victim.target_worker];
    for (const { name, readable } of rows) {
      const seen = await as<Record<string, unknown>>(
        who(),
        `select ${readable.map((column) => `"${column}"`).join(", ")} from ${name}`,
      );
      for (const row of seen) {
        const text = JSON.stringify(row);
        for (const id of adas) expect(text, name).not.toContain(id);
        expect(text, name).not.toContain(ada.wallet);
        if (who() === rival) expect(text, name).not.toContain(acme.id);
      }
    }
  });
});

it("is a fair test: the same calls answer those they are meant for", async () => {
  const call = (who: Person, name: string) =>
    attempt(
      who,
      callables.find((callable) => callable.name === name)!,
    );
  for (const name of ["open_payroll_plan", "open_payroll_run", "open_compensation", "mail_status"])
    expect(await call(acme.owner, name), name).toMatch(/^\[/);
  for (const name of ["my_payslip", "my_pay_record", "my_payment_sender", "open_document"])
    expect(await call(ada, name), name).toMatch(/^\[/);
});
