import { createHash, randomUUID } from "node:crypto";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createDatabase, migratedDatabase, type Person, runFile } from "./harness";
import { day, type Firm, payroll, sealed } from "./payroll-fixtures";

const database = await createDatabase();
const { db, person, as, server, newAddress } = database;
const { firm, join, run, start, record, settle, check, pay } = payroll(database);

const hash = (text: string) => createHash("sha256").update(text).digest("hex");
const REFRESH = sealed("r");
let acme: Firm, globex: Firm;
/** Ada works for both, Ben for Acme alone. Cleo keeps Acme's payroll, Dan is its auditor. */
let ada: Person, ben: Person, cleo: Person, dan: Person;

const connect = (at: Firm, address = "pay@example.com", refresh = REFRESH, subject = address) =>
  server<{ old: string | null }>(
    "select save_mail_connection($1, $2, $3, $4, $5, $6, now() + interval '1 hour', 'https://confpay.example/') as old",
    [at.owner.id, at.id, address, subject, refresh, sealed("x")],
  );
const confirmAddress = (who: Person, address: string | null) =>
  db.query("update auth.users set email = $1 where id = $2", [
    address ?? `${who.id}@wallet.invalid`,
    who.id,
  ]);
const choose = (who: Person, change: string) =>
  as(who, `update user_settings set ${change} where user_id = $1`, [who.id]);

type Message = {
  id: string;
  kind: string;
  user_id: string | null;
  recipient: string;
  status: string;
  error_code: string | null;
  attempts: number;
  address: string | null;
  details: Record<string, string>;
};
const messages = async (kind = "%") =>
  (
    await db.query<Message>("select * from mail_messages where kind like $1 order by created_at", [
      kind,
    ])
  ).rows;
const claim = () =>
  server<{ message_id: string; organisation_id: string }>("select * from claim_mail(100)");
type Letter = {
  kind: string;
  to: string;
  name: string | null;
  organisation: string;
  workspace: string;
  by: string | null;
  invitation: { id: string; wallet: string } | null;
  announcement: { title: string; body: string } | null;
};
const open = async (id: string) =>
  (await server<{ letter: Letter | null }>("select start_mail($1) as letter", [id]))[0]!.letter;
const finish = (id: string, result: string, wait = 0) =>
  server<{ outcome: string }>("select finish_mail($1, $2, null, 'g1', $3) as outcome", [
    id,
    result,
    wait,
  ]);
/** Sends everything that may go out now, and gives what each message was made from. */
async function deliver() {
  const letters: Letter[] = [];
  for (const { message_id } of await claim()) {
    const letter = await open(message_id);
    if (!letter) continue;
    letters.push(letter);
    await finish(message_id, "sent");
  }
  return letters;
}
/** Lets time pass for the queue. */
const wait = (interval: string) =>
  db.query(`update mail_messages set next_try_at = next_try_at - interval '${interval}',
    started_at = started_at - interval '${interval}', claimed_until = claimed_until - interval '${interval}',
    created_at = created_at - interval '${interval}'`);
const invite = async (at: Firm, wallet = newAddress(), role = "employee", by = at.owner) =>
  (
    await as<{ id: string }>(by, "select create_invitation($1, $2, $3) as id", [
      at.id,
      wallet,
      role,
    ])
  )[0]!.id;
const announce = async (at: Firm, audience = "everyone", byEmail = true, by = at.owner) =>
  (
    await as<{ id: string }>(
      by,
      "select post_announcement($1, 'Office closed', 'On Friday.', $2, $3) as id",
      [at.id, audience, byEmail],
    )
  )[0]!.id;

beforeAll(async () => {
  [ada, ben, cleo, dan] = [
    await person("Ada"),
    await person("Ben"),
    await person("Cleo"),
    await person("Dan"),
  ];
  acme = await firm("Acme");
  globex = await firm("Globex");
  await join(acme, ada);
  await join(acme, ben, "contractor");
  await join(globex, ada);
  await join(acme, cleo, "payroll_manager");
  await join(acme, dan, "auditor");
  for (const who of [ada, ben]) {
    await as(who, "select set_payout_wallet((select id from wallets where address = $1))", [
      who.wallet,
    ]);
  }
  await confirmAddress(ada, "ada@example.com");
});

