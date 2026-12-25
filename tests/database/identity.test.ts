import { describe, expect, it } from "vitest";
import { createDatabase, migratedDatabase, type Person, runFile } from "./harness";

const { db, person, as, server, newAddress } = await createDatabase();

const createOrganisation = async (owner: Person) =>
  (await as<{ id: string }>(owner, "select create_organisation('Acme', 'test') as id"))[0]!.id;

const nonce = () => crypto.randomUUID().replaceAll("-", "");
const issue = async (address: string, visitor: string = nonce()) =>
  (
    await server<{ id: string }>("select id from issue_wallet_challenge($1, 'sign_in', $2, $3)", [
      nonce(),
      address,
      visitor,
    ])
  )[0]!.id;
const consume = (id: string, purpose = "sign_in") =>
  server("select * from consume_wallet_challenge($1, $2)", [id, purpose]);

const link = (who: Person, address: string) =>
  server("select link_wallet($1, $2, $3, 'externally_owned')", [who.id, who.session, address]);
const walletsOf = (who: Person) =>
  as<{ id: string; address: string; status: string; is_primary: boolean }>(
    who,
    "select id, address, status, is_primary from wallets order by address",
  );

describe("challenges", () => {
  it("work once, even when used twice at the same moment", async () => {
    const id = await issue(newAddress());
    const results = await Promise.allSettled([consume(id), consume(id)]);
    expect(results.map(({ status }) => status).sort()).toEqual(["fulfilled", "rejected"]);
    await expect(consume(id)).rejects.toThrow("challenge_used");
  });

  it("expire", async () => {
    const id = await issue(newAddress());
    await db.query("update wallet_challenges set expires_at = now() where id = $1", [id]);
    await expect(consume(id)).rejects.toThrow("challenge_expired");
  });

  it("cannot be used for something else", async () => {
    const id = await issue(newAddress());
    await expect(consume(id, "treasury")).rejects.toThrow("challenge_invalid");
    await expect(consume(crypto.randomUUID())).rejects.toThrow("challenge_invalid");
  });

  it("are limited per visitor", async () => {
    for (let i = 0; i < 30; i++) await issue(newAddress(), "one-visitor");
    await expect(issue(newAddress(), "one-visitor")).rejects.toThrow("too_many_challenges");
    await issue(newAddress(), "another-visitor");
  });
});

describe("sessions", () => {
  const seen = (who: Omit<Person, "wallet">) => as(who, "select id from profiles");

  it("count for nothing without a wallet signature behind them", async () => {
    const someone = await person();
    expect(await seen(someone)).toHaveLength(1);
    // The same account, signed in to Supabase with a password or an email link.
    const other = { id: someone.id, session: crypto.randomUUID() };
    expect(await seen(other)).toEqual([]);
    await expect(as(other, "select create_organisation('Ghost', 'test')")).rejects.toThrow(
      "authentication_required",
    );
  });

  it("belong to one person", async () => {
    const [a, b] = [await person(), await person()];
    expect(await seen({ id: b.id, session: a.session })).toEqual([]);
  });

  it("expire", async () => {
    const someone = await person();
    await db.query("update wallet_sessions set expires_at = now() where session_id = $1", [
      someone.session,
    ]);
    expect(await seen(someone)).toEqual([]);
  });

  it("end at once, here or everywhere", async () => {
    const here = await person();
    const there = { ...here, session: crypto.randomUUID() };
    await server("select start_wallet_session($1, $2, $3)", [there.session, here.id, here.wallet]);
    await as(here, "select end_wallet_sessions(false)");
    expect(await seen(here)).toEqual([]);
    expect(await seen(there)).toHaveLength(1);
    const third = { ...here, session: crypto.randomUUID() };
    await server("select start_wallet_session($1, $2, $3)", [third.session, here.id, here.wallet]);
    await as(there, "select end_wallet_sessions(true)");
    expect(await seen(third)).toEqual([]);
  });
});

