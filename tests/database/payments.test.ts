import { beforeAll, describe, expect, it } from "vitest";
import type { MemberRole } from "@/features/access/roles";
import { createDatabase, migratedDatabase, type Person, runFile } from "./harness";

const { db, person, as, server, newAddress } = await createDatabase();
const HASH = `0x${"ab".repeat(32)}`;
const SALT = `0x${"cd".repeat(32)}`;
const TEAM = ["admin", "payroll_manager", "auditor", "employee"] as const;
const team = {} as Record<MemberRole, Person>;
let acme: string;

const request = async (by: Person, items: object[] = [pay(team.employee)]) =>
  (
    await as<{ id: string }>(by, "select request_payment($1, 'December', $2, $3, $4) as id", [
      acme,
      HASH,
      SALT,
      JSON.stringify(items),
    ])
  )[0]!.id;
const pay = (to: Person, amount = "2500000000", address = to.wallet) => ({
  recipient: to.id,
  address,
  amount,
});
/** Chooses the wallet someone signed in with as the one they are paid to. */
const choosePayWallet = (who: Person) =>
  as(who, "select set_payout_wallet((select id from wallets where address = $1))", [who.wallet]);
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
  await choosePayWallet(team.employee);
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

describe("what a payment pays", () => {
  it("is only people here, at the wallet they chose, and never the treasury", async () => {
    const stranger = await person("Stranger");
    await choosePayWallet(stranger);
    for (const items of [
      [pay(stranger)],
      [pay(team.employee, "1", newAddress())],
      [pay(team.owner)],
    ]) {
      await expect(request(team.owner, items)).rejects.toThrow("recipient_unverified");
    }
    await expect(request(team.owner, [pay(team.employee, "0")])).rejects.toThrow();
    await expect(request(team.owner, [])).rejects.toThrow();
    // Twice in one payment would be a mistake, whatever the amounts.
    await expect(request(team.owner, [pay(team.employee), pay(team.employee)])).rejects.toThrow();

    const [{ address }] = (await as(team.owner, "select address from treasury_wallets")) as [
      { address: string },
    ];
    await treasury(team.owner, team.employee.wallet);
    await expect(request(team.owner)).rejects.toThrow("recipient_is_treasury");
    await treasury(team.owner, address);
  });

  it("is readable by the employer side only, and changeable by nobody", async () => {
    const id = await request(team.owner);
    const read = "select amount from payment_items where request_id = $1";
    expect(await as(team.auditor, read, [id])).toEqual([{ amount: 2_500_000_000 }]);
    expect(await as(team.employee, read, [id])).toEqual([]);
    expect(await as(await person(), read, [id])).toEqual([]);
    await expect(as(team.owner, "update payment_items set amount = 1")).rejects.toThrow(
      "permission denied",
    );
  });
});