beforeEach(async () => {
  await db.exec(
    "delete from mail_messages; delete from private.mail_connections; delete from announcements",
  );
  await connect(acme);
});

describe("the mailbox of an organisation", () => {
  it("can be connected by owners and admins, through one use of what they started", async () => {
    const begin = (who: Person, at: Firm, state: string) =>
      as(who, "select begin_mail_connection($1, $2, $3)", [at.id, hash(state), sealed("s")]);
    const take = (who: Person | null, state: string) =>
      as<{ organisation_id: string }>(who, "select * from take_mail_attempt($1)", [hash(state)]);

    for (const who of [ada, cleo, dan, globex.owner]) {
      await expect(begin(who, acme, "a")).rejects.toThrow("not_allowed");
    }
    await begin(acme.owner, acme, "one");
    expect(await take(acme.owner, "another")).toEqual([]);
    expect(await take(acme.owner, "one")).toMatchObject([{ organisation_id: acme.id }]);
    expect(await take(acme.owner, "one")).toEqual([]);

    // Someone else's browser brings it back: refused, and used up for good.
    await begin(acme.owner, acme, "two");
    expect(await take(globex.owner, "two")).toEqual([]);
    expect(await take(acme.owner, "two")).toEqual([]);
    // The same person, but another sign-in.
    await begin(acme.owner, acme, "three");
    const session = randomUUID();
    await server("select start_wallet_session($1, $2, $3)", [
      session,
      acme.owner.id,
      acme.owner.wallet,
    ]);
    expect(await take({ ...acme.owner, session }, "three")).toEqual([]);
    // Too late.
    await begin(acme.owner, acme, "four");
    await db.exec("update private.mail_attempts set expires_at = now()");
    expect(await take(acme.owner, "four")).toEqual([]);
    await expect(take(null, "five")).rejects.toThrow("permission denied");
  });

  it("never shows its keys to anyone who is signed in", async () => {
    for (const who of [acme.owner, ada, globex.owner]) {
      for (const read of [
        "select * from private.mail_connections",
        "select * from private.mail_attempts",
        "select * from private.address_checks",
        "select address, details from mail_messages",
        "select * from open_mail_connection($1)",
        "select save_mail_connection($1, $1, 'a', 'b', 'c', 'd', now(), '')",
        "select end_mail_connection($1, $1)",
        "select break_mail_connection($1, 'a', 'revoked')",
        "select * from claim_mail(5)",
        "select start_mail($1)",
      ]) {
        await expect(as(who, read, read.includes("$1") ? [acme.id] : [])).rejects.toThrow(
          "permission denied",
        );
      }
    }
    const [status] = await as<Record<string, unknown>>(
      acme.owner,
      "select * from mail_status($1)",
      [acme.id],
    );
    expect(status).toMatchObject({
      state: "connected",
      address: "pay@example.com",
      may_send: true,
    });
    expect(JSON.stringify(status)).not.toContain(REFRESH);
    // Others on the team learn that it works, not whose account it is.
    expect(await as(dan, "select * from mail_status($1)", [acme.id])).toMatchObject([
      { state: "connected", address: null, connected_by: null, may_send: false },
    ]);
    for (const who of [ada, globex.owner]) {
      await expect(as(who, "select * from mail_status($1)", [acme.id])).rejects.toThrow(
        "not_allowed",
      );
    }
  });

  it("is saved for owners and admins only, even by the server", async () => {
    await expect(
      server("select save_mail_connection($1, $2, 'a@b.co', 's', $3, $3, now(), '')", [
        globex.owner.id,
        acme.id,
        REFRESH,
      ]),
    ).rejects.toThrow("not_allowed");
  });

  it("stops at once when Google says no, says so, and starts again when it is connected again", async () => {
    await announce(acme);
    expect(await messages()).toHaveLength(1);
    // An answer about a key that was replaced meanwhile changes nothing.
    await server("select break_mail_connection($1, $2, 'revoked')", [acme.id, sealed("q")]);
    expect(await as(acme.owner, "select state from mail_status($1)", [acme.id])).toEqual([
      { state: "connected" },
    ]);
    await server("select break_mail_connection($1, $2, 'revoked')", [acme.id, REFRESH]);
    expect(
      await as(acme.owner, "select state, because, address from mail_status($1)", [acme.id]),
    ).toEqual([{ state: "broken", because: "revoked", address: "pay@example.com" }]);
    expect(await server("select * from open_mail_connection($1)", [acme.id])).toEqual([]);
    expect(await claim()).toEqual([]);
    expect(await as(acme.owner, "select kind from notifications order by id desc limit 1")).toEqual(
      [{ kind: "security.mail_broken" }],
    );
    await expect(announce(acme)).rejects.toThrow("no_mailbox");
    await connect(acme);
    expect(await deliver()).toHaveLength(1);
  });

  it("forgets everything when it is disconnected", async () => {
    await announce(acme);
    const end = (who: Person) =>
      server<{ key: string }>("select end_mail_connection($1, $2) as key", [who.id, acme.id]);
    for (const who of [cleo, ada, globex.owner]) {
      await expect(end(who)).rejects.toThrow("not_allowed");
    }
    expect(await end(acme.owner)).toEqual([{ key: REFRESH }]);
    expect(await end(acme.owner)).toEqual([{ key: null }]);
    expect(await messages()).toMatchObject([{ status: "cancelled", error_code: "disconnected" }]);
    expect((await db.query("select 1 from private.mail_connections")).rows).toEqual([]);
  });

  it("is not ended at Google while another organisation uses the same account", async () => {
    await connect(globex);
    expect(
      await server("select end_mail_connection($1, $2) as key", [acme.owner.id, acme.id]),
    ).toEqual([{ key: null }]);
    expect(
      await server("select end_mail_connection($1, $2) as key", [globex.owner.id, globex.id]),
    ).toEqual([{ key: REFRESH }]);
    // Changing to another account hands back the first one.
    await connect(acme);
    expect(await connect(acme)).toEqual([{ old: null }]);
    expect(await connect(acme, "other@example.com", sealed("t"))).toEqual([{ old: REFRESH }]);
  });
});

