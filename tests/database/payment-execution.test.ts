import { beforeAll, describe, expect, it } from "vitest";
import { createDatabase, migratedDatabase, type Person, runFile } from "./harness";

const { db, person, as, server, newAddress } = await createDatabase();
const HASH = `0x${"ab".repeat(32)}`;
const BALANCE = `0x${"11".repeat(32)}`;
const AMOUNT = `0x${"22".repeat(32)}`;
const PROOF = { encrypted_amount: AMOUNT, log_index: 4, block_number: 7, confirmed_at: "now" };
const COST = { sent_by: `0x${"4e".repeat(20)}`, gas_used: 556_516, gas_price: 100_000_000 };
let owner: Person, colleague: Person, auditor: Person, payee: Person, outsider: Person;
let acme: string;
let hashes = 0;
const newHash = () => `0x${(++hashes).toString(16).padStart(64, "0")}`;

async function join(who: Person, role: string) {
  const [row] = await as<{ id: string }>(owner, "select create_invitation($1, $2, $3) as id", [
    acme,
    who.wallet,
    role,
  ]);
  await as(who, "select * from accept_invitation($1)", [row!.id]);
}

/** One person's part of a payment that is approved and signed for. */
async function authorised(): Promise<string> {
  const item = { recipient: payee.id, address: payee.wallet, amount: "2500000" };
  const [request] = await as<{ id: string }>(
    owner,
    "select request_payment($1, 'December', $2, $2, $3) as id",
    [acme, HASH, JSON.stringify([item])],
  );
  await as(owner, "select decide_payment($1, true)", [request!.id]);
  await server("select authorise_payment($1, $2, $3, $4, '0xsigned')", [
    owner.id,
    request!.id,
    owner.wallet,
    crypto.randomUUID(),
  ]);
  const [row] = await as<{ id: string }>(
    owner,
    "select id from payment_items where request_id = $1",
    [request!.id],
  );
  return row!.id;
}

const start = async (item: string, site: string | null = null) =>
  (
    await server<{ id: string }>("select start_transfer($1, $2, 5, $3, 100, $4) as id", [
      owner.id,
      item,
      BALANCE,
      site,
    ])
  )[0]!.id;
const mark = (id: string, step: string) =>
  server("select mark_transfer($1, $2, $3)", [owner.id, id, step]);
const record = (id: string, hash: string) =>
  server("select record_transfer($1, $2, $3)", [owner.id, id, hash]);
const release = (id: string, because = "given_up", problem: string | null = null) =>
  server("select release_transfer($1, $2, $3, $4)", [owner.id, id, because, problem]);
/** By default, the server settles by itself, with nobody signed in. */
const settle = (id: string, hash: string, proof: object | null = PROOF, by: string | null = null) =>
  server("select settle_transfer($1, $2, $3, $4, $5)", [
    by,
    id,
    hash,
    proof && JSON.stringify(proof),
    JSON.stringify(COST),
  ]);
const check = (id: string, inFull = true) =>
  server("select check_transfer($1, $2, $3)", [owner.id, id, inFull]);

type Row = Record<string, unknown> & { status: string };
const read = async (id: string) =>
  (await as<Row>(auditor, "select * from payment_transfers where id = $1", [id]))[0]!;
const history = async (id: string) =>
  (
    await as<{ kind: string }>(
      auditor,
      "select kind from payment_transfer_events where transfer_id = $1 order by id",
      [id],
    )
  ).map(({ kind }) => kind);

beforeAll(async () => {
  owner = await person("Olu");
  [{ id: acme }] = (await as<{ id: string }>(
    owner,
    "select create_organisation('Acme', 'test') as id",
  )) as [{ id: string }];
  [colleague, auditor, payee, outsider] = [
    await person("Cole"),
    await person("Audi"),
    await person("Pia"),
    await person("Out"),
  ];
  await join(colleague, "employee");
  await join(auditor, "auditor");
  await join(payee, "employee");
  await as(payee, "select set_payout_wallet((select id from wallets where address = $1))", [
    payee.wallet,
  ]);
  await server("select save_treasury_wallet($1, $2, $3, 'externally_owned')", [
    owner.id,
    acme,
    newAddress(),
  ]);
  await as(owner, "select set_payment_executor($1, $2, true)", [acme, owner.id]);
});