describe("sending", () => {
  const BALANCE = `0x${"11".repeat(32)}`;
  const AMOUNT = `0x${"22".repeat(32)}`;
  let hashes = 0;
  const hash = () => `0x${(++hashes).toString(16).padStart(64, "0")}`;
  const proof = { encrypted_amount: AMOUNT, log_index: 4, block_number: 7, confirmed_at: "now" };

  const start = async (by: Person, item: string) =>
    (
      await server<{ id: string }>("select start_transfer($1, $2, 5, $3) as id", [
        by.id,
        item,
        BALANCE,
      ])
    )[0]!.id;
  const record = (id: string, transaction: string, by = team.owner) =>
    server("select record_transfer($1, $2, $3)", [by.id, id, transaction]);
  const settle = (id: string, transaction: string, found: object | null = proof) =>
    server("select settle_transfer($1, $2, $3, $4)", [
      team.owner.id,
      id,
      transaction,
      found && JSON.stringify(found),
    ]);
  const check = (id: string, inFull: boolean) =>
    server("select check_transfer($1, $2, $3)", [team.owner.id, id, inFull]);
  const release = (id: string) => server("select release_transfer($1, $2)", [team.owner.id, id]);
  const mine = (who: Person) =>
    as<{ status: string; tx_hash: string }>(who, "select * from my_payments()");

  /** One person's part of a payment that is ready to go. */
  const authorised = async (to = team.employee) => {
    const id = await request(team.owner, [pay(to)]);
    await decide(team.owner, id);
    await authorise(team.owner, id);
    const [row] = await as<{ id: string }>(
      team.owner,
      "select id from payment_items where request_id = $1",
      [id],
    );
    return { request: id, item: row!.id };
  };

  beforeAll(async () => {
    await executor(team.owner, team.owner);
  });

  const cancel = (by: Person, id: string) => as(by, "select cancel_payment($1)", [id]);
  const statusOf = async (id: string) =>
    (await as(team.owner, "select status from payment_requests where id = $1", [id]))[0];

  it("cannot start once an authorised payment is cancelled", async () => {
    const { request: id, item } = await authorised();
    for (const other of [team.auditor, team.employee, await person("Stranger")]) {
      await expect(cancel(other, id)).rejects.toThrow("not_allowed");
    }
    await cancel(team.owner, id);
    expect(await statusOf(id)).toEqual({ status: "cancelled" });
    await expect(start(team.owner, item)).rejects.toThrow("payment_not_authorised");
    await expect(authorise(team.owner, id)).rejects.toThrow("payment_not_approved");
    await expect(cancel(team.owner, id)).rejects.toThrow("payment_decided");
    expect(
      await as(
        team.owner,
        "select 1 from audit_log where action = 'payment.cancelled' and created_at > now() - interval '1 minute'",
      ),
    ).not.toEqual([]);
  });

  it("cannot be cancelled from the moment it starts, unless it moved nothing", async () => {
    const { request: id, item } = await authorised();
    const given = await start(team.owner, item);
    await expect(cancel(team.owner, id)).rejects.toThrow("payment_sent");
    await release(given);

    const again = await start(team.owner, item);
    const transaction = hash();
    await record(again, transaction);
    await expect(cancel(team.owner, id)).rejects.toThrow("payment_sent");
    await settle(again, transaction);
    await expect(cancel(team.owner, id)).rejects.toThrow("payment_sent");
    await check(again, false);
    await cancel(team.owner, id);

    const paid = await authorised();
    const whole = await start(team.owner, paid.item);
    const last = hash();
    await record(whole, last);
    await settle(whole, last);
    await check(whole, true);
    await expect(cancel(team.owner, paid.request)).rejects.toThrow("payment_sent");
    expect(await statusOf(paid.request)).toEqual({ status: "authorised" });
  });

  it("is for the server, and only after someone appointed has authorised it", async () => {
    const { item } = await authorised();
    await expect(
      as(team.owner, "select start_transfer($1, $2, 5, $3)", [team.owner.id, item, BALANCE]),
    ).rejects.toThrow("permission denied");
    await expect(start(team.auditor, item)).rejects.toThrow("not_allowed");
    await expect(start(team.employee, item)).rejects.toThrow("not_allowed");

    const waiting = await request(team.owner);
    const [row] = await as<{ id: string }>(
      team.owner,
      "select id from payment_items where request_id = $1",
      [waiting],
    );
    await expect(start(team.owner, row!.id)).rejects.toThrow("payment_not_authorised");
  });

  it("pays each person once, however many browsers try", async () => {
    const { item } = await authorised();
    const attempts = await Promise.allSettled([start(team.owner, item), start(team.owner, item)]);
    expect(attempts.map(({ status }) => status).sort()).toEqual(["fulfilled", "rejected"]);
    const id = attempts.flatMap((at) => (at.status === "fulfilled" ? [at.value] : []))[0]!;

    const transaction = hash();
    await record(id, transaction);
    await expect(start(team.owner, item)).rejects.toThrow("transfer_exists");
    await settle(id, transaction);
    await expect(start(team.owner, item)).rejects.toThrow("transfer_exists");
    await expect(settle(id, transaction, null)).rejects.toThrow("transfer_settled");
    await expect(release(id)).rejects.toThrow("transfer_settled");
    await check(id, true);
    await expect(check(id, false)).rejects.toThrow("transfer_settled");
    await expect(start(team.owner, item)).rejects.toThrow("transfer_exists");
  });

  it("can be tried again after it was given up, reverted or moved too little", async () => {
    const { item } = await authorised();
    await release(await start(team.owner, item));

    const reverted = await start(team.owner, item);
    await settle(reverted, hash(), null);

    const short = await start(team.owner, item);
    await settle(short, hash());
    await check(short, false);

    await start(team.owner, item);
    const rows = await as<{ status: string }>(
      team.auditor,
      "select status from payment_transfers where item_id = $1 order by started_at, status",
      [item],
    );
    expect(rows.map(({ status }) => status).sort()).toEqual([
      "failed",
      "released",
      "sending",
      "short",
    ]);
  });

  it("never lets one transaction settle two payments", async () => {
    const [first, second] = [await authorised(), await authorised()];
    const transaction = hash();
    await settle(await start(team.owner, first.item), transaction);
    const again = await start(team.owner, second.item);
    await expect(settle(again, transaction.toUpperCase().replace("0X", "0x"))).rejects.toThrow(
      "transaction_used",
    );
  });

  it("stops when the person changed their wallet, or the treasury changed", async () => {
    const payee = await person("Mover");
    const [row] = await as<{ id: string }>(
      team.owner,
      "select create_invitation($1, $2, 'contractor') as id",
      [acme, payee.wallet],
    );
    await as(payee, "select * from accept_invitation($1)", [row!.id]);
    await choosePayWallet(payee);
    const { item } = await authorised(payee);
    const approved = await request(team.owner, [pay(payee)]);
    await decide(team.owner, approved);

    const next = newAddress();
    await server("select link_wallet($1, $2, $3, 'externally_owned')", [
      payee.id,
      payee.session,
      next,
    ]);
    await choosePayWallet({ ...payee, wallet: next });
    await expect(start(team.owner, item)).rejects.toThrow("recipient_changed");
    await expect(authorise(team.owner, approved)).rejects.toThrow("recipient_changed");

    const other = await authorised();
    await treasury(team.owner, newAddress());
    await expect(start(team.owner, other.item)).rejects.toThrow("treasury_changed");
  });

  it("shows people their own payments, without the amount", async () => {
    const { item } = await authorised();
    const before = await mine(team.employee);
    const id = await start(team.owner, item);
    // Nothing to see until the wallet has sent it.
    expect(await mine(team.employee)).toHaveLength(before.length);
    const transaction = hash();
    await settle(id, transaction);
    const after = await mine(team.employee);
    expect(after).toHaveLength(before.length + 1);
    expect(after.find(({ tx_hash }) => tx_hash === transaction)).toMatchObject({
      status: "confirmed",
      reference: "December",
      recipient_address: team.employee.wallet,
      encrypted_amount: AMOUNT,
    });
    expect(Object.keys(after[0]!)).not.toContain("amount");

    expect(await mine(team.owner)).toEqual([]);
    expect(await mine(await person())).toEqual([]);
    expect(await as(team.employee, "select * from payment_transfers")).toEqual([]);
  });

  it("is written down with the transaction and without the amount", async () => {
    const entries = await as<{ action: string; details: Record<string, string> }>(
      team.auditor,
      "select action, details from audit_log where action like 'payment.%'",
    );
    const actions = new Set(entries.map(({ action }) => action));
    for (const action of ["payment.sent", "payment.confirmed", "payment.short", "payment.failed"]) {
      expect(actions).toContain(action);
    }
    expect(JSON.stringify(entries)).not.toContain("2500000000");
  });
});

it("can be undone", async () => {
  const other = await migratedDatabase("20261229");
  const MIGRATION = "20261228000000_confidential_payments.sql";
  await runFile(other, `rollback/${MIGRATION}`);
  await runFile(other, `migrations/${MIGRATION}`);
});

it("can take back cancelling an authorised payment", async () => {
  const other = await migratedDatabase("20261231");
  const MIGRATION = "20261230000000_cancel_authorised_payments.sql";
  await runFile(other, `rollback/${MIGRATION}`);
  await runFile(other, `migrations/${MIGRATION}`);
});