describe("an invitation by email", () => {
  const send = (who: Person, id: string, to: string | null = "new@example.com") =>
    as<{ id: string }>(who, "select email_invitation($1, $2) as id", [id, to]);

  it("carries the wallet it is for, to one address, and is still bound to that wallet", async () => {
    const guest = await person();
    const id = await invite(acme, guest.wallet);
    await send(acme.owner, id, " New@Example.com ");
    expect(await messages()).toMatchObject([
      { kind: "invitation", recipient: "n•••@example.com", address: "new@example.com" },
    ]);
    const [letter] = await deliver();
    expect(letter).toMatchObject({
      to: "new@example.com",
      organisation: "Acme",
      invitation: { id, wallet: guest.wallet },
    });
    // The address is not kept once it is sent.
    expect(await messages()).toMatchObject([{ status: "sent", address: null }]);
    await expect(as(ben, "select * from accept_invitation($1)", [id])).rejects.toThrow();
    await as(guest, "select * from accept_invitation($1)", [id]);
    await as(acme.owner, "select remove_member_role($1, $2, 'employee')", [acme.id, guest.id]);
  });

  it("follows who may send, and who may invite", async () => {
    const id = await invite(acme, newAddress(), "employee", cleo);
    for (const who of [cleo, dan, ada, globex.owner]) {
      await expect(send(who, id)).rejects.toThrow("not_allowed");
    }
    const rules = (who: Person, senders: string) =>
      as(who, "select change_mail_rules($1, $2, 3, null)", [acme.id, senders]);
    await expect(rules(cleo, "payroll")).rejects.toThrow("not_allowed");
    await rules(acme.owner, "payroll");
    await send(cleo, id);
    // Someone who keeps payroll cannot invite an admin, so not email such an invitation either.
    await expect(send(cleo, await invite(acme, newAddress(), "admin"))).rejects.toThrow(
      "not_allowed",
    );
    await rules(acme.owner, "managers");
  });

  it("is not sent to nonsense, after it is over, or again and again", async () => {
    const id = await invite(acme);
    for (const bad of ["x", "a@b", "a@b.co,c@d.co", "a@b.co\nBcc: x@y.co", "<a@b.co>", 'a"@b.co']) {
      await expect(send(acme.owner, id, bad)).rejects.toThrow("bad_address");
    }
    await expect(send(acme.owner, id, null)).rejects.toThrow("no_address");
    await send(acme.owner, id);
    await expect(send(acme.owner, id)).rejects.toThrow("just_emailed");
    for (let n = 0; n < 2; n++) {
      await deliver();
      await wait("6 minutes");
      await send(acme.owner, id);
    }
    await deliver();
    await wait("6 minutes");
    await expect(send(acme.owner, id)).rejects.toThrow("too_many_emails");

    const cancelled = await invite(acme);
    await send(acme.owner, cancelled);
    await as(acme.owner, "select revoke_invitation($1)", [cancelled]);
    expect(await deliver()).toEqual([]);
    expect((await messages()).at(-1)).toMatchObject({
      status: "cancelled",
      error_code: "outdated",
    });
    await expect(send(acme.owner, cancelled)).rejects.toThrow("invitation_closed");
  });

  it("needs a mailbox", async () => {
    await expect(send(globex.owner, await invite(globex))).rejects.toThrow("no_mailbox");
  });
});