describe("wallets", () => {
  it("belong to one account at a time", async () => {
    const [a, b] = [await person(), await person()];
    await expect(link(b, a.wallet)).rejects.toThrow("wallet_taken");
    await expect(link(b, a.wallet.toUpperCase().replace("0X", "0x"))).rejects.toThrow(
      "wallet_taken",
    );
    await expect(link(a, a.wallet)).rejects.toThrow("wallet_linked");
    expect(await walletsOf(b)).toHaveLength(1);
  });

  it("can be several for one person, with one primary", async () => {
    const someone = await person();
    const second = newAddress();
    await link(someone, second);
    const [first, added] = await walletsOf(someone);
    expect([first!.is_primary, added!.is_primary]).toEqual([true, false]);
    await as(someone, "select set_primary_wallet($1)", [added!.id]);
    expect((await walletsOf(someone)).map((wallet) => wallet.is_primary)).toEqual([false, true]);
    expect(await server("select wallet_account($1) as id", [second])).toEqual([{ id: someone.id }]);
  });

  it("need a recent signature to change", async () => {
    const someone = await person();
    await link(someone, newAddress());
    await db.query(
      "update wallet_sessions set signed_in_at = now() - interval '16 minutes' where session_id = $1",
      [someone.session],
    );
    await expect(link(someone, newAddress())).rejects.toThrow("sign_in_again");
    const [, added] = await walletsOf(someone);
    await expect(as(someone, "select remove_wallet($1)", [added!.id])).rejects.toThrow(
      "sign_in_again",
    );
  });

  it("lose their sessions when removed, and can then join another account", async () => {
    const someone = await person();
    const second = newAddress();
    await link(someone, second);
    const elsewhere = { ...someone, session: crypto.randomUUID() };
    await server("select start_wallet_session($1, $2, $3)", [
      elsewhere.session,
      someone.id,
      second,
    ]);
    const [first, added] = await walletsOf(someone);
    await expect(as(someone, "select remove_wallet($1)", [first!.id])).rejects.toThrow(
      "wallet_in_session",
    );
    await as(someone, "select remove_wallet($1)", [added!.id]);
    expect(await as(elsewhere, "select id from profiles")).toEqual([]);
    await expect(
      server("select start_wallet_session($1, $2, $3)", [crypto.randomUUID(), someone.id, second]),
    ).rejects.toThrow("not_allowed");

    const other = await person();
    await link(other, second);
    expect(await server("select wallet_account($1) as id", [second])).toEqual([{ id: other.id }]);
  });

  it("cannot be removed while pay goes to them", async () => {
    const someone = await person();
    await link(someone, newAddress());
    const [, added] = await walletsOf(someone);
    await as(someone, "select set_payout_wallet($1)", [added!.id]);
    await expect(as(someone, "select remove_wallet($1)", [added!.id])).rejects.toThrow(
      "wallet_receives_pay",
    );
  });

  it("are private, and grant no access to an organisation", async () => {
    const [owner, outsider] = [await person(), await person()];
    const acme = await createOrganisation(owner);
    expect(await as(outsider, "select id from organisations")).toEqual([]);
    const [invitation] = await as<{ id: string }>(
      owner,
      "select create_invitation($1, $2, 'employee') as id",
      [acme, outsider.wallet],
    );
    await as(outsider, "select * from accept_invitation($1)", [invitation!.id]);
    await link(outsider, newAddress());
    // An employer sees the wallet they invited, not the others.
    expect(
      await as(owner, "select address from wallets where user_id = $1", [outsider.id]),
    ).toEqual([]);
    expect(
      await as(owner, "select wallet_address from organisation_members where user_id = $1", [
        outsider.id,
      ]),
    ).toEqual([{ wallet_address: outsider.wallet }]);
  });
});

describe("the server's functions", () => {
  it("are closed to everyone else", async () => {
    const someone = await person();
    for (const call of [
      `issue_wallet_challenge('${nonce()}', 'sign_in', '${someone.wallet}', 'x')`,
      `consume_wallet_challenge('${crypto.randomUUID()}', 'sign_in')`,
      `wallet_account('${someone.wallet}')`,
      `verify_wallet('${someone.id}', '${newAddress()}', 'externally_owned')`,
      `start_wallet_session('${crypto.randomUUID()}', '${someone.id}', '${someone.wallet}')`,
      `link_wallet('${someone.id}', '${someone.session}', '${newAddress()}', 'externally_owned')`,
      `save_treasury_wallet('${someone.id}', '${someone.id}', '${newAddress()}', 'externally_owned')`,
      `authorise_payment('${someone.id}', '${someone.id}', '${someone.wallet}', 'x', 'x')`,
    ]) {
      for (const caller of [someone, null]) {
        await expect(as(caller, `select ${call}`), call).rejects.toThrow(/permission denied/);
      }
    }
    for (const attempt of [
      "select * from wallet_challenges",
      `insert into wallet_sessions (session_id, user_id, wallet_id) select gen_random_uuid(), user_id, id from wallets`,
      `insert into wallets (user_id, address, kind, verified_at) values ('${someone.id}', '${newAddress()}', 'externally_owned', now())`,
      "update wallets set address = address",
      "update wallet_sessions set expires_at = 'infinity'",
      "update profiles set email = 'someone@else.com'",
    ]) {
      await expect(as(someone, attempt), attempt).rejects.toThrow(/permission denied/);
    }
  });
});

describe("optional email", () => {
  it("appears once confirmed and gives nothing", async () => {
    const someone = await person();
    await db.query("update auth.users set email = 'me@example.com' where id = $1", [someone.id]);
    expect(await as(someone, "select email from profiles")).toEqual([{ email: "me@example.com" }]);
    expect(await as(someone, "select * from member_roles")).toEqual([]);
    await db.query("update auth.users set email = id || '@wallet.invalid' where id = $1", [
      someone.id,
    ]);
    expect(await as(someone, "select email from profiles")).toEqual([{ email: null }]);
  });
});

