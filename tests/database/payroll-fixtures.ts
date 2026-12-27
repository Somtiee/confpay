import { randomBytes, randomUUID } from "node:crypto";
import type { createDatabase, Person } from "./harness";

export const hex = () => `0x${randomBytes(32).toString("hex")}`;
export const sealed = (mark: string) => `v1.${mark.repeat(60)}`;
export const day = (offset: number) =>
  new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);

export type Firm = { id: string; owner: Person };

/** Organisations, people in them, and pay runs taken as far as a test needs. */
export function payroll({
  db,
  person,
  as,
  server,
  newAddress,
}: Awaited<ReturnType<typeof createDatabase>>) {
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

  return { firm, join, workerOf, run, start, record, settle, check, pay };
}