describe("a notice by email", () => {
  it("goes to people with a confirmed address who want it, one message each, never with an amount", async () => {
    // Ben gave no address: he has the bell.
    const paid = await run(acme, [ada, ben]);
    const transfer = await start(acme, paid, ada);
    const other = await start(acme, paid, ben);
    await record(acme, transfer);
    await settle(acme, transfer);
    await check(acme, transfer);
    await settle(acme, other);
    await check(acme, other);
    const queued = await messages();
    expect(queued.map(({ kind }) => kind)).toEqual([
      "payday.approved",
      "payment.sending",
      "payment.received",
      "payslip.ready",
    ]);
    expect(queued.every(({ user_id }) => user_id === ada.id)).toBe(true);
    expect(JSON.stringify(queued)).not.toMatch(/1500000|2750000/);

    const letters = await deliver();
    // "On its way" waits, and by then it has arrived.
    expect(letters.map(({ kind }) => kind).sort()).toEqual(["payment.received", "payslip.ready"]);
    expect(letters.every(({ to, name }) => to === "ada@example.com" && name === "Ada")).toBe(true);
    await wait("6 minutes");
    expect(await deliver()).toEqual([]);
    expect(await messages("payment.sending")).toMatchObject([
      { status: "cancelled", error_code: "outdated" },
    ]);
  });

  it("says that a payment failed or is on its way only while that is so", async () => {
    const first = await run(acme, [ada]);
    const lost = await start(acme, first, ada);
    await record(acme, lost);
    await settle(acme, lost, false);
    expect((await messages("payment.%")).map(({ kind }) => kind)).toEqual([
      "payment.sending",
      "payment.failed",
    ]);
    // It is sent again and arrives before the email about the failure left.
    await pay(acme, first, ada);
    expect((await deliver()).map(({ kind }) => kind).sort()).toEqual([
      "payment.received",
      "payslip.ready",
    ]);

    const second = await run(acme, [ada]);
    await record(acme, await start(acme, second, ada));
    await wait("6 minutes");
    expect((await deliver()).map(({ kind }) => kind)).toContain("payment.sending");
  });

  it("asks for approval by name, and never after it was decided", async () => {
    const admin = await person("Finn");
    await join(acme, admin, "admin");
    await confirmAddress(admin, "finn@example.com");
    await run(acme, [ada], { until: "submitted" });
    expect(await deliver()).toMatchObject([
      {
        kind: "payment.requested",
        to: "finn@example.com",
        by: "Owner of Acme",
        workspace: "employer",
      },
    ]);
    await run(acme, [ada], { until: "approved" });
    expect((await deliver()).map(({ kind }) => kind)).not.toContain("payment.requested");
    await as(acme.owner, "select remove_member_role($1, $2, 'employer')", [acme.id, admin.id]);
  });

  it("follows what the person and the organisation switched off, up to the last moment", async () => {
    const quiet = async (prepare: () => Promise<unknown>, undo: () => Promise<unknown>) => {
      const id = await announce(acme);
      await prepare();
      expect(await deliver()).toEqual([]);
      expect(await messages()).toMatchObject([{ status: "cancelled", error_code: "switched_off" }]);
      await db.exec("delete from mail_messages");
      await announce(acme);
      expect(await messages()).toEqual([]);
      // Under the bell it always arrives.
      expect(
        await as(ada, "select 1 as told from notifications where details ->> 'announcement' = $1", [
          id,
        ]),
      ).toEqual([{ told: 1 }]);
      await undo();
      await db.exec("delete from announcements");
    };
    await quiet(
      () => choose(ada, "email_announcements = false"),
      () => choose(ada, "email_announcements = true"),
    );
    await quiet(
      () => choose(ada, "email_enabled = false"),
      () => choose(ada, "email_enabled = true"),
    );
    await quiet(
      () => confirmAddress(ada, null),
      () => confirmAddress(ada, "ada@example.com"),
    );
    const allow = (on: boolean) =>
      as(acme.owner, "select change_organisation_setting($1, 'email_announcements', $2)", [
        acme.id,
        on,
      ]);
    await quiet(
      () => allow(false),
      () => allow(true),
    );
  });

  it("can be wanted without the bell, and the other way round", async () => {
    await choose(ada, "app_payslips = false");
    await pay(acme, await run(acme, [ada]), ada);
    expect(await messages("payslip.ready")).toHaveLength(1);
    expect(
      await as(
        ada,
        "select 1 from notifications where kind = 'payslip.ready' and created_at = now()",
      ),
    ).toEqual([]);
    await choose(ada, "app_payslips = true");
  });

  it("about someone's own account is off until they ask for it, and no employer sees it listed", async () => {
    const change = async () => {
      const wallet = newAddress();
      await server("select link_wallet($1, $2, $3, 'externally_owned')", [
        ada.id,
        ada.session,
        wallet,
      ]);
    };
    await change();
    expect(await messages()).toEqual([]);
    await choose(ada, "email_security = true");
    await change();
    expect(await messages()).toMatchObject([{ kind: "security.wallet_added", user_id: ada.id }]);
    expect(await as(acme.owner, "select id from mail_messages")).toEqual([]);
    await choose(ada, "email_security = false");
  });

  it("never holds up a payment, whatever goes wrong with it", async () => {
    await db.exec(`create function public.fail_mail() returns trigger language plpgsql as
      $$ begin raise exception 'broken'; end $$;
      create trigger fail_mail before insert on mail_messages for each row execute function fail_mail()`);
    await pay(acme, await run(acme, [ada]), ada);
    expect(await as(ada, "select kind from notifications order by id desc limit 1")).toEqual([
      { kind: "payslip.ready" },
    ]);
    await db.exec("drop trigger fail_mail on mail_messages; drop function fail_mail()");
  });
});