describe("the migration", () => {
  const MIGRATION = "20261227000000_wallet_identity.sql";
  const owner = "00000000-0000-4000-8000-000000000001";
  const employee = "00000000-0000-4000-8000-000000000002";
  const asOwner = `select set_config('request.jwt.claims', '{"sub":"${owner}"}', false);`;

  async function oldDatabase() {
    const old = await migratedDatabase(MIGRATION);
    await old.exec(`
      insert into auth.users values
        ('${owner}', 'owner@example.com', now(), '{"full_name":"Olu"}'),
        ('${employee}', 'worker@example.com', now(), '{"full_name":"Wren"}');
      ${asOwner}
      select create_organisation('Acme');
      insert into organisation_members (organisation_id, user_id) select id, '${employee}' from organisations;
      insert into member_roles (organisation_id, user_id, role) select id, '${employee}', 'employee' from organisations;
      insert into personal_wallets (user_id, address) values ('${employee}', '${newAddress()}');
      insert into organisation_wallets (organisation_id, address) select id, '${newAddress()}' from organisations;
      select create_invitation(id, 'new@example.com', 'auditor') from organisations;
    `);
    return old;
  }

  /** Everything the API and its access rules are made of. */
  const shape = async (from: typeof db) =>
    (
      await from.query<{ line: string }>(`
        select 'column ' || table_name || '.' || column_name || ' ' || data_type || ' ' || is_nullable as line
          from information_schema.columns where table_schema = 'public'
        union all select 'policy ' || tablename || ' ' || policyname || ' ' || cmd || ' ' ||
          coalesce(qual, '') || ' ' || coalesce(with_check, '') from pg_policies
        union all select 'function ' || p.oid::regprocedure || ' ' || coalesce(p.proacl::text, '') || md5(prosrc)
          from pg_proc p where pronamespace in ('public'::regnamespace, 'private'::regnamespace)
        union all select 'trigger ' || tgrelid::regclass || ' ' || tgname from pg_trigger where not tgisinternal
        union all select 'index ' || indexname || ' ' || indexdef from pg_indexes where schemaname = 'public'
        union all select 'grant ' || table_name || '.' || column_name || ' ' || grantee || ' ' || privilege_type
          from information_schema.column_privileges where table_schema = 'public' and grantee in ('anon', 'authenticated')
        order by 1`)
    ).rows.map(({ line }) => line);

  it("keeps people, roles, wallets and history, and hands an old account to a wallet", async () => {
    const old = await oldDatabase();
    const before = await old.query("select * from member_roles order by user_id");
    const history = await old.query("select id, action, actor_email, details from audit_log");
    await runFile(old, `migrations/${MIGRATION}`);
    expect((await old.query("select * from member_roles order by user_id")).rows).toEqual(
      before.rows,
    );
    const kept = await old.query(
      "select id, action, actor_email, details from audit_log order by id",
    );
    expect(kept.rows.slice(0, history.rows.length)).toEqual(history.rows);
    expect((await old.query("select address, verified_at from treasury_wallets")).rows).toEqual([
      { address: expect.any(String), verified_at: null },
    ]);
    expect((await old.query("select 1 from personal_wallets")).rows).toHaveLength(1);
    // Nobody is given a sign-in wallet on the strength of an address that was never proven here.
    expect((await old.query("select 1 from wallets")).rows).toEqual([]);
    expect((await old.query("select 1 from invitations where revoked_at is null")).rows).toEqual(
      [],
    );

    const address = newAddress();
    await old.exec(`select private.assign_wallet_to_account('Owner@example.com', '${address}')`);
    expect((await old.query("select wallet_account($1) as id", [address])).rows).toEqual([
      { id: owner },
    ]);
    // A note from the operator is not enough: the wallet still has to sign.
    await expect(
      old.query("select start_wallet_session(gen_random_uuid(), $1, $2)", [owner, address]),
    ).rejects.toThrow("not_allowed");
    await old.query("select verify_wallet($1, $2, 'externally_owned')", [owner, address]);
    await old.query("select start_wallet_session(gen_random_uuid(), $1, $2)", [owner, address]);
  });

  it("can be undone", async () => {
    const old = await oldDatabase();
    const before = await shape(old);
    const roles = await old.query("select * from member_roles order by user_id");
    await runFile(old, `migrations/${MIGRATION}`);
    await runFile(old, `rollback/${MIGRATION}`);
    expect(await shape(old)).toEqual(before);
    expect((await old.query("select * from member_roles order by user_id")).rows).toEqual(
      roles.rows,
    );
    await old.exec(`${asOwner} select create_organisation('Again');`);
  });
});