describe("one attempt", () => {
  it("keeps everything that happened to it, in order", async () => {
    const item = await authorised();
    const id = await start(item);
    await mark(id, "encrypting");
    await mark(id, "signing");
    // Late news from another tab does not turn it back.
    await mark(id, "encrypting");
    const hash = newHash();
    await record(id, hash);
    await server("select note_look($1, 'mined', 2, 5)", [id]);
    await settle(id, hash);
    await check(id);
    expect(await history(id)).toEqual([
      "started",
      "encrypting",
      "signing",
      "submitted",
      "mined",
      "confirmed",
      "checked",
    ]);
    expect(await read(id)).toMatchObject({
      number: 1,
      status: "confirmed",
      sent_by: COST.sent_by,
      gas_used: COST.gas_used,
      looks: 1,
      confirmations: 2,
    });
    const seen = await as<{ kind: string; actor_id: string | null }>(
      auditor,
      "select kind, actor_id from payment_transfer_events where transfer_id = $1",
      [id],
    );
    // The server found it by itself, and a person compared the amount.
    expect(seen.find(({ kind }) => kind === "confirmed")!.actor_id).toBeNull();
    expect(seen.find(({ kind }) => kind === "checked")!.actor_id).toBe(owner.id);
  });

  it("is numbered, and says why it ended", async () => {
    const item = await authorised();
    await release(await start(item), "declined");
    const second = await start(item);
    await release(second, "not_asked", "no_gas");
    expect(await read(second)).toMatchObject({
      number: 2,
      status: "released",
      ended_because: "not_asked",
      problem: "no_gas",
    });
    expect((await read(second)).ended_at).not.toBeNull();
    // Codes only, so that no message with an amount or an address can end up here.
    await expect(release(await start(item), "not_asked", "Pia is owed 2.5")).rejects.toThrow();
  });

  it("cannot be moved to a state that does not follow, by any function", async () => {
    const item = await authorised();
    const id = await start(item);
    const force = (sql: string) =>
      db.query(`update payment_transfers set ${sql} where id = $1`, [id]);
    await settle(id, newHash());
    for (const wrong of [
      "status = 'sending'",
      "status = 'released'",
      "status = 'failed'",
      `tx_hash = '${newHash()}'`,
      "treasury_nonce = 9",
      `encrypted_amount = '${BALANCE}'`,
    ]) {
      await expect(force(wrong), wrong).rejects.toThrow("transfer_state");
    }
    await check(id);
    await expect(force("amount_checked_at = null")).rejects.toThrow("transfer_state");
    await expect(
      db.query(
        "insert into payment_transfers (item_id, status, treasury_nonce, recipient_balance) values ($1, 'confirmed', 1, $2)",
        [item, BALANCE],
      ),
    ).rejects.toThrow();
  });

  it("follows a transaction that the wallet sent again with a higher fee", async () => {
    const id = await start(await authorised());
    const [first, second] = [newHash(), newHash()];
    await record(id, first);
    await record(id, first);
    await settle(id, second);
    expect(await history(id)).toEqual(["started", "submitted", "replaced", "confirmed"]);
    const [entry] = await as<{ details: object }>(
      auditor,
      "select details from audit_log where action = 'payment.replaced' order by id desc limit 1",
    );
    expect(entry!.details).toMatchObject({ from: first, transaction: second });
  });
});

describe("a transaction that turns up after its attempt was given up", () => {
  it("counts, and nothing else can be sent", async () => {
    const item = await authorised();
    const id = await start(item);
    await release(id);
    await record(id, newHash());
    expect((await read(id)).status).toBe("submitted");
    await expect(start(item)).rejects.toThrow("transfer_exists");
    expect(await history(id)).toEqual(["started", "released", "found"]);
  });

  it("is kept and reported when another attempt is under way", async () => {
    const item = await authorised();
    const first = await start(item);
    await release(first);
    const second = await start(item);
    const late = newHash();
    await record(first, late);
    expect((await read(first)).status).toBe("extra");
    await settle(first, late);
    expect(await read(first)).toMatchObject({ status: "extra", tx_hash: late, log_index: 4 });
    await expect(settle(first, late)).rejects.toThrow("transfer_settled");
    expect(
      await as(
        owner,
        "select 1 from notifications where kind = 'payment.extra' and created_at > now() - interval '1 minute'",
      ),
    ).not.toEqual([]);

    // The second attempt ends without a transfer, so the first is the one that paid them.
    await release(second, "declined");
    expect((await read(first)).status).toBe("submitted");
    await expect(start(item)).rejects.toThrow("transfer_exists");
    await settle(first, late);
    await check(first);
    expect((await read(first)).status).toBe("confirmed");
  });

  it("stops a third attempt while two may have arrived", async () => {
    const item = await authorised();
    const first = await start(item);
    await release(first);
    const second = await start(item);
    await record(first, newHash());
    await settle(second, newHash());
    // Even the second one moving nothing does not reopen it: the first may have paid.
    await check(second, false);
    await expect(start(item)).rejects.toThrow("transfer_exists");
  });

  it("is looked for again before the wallet is asked, unless the wallet itself said no", async () => {
    const item = await authorised();
    const earlier = () => server<{ id: string }>("select earlier_attempts($1) as id", [item]);
    await release(await start(item), "declined");
    await release(await start(item), "not_asked");
    expect(await earlier()).toEqual([]);
    await release(await start(item));
    expect(await earlier()).toHaveLength(1);
  });
});