describe("a payday reminder", () => {
  it("goes out as many days ahead as the organisation wants, once", async () => {
    await db.exec("update payroll_runs set announced_at = now()");
    const next = await run(acme, [ada, ben], { due: day(5), until: "approved" });
    await deliver();
    await db.query("select private.announce_paydays()");
    expect(await messages("payday.soon")).toEqual([]);
    await as(acme.owner, "select change_mail_rules($1, 'managers', 6, null)", [acme.id]);
    await db.query("select private.announce_paydays()");
    await db.query("select private.announce_paydays()");
    // However it is raised again, the same payday is the same message.
    await db.query("update payroll_runs set announced_at = null where id = $1", [next.id]);
    await db.exec("delete from notifications where kind = 'payday.soon'");
    await db.query("select private.announce_paydays()");
    expect(await messages("payday.soon")).toHaveLength(1);
    expect(await deliver()).toMatchObject([{ kind: "payday.soon", to: "ada@example.com" }]);
    await as(acme.owner, "select change_mail_rules($1, 'managers', 3, null)", [acme.id]);
  });

  it("can be sent earlier by hand, once, by those who may send email", async () => {
    const next = await run(acme, [ada, ben], { due: day(6), until: "approved" });
    const remind = (who: Person) => as(who, "select remind_of_payday($1)", [next.id]);
    for (const who of [cleo, dan, ada, globex.owner]) {
      await expect(remind(who)).rejects.toThrow("not_allowed");
    }
    const listed = async () =>
      (
        await as<{ run_id: string }>(acme.owner, "select * from upcoming_reminders($1)", [acme.id])
      ).find(({ run_id }) => run_id === next.id);
    expect(await listed()).toMatchObject({ reminded_at: null, people: 2, by_email: 1 });
    await remind(acme.owner);
    await expect(remind(acme.owner)).rejects.toThrow("already_reminded");
    expect(await messages("payday.soon")).toHaveLength(1);
    // Cancelled before it left.
    await as(acme.owner, "select cancel_payroll_run($1, 'Test')", [next.id]);
    expect((await deliver()).map(({ kind }) => kind)).not.toContain("payday.soon");
  });
});

