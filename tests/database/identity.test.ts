import { readFile, readdir } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";

const OWNER = "00000000-0000-4000-8000-000000000001";
const ALICE = "00000000-0000-4000-8000-000000000002";
const BOB = "00000000-0000-4000-8000-000000000003";
const RIVAL = "00000000-0000-4000-8000-000000000004";

/** The parts of a Supabase database that the migrations rely on. */
const SUPABASE_STUB = `
  create role anon; create role authenticated; create role service_role bypassrls;
  create schema auth;
  create table auth.users (id uuid primary key, raw_user_meta_data jsonb);
  create function auth.uid() returns uuid language sql stable
    as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  grant usage on schema public, auth to anon, authenticated, service_role;
  alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
  alter default privileges in schema public grant execute on functions to anon, authenticated, service_role;
`;

const db = new PGlite();
let organisationId: string;

/** Runs one statement the way the Supabase API would for a signed-in (or anonymous) visitor. */
function as<T>(userId: string | null, sql: string, params: unknown[] = []) {
  return db.transaction(async (tx) => {
    await tx.query("select set_config('request.jwt.claim.sub', $1, true)", [userId ?? ""]);
    await tx.exec(`set local role ${userId ? "authenticated" : "anon"}`);
    return (await tx.query<T>(sql, params)).rows;
  });
}

beforeAll(async () => {
  await db.exec(SUPABASE_STUB);
  const directory = new URL("../../supabase/migrations/", import.meta.url);
  for (const file of (await readdir(directory)).sort()) {
    await db.exec(await readFile(new URL(file, directory), "utf8"));
  }

  for (const [id, name] of [
    [OWNER, "Olu Owner"],
    [ALICE, "Alice"],
    [BOB, "Bob"],
    [RIVAL, "Rival"],
  ]) {
    await db.query("insert into auth.users values ($1, $2)", [id, { full_name: name }]);
  }
  const [created] = await as<{ id: string }>(OWNER, "select create_organisation('Acme') as id");
  organisationId = created!.id;
  await as(RIVAL, "select create_organisation('Rival Ltd')");
  await db.query(
    "insert into organisation_members values ($1, $2, 'employee'), ($1, $3, 'employee')",
    [organisationId, ALICE, BOB],
  );
});

describe("identity schema", () => {
  it("creates a profile on sign-up and makes the creator an owner", async () => {
    expect(await as(OWNER, "select full_name from profiles where id = $1", [OWNER])).toEqual([
      { full_name: "Olu Owner" },
    ]);
    expect(
      await as(OWNER, "select role from organisation_members where user_id = $1", [OWNER]),
    ).toEqual([{ role: "owner" }]);
  });

  it("lets a manager see the workforce but an employee see only themselves", async () => {
    expect(await as(OWNER, "select user_id from organisation_members")).toHaveLength(3);
    expect(await as(ALICE, "select user_id from organisation_members")).toEqual([
      { user_id: ALICE },
    ]);
    expect(await as(ALICE, "select id from profiles")).toEqual([{ id: ALICE }]);
  });

  it("isolates organisations from each other", async () => {
    expect(await as(RIVAL, "select name from organisations")).toEqual([{ name: "Rival Ltd" }]);
    expect(await as(RIVAL, "select id from profiles")).toEqual([{ id: RIVAL }]);
  });

  it("gives anonymous visitors nothing", async () => {
    await expect(as(null, "select * from organisations")).rejects.toThrow(/permission denied/);
    await expect(as(null, "select create_organisation('Nope')")).rejects.toThrow(
      /permission denied/,
    );
  });

  it("stops people granting themselves a role", async () => {
    await expect(as(ALICE, "update organisation_members set role = 'owner'")).rejects.toThrow(
      /permission denied/,
    );
    await expect(
      as(RIVAL, "insert into organisation_members values ($1, $2, 'owner')", [
        organisationId,
        RIVAL,
      ]),
    ).rejects.toThrow(/permission denied/);
  });

  it("lets owners rename their organisation and nobody else", async () => {
    const rename = "update organisations set name = 'Changed' where id = $1 returning id";
    expect(await as(ALICE, rename, [organisationId])).toEqual([]);
    expect(await as(RIVAL, rename, [organisationId])).toEqual([]);
    expect(await as(OWNER, rename, [organisationId])).toHaveLength(1);
  });
});