describe("two attempts that look the same in a block", () => {
  const found = (id: string, hash: string) =>
    server("select record_transfer(null, $1, $2, true)", [id, hash]);

  it("are not mixed up while the newer one has not said what it sent", async () => {
    const item = await authorised();
    const first = await start(item);
    await release(first);
    const second = await start(item);
    const hash = newHash();
    await expect(found(first, hash)).rejects.toThrow("sibling_waiting");
    await record(second, hash);
    await expect(found(first, hash)).rejects.toThrow("transaction_used");
    // Another one can only be the first attempt's.
    await found(first, newHash());
    expect((await read(first)).status).toBe("extra");
  });
});

describe("checking on chain by itself", () => {
  const due = () => db.query<{ id: string }>("select id from private.due_transfers()");
  const old = (id: string, minutes: number) =>
    db.exec(
      `alter table payment_transfers disable trigger payment_transfers_guard;
       update payment_transfers set started_at = now() - interval '${minutes} minutes' where id = '${id}';
       alter table payment_transfers enable trigger payment_transfers_guard;`,
    );
  const ticket = async () => {
    await db.query("select private.call_reconciler()");
    const { rows } = await db.query<{ ticket: string }>("select ticket from private.reconciler");
    return rows[0]!.ticket;
  };
  const claim = (given: string) =>
    server<{ t: Row & { id: string } }>("select claim_reconciliation($1, 10) as t", [given]);

  beforeAll(async () => {
    await db.exec("update payment_transfers set looked_at = now()");
  });

  it("waits a moment for a wallet that has not answered", async () => {
    const id = await start(await authorised(), "https://confpay.example/");
    expect((await due()).rows).toEqual([]);
    await old(id, 3);
    expect((await due()).rows).toEqual([{ id }]);
    await server("select note_look($1, null, null, null, 500)", [id]);
    expect((await due()).rows).toEqual([]);
    expect((await read(id)).searched_block).toBe(500);
    await release(id, "declined");
  });

  it("keeps an eye on what someone gave up, unless the wallet itself said no", async () => {
    const item = await authorised();
    const given = await start(item);
    await release(given);
    await release(await start(await authorised()), "declined");
    expect((await due()).rows).toEqual([{ id: given }]);
    // Not while another attempt is waiting for its wallet: they could not be told apart.
    const next = await start(item);
    expect((await due()).rows).toEqual([]);
    await release(next, "declined");
    await server("select note_look($1)", [given]);
  });

  it("answers only to a ticket that the database has just given out, once", async () => {
    const id = await start(await authorised());
    await record(id, newHash());
    const { rows } = await db.query("select private.call_reconciler() as said");
    // The test database has no pg_net.
    expect(rows).toEqual([{ said: "cannot call" }]);
    await expect(claim("guess")).rejects.toThrow("ticket_refused");
    const given = await ticket();
    const claimed = await claim(given);
    expect(claimed.map(({ t }) => t.id)).toEqual([id]);
    expect(claimed[0]!.t).toMatchObject({ status: "submitted", treasury_nonce: 5 });
    await expect(claim(given)).rejects.toThrow("ticket_refused");
    // Looked at a moment ago, so there is nothing to ask for.
    expect((await db.query("select private.call_reconciler() as said")).rows).toEqual([
      { said: "nothing due" },
    ]);
  });

  it("is out of reach for everyone who is signed in", async () => {
    for (const call of [
      "claim_reconciliation('x', 1)",
      "earlier_attempts(gen_random_uuid())",
      "note_look(gen_random_uuid())",
      "settle_transfer(null, gen_random_uuid(), 'x')",
      "mark_transfer(null, gen_random_uuid(), 'signing')",
    ]) {
      await expect(as(owner, `select ${call}`), call).rejects.toThrow("permission denied");
    }
    expect(await as(owner, "select * from reconciler_state()")).toHaveLength(1);
    await expect(as(null, "select * from reconciler_state()")).rejects.toThrow("permission denied");
  });
});

it("shows what happened to the employer side only", async () => {
  const count = async (who: Person) =>
    (await as<{ n: number }>(who, "select count(*)::int as n from payment_transfer_events"))[0]!.n;
  expect(await count(auditor)).toBeGreaterThan(10);
  for (const who of [colleague, payee, outsider]) expect(await count(who)).toBe(0);
  await expect(as(owner, "delete from payment_transfer_events where true")).rejects.toThrow(
    "permission denied",
  );
});

it("writes who did what in the activity log, and no amounts", async () => {
  const entries = await as<{ action: string }>(
    auditor,
    "select * from audit_log where action like 'payment.%'",
  );
  const actions = new Set(entries.map(({ action }) => action));
  for (const action of ["sent", "released", "found", "replaced", "checked", "extra"]) {
    expect(actions).toContain(`payment.${action}`);
  }
  expect(JSON.stringify(entries)).not.toContain("2500000");
});

it("can be undone and done again, on payments that exist", async () => {
  const MIGRATION = "20270102000000_payment_execution.sql";
  const other = await migratedDatabase("20270102");
  await runFile(other, `migrations/${MIGRATION}`);
  await runFile(other, `rollback/${MIGRATION}`);
  await runFile(other, `migrations/${MIGRATION}`);
});