describe("an announcement", () => {
  it("reaches the people it is for, and only they can read it", async () => {
    await confirmAddress(ben, "ben@example.com");
    expect(
      await as(acme.owner, "select * from announcement_reach($1) order by audience", [acme.id]),
    ).toEqual([
      { audience: "contractor", people: 1, by_email: 1 },
      { audience: "employee", people: 1, by_email: 1 },
      { audience: "everyone", people: 2, by_email: 2 },
    ]);
    await announce(acme, "contractor");
    expect(await deliver()).toMatchObject([
      { to: "ben@example.com", announcement: { title: "Office closed", body: "On Friday." } },
    ]);
    expect(await as(ada, "select id from announcements")).toEqual([]);
    expect(await as(ben, "select id from announcements")).toHaveLength(1);
    expect(await as(dan, "select id from announcements")).toHaveLength(1);
    await confirmAddress(ben, null);
  });

  it("stays in CONFPAY unless someone who may says otherwise", async () => {
    await announce(acme, "everyone", false);
    expect(await messages()).toEqual([]);
    await expect(announce(acme, "everyone", true, cleo)).rejects.toThrow("mail_not_allowed");
    await announce(acme, "everyone", false, cleo);
    await expect(announce(globex)).rejects.toThrow("no_mailbox");
  });

  it("that was taken back is not emailed any more", async () => {
    const id = await announce(acme);
    await as(acme.owner, "select remove_announcement($1)", [id]);
    expect(await deliver()).toEqual([]);
  });
});

describe("the queue", () => {
  it("gives a message to one worker, and sends it once", async () => {
    await announce(acme);
    const [first] = await claim();
    expect(await claim()).toEqual([]);
    expect(await open(first!.message_id)).not.toBeNull();
    expect(await open(first!.message_id)).toBeNull();
    await finish(first!.message_id, "sent");
    expect(await finish(first!.message_id, "retry")).toEqual([{ outcome: null }]);
    expect(await deliver()).toEqual([]);
  });

  it("gives back what a worker took and never started, but not what may have been sent", async () => {
    await announce(acme);
    await claim();
    await wait("3 minutes");
    const [again] = await claim();
    await open(again!.message_id);
    await wait("6 minutes");
    expect(await claim()).toEqual([]);
    expect(await messages()).toMatchObject([{ status: "unclear", error_code: "no_answer" }]);
  });

  it("tries again later and later, and gives up in the end", async () => {
    await announce(acme);
    const pauses = [];
    for (let attempt = 1; attempt <= 6; attempt++) {
      const [taken] = await claim();
      await open(taken!.message_id);
      const [answer] = await finish(taken!.message_id, "retry");
      if (attempt === 6) expect(answer).toEqual({ outcome: "failed" });
      else {
        expect(await claim()).toEqual([]);
        const [due] = (
          await db.query<{ minutes: number }>(
            "select round(extract(epoch from next_try_at - now()) / 60)::int as minutes from mail_messages",
          )
        ).rows;
        pauses.push(due!.minutes);
        await db.exec("update mail_messages set next_try_at = now()");
      }
    }
    expect(pauses).toEqual([1, 5, 20, 60, 180]);
    const [given] = await messages();
    await expect(as(ada, "select retry_mail($1)", [given!.id])).rejects.toThrow("not_allowed");
    await as(acme.owner, "select retry_mail($1)", [given!.id]);
    expect(await deliver()).toHaveLength(1);
  });

  it("waits as long as Google asks, and tells whoever invited someone when it gave up", async () => {
    const id = await invite(acme);
    await as(acme.owner, "select email_invitation($1, 'gone@example.com')", [id]);
    const [taken] = await claim();
    await open(taken!.message_id);
    await finish(taken!.message_id, "retry", 7200);
    await wait("90 minutes");
    expect(await claim()).toEqual([]);
    await wait("31 minutes");
    const [later] = await claim();
    await open(later!.message_id);
    await finish(later!.message_id, "failed");
    expect(
      await as(acme.owner, "select kind, details from notifications order by id desc limit 1"),
    ).toEqual([{ kind: "people.invitation_unsent", details: { to: "g•••@example.com" } }]);
  });

  it("rests while the mailbox is paused, and stops at the daily limit", async () => {
    await announce(acme);
    await server("select pause_mail($1, now() + interval '1 hour')", [acme.id]);
    expect(await claim()).toEqual([]);
    await db.exec("update private.mail_connections set paused_until = now()");
    await db.query(
      `insert into mail_messages (organisation_id, address, recipient, kind, idempotency_key, status, started_at)
       select $1, 'a@b.co', 'a', 'test', 'filler/' || n, 'sent', now() from generate_series(1, 400) n`,
      [acme.id],
    );
    expect(await claim()).toEqual([]);
  });

  it("does not deliver yesterday's news", async () => {
    await announce(acme);
    await wait("25 hours");
    expect(await claim()).toEqual([]);
    expect(await messages()).toMatchObject([{ status: "cancelled", error_code: "too_late" }]);
  });

  it("is seen by owners and admins of that organisation alone", async () => {
    await announce(acme);
    const see = (who: Person) => as(who, "select recipient, kind, status from mail_messages");
    expect(await see(acme.owner)).toEqual([
      { recipient: "Ada", kind: "announcement.posted", status: "waiting" },
    ]);
    for (const who of [ada, cleo, dan, globex.owner]) expect(await see(who)).toEqual([]);
    await expect(
      as(acme.owner, "insert into mail_messages (organisation_id) values ($1)", [acme.id]),
    ).rejects.toThrow("permission denied");
  });

  it("is only worked on with a ticket from the database, which works once", async () => {
    expect((await db.query("select private.call_mailer() as said")).rows).toEqual([
      { said: "nothing due" },
    ]);
    await announce(acme);
    expect((await db.query("select private.call_mailer() as said")).rows).toEqual([
      { said: "cannot call" },
    ]);
    const { ticket } = (await db.query<{ ticket: string }>("select ticket from private.mailer"))
      .rows[0]!;
    await expect(server("select accept_mail_ticket('x')")).rejects.toThrow("ticket_refused");
    await server("select accept_mail_ticket($1)", [ticket]);
    await expect(server("select accept_mail_ticket($1)", [ticket])).rejects.toThrow(
      "ticket_refused",
    );
  });

  it("tests a mailbox by writing to itself, five times an hour", async () => {
    const test = (who: Person) => as(who, "select send_test_mail($1)", [acme.id]);
    await expect(test(cleo)).rejects.toThrow("not_allowed");
    for (let n = 0; n < 5; n++) await test(acme.owner);
    await expect(test(acme.owner)).rejects.toThrow("too_many_emails");
    const letters = await deliver();
    expect(letters).toHaveLength(5);
    expect(letters[0]).toMatchObject({ kind: "test", to: "pay@example.com" });
  });

  it("forgets messages after 90 days", async () => {
    await announce(acme);
    await deliver();
    await wait("91 days");
    await db.query("select private.tidy_mail()");
    expect(await messages()).toEqual([]);
  });
});

describe("an address of one's own", () => {
  const begin = (who: Person, address: string, token: string) =>
    as<{ name: string }>(who, "select begin_address_check($1, $2, $3) as name", [
      address,
      hash(token),
      sealed("k"),
    ]);
  const take = (token: string) => server("select * from take_address_check($1)", [hash(token)]);

  it("is confirmed with the newest link, once", async () => {
    expect(await begin(ben, "Ben@example.com", "old")).toEqual([{ name: "Acme" }]);
    await begin(ben, "ben@example.com", "new");
    expect(await messages()).toMatchObject([{ status: "cancelled" }, { status: "waiting" }]);
    expect(await deliver()).toMatchObject([{ kind: "address.check", to: "ben@example.com" }]);
    // What the link holds is not kept after it was sent.
    expect((await messages()).some(({ details }) => "token" in details)).toBe(false);
    expect(await take("old")).toEqual([]);
    expect(await take("new")).toEqual([{ user_id: ben.id, address: "ben@example.com" }]);
    expect(await take("new")).toEqual([]);
  });

  it("switches notices on once it is confirmed", async () => {
    expect(await as(ben, "select email_enabled from user_settings")).toEqual([
      { email_enabled: true },
    ]);
    const fay = await person("Fay");
    await confirmAddress(fay, "fay@example.com");
    expect(await as(fay, "select email_enabled, email_security from user_settings")).toEqual([
      { email_enabled: true, email_security: false },
    ]);
  });

  it("cannot be used to pester someone, or without a mailbox", async () => {
    for (let n = 0; n < 3; n++) await begin(ben, "victim@example.com", `v${n}`);
    await expect(begin(ada, "victim@example.com", "v4")).rejects.toThrow("too_many_emails");
    for (let n = 0; n < 2; n++) await begin(ben, `b${n}@example.com`, `b${n}`);
    await expect(begin(ben, "b3@example.com", "b3")).rejects.toThrow("too_many_emails");
    await expect(begin(await person(), "x@example.com", "x")).rejects.toThrow("no_mailbox");
  });
});

describe("a message drafted by the copilot", () => {
  const draft = async (who: Person) => {
    const [request] = await as<{ id: string }>(
      who,
      "select start_copilot_request($1, $2, false) as id",
      [acme.id, randomUUID()],
    );
    const [action] = await as<{ id: string }>(
      who,
      "select record_copilot_action($1, 'create_message_draft', 'done', '{}', $2) as id",
      [request!.id, sealed("d")],
    );
    return action!.id;
  };
  const claimDraft = (who: Person, id: string) =>
    as(who, "select claim_copilot_proposal($1)", [id]);
  const settleDraft = (who: Person, id: string, announcement: string | null, note = false) =>
    as(who, "select settle_copilot_proposal($1, 'confirmed', null, $2, $3)", [
      id,
      announcement,
      note,
    ]);

  it("sends nothing by itself, and is confirmed only with what someone posted", async () => {
    const id = await draft(acme.owner);
    expect(await messages()).toEqual([]);
    await expect(settleDraft(acme.owner, id, null)).rejects.toThrow("proposal_decided");
    await claimDraft(acme.owner, id);
    await expect(settleDraft(acme.owner, id, randomUUID())).rejects.toThrow("not_allowed");
    await expect(settleDraft(acme.owner, id, null, true)).rejects.toThrow("not_allowed");
    await settleDraft(acme.owner, id, await announce(acme));
    await expect(claimDraft(acme.owner, id)).rejects.toThrow("proposal_decided");
  });

  it("is for people who may write to everyone", async () => {
    await expect(draft(dan)).rejects.toThrow("not_allowed");
    await draft(cleo);
  });
});

it("can be undone and done again, and leaves everything as it was", async () => {
  await runFile(db, "rollback/20270104000000_mail.sql");
  expect(await as(ada, "select kind from notifications where kind = 'payslip.ready'")).not.toEqual(
    [],
  );
  await runFile(db, "migrations/20270104000000_mail.sql");
  await connect(acme);

  const fresh = await migratedDatabase("20270104");
  const plain = await migratedDatabase("20270104");
  await runFile(fresh, "migrations/20270104000000_mail.sql");
  await runFile(fresh, "rollback/20270104000000_mail.sql");
  for (const question of [
    `select n.nspname || '.' || p.proname as name, pg_get_functiondef(p.oid) as body, p.proacl::text
     from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where n.nspname in ('public', 'private') order by 1, 2`,
    `select table_schema, table_name, column_name, data_type, column_default from information_schema.columns
     where table_schema in ('public', 'private') order by 1, 2, 3`,
    "select tablename, policyname, qual, with_check from pg_policies order by 1, 2",
    `select table_name, grantee, privilege_type from information_schema.table_privileges
     where table_schema = 'public' order by 1, 2, 3`,
  ]) {
    expect((await fresh.query(question)).rows).toEqual((await plain.query(question)).rows);
  }
});
