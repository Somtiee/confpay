import { readFile, readdir } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";

/** The parts of a Supabase database that the migrations rely on. */
const SUPABASE_STUB = `
  create role anon; create role authenticated; create role service_role bypassrls;
  create schema auth;
  create table auth.users (
    id uuid primary key, email text unique, email_confirmed_at timestamptz, raw_user_meta_data jsonb
  );
  create function auth.jwt() returns jsonb language sql stable
    as $$ select nullif(current_setting('request.jwt.claims', true), '')::jsonb $$;
  create function auth.uid() returns uuid language sql stable
    as $$ select (auth.jwt() ->> 'sub')::uuid $$;
  grant usage on schema public, auth to anon, authenticated, service_role;
  alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
  alter default privileges in schema public grant execute on functions to anon, authenticated, service_role;
`;

const directory = new URL("../../supabase/", import.meta.url);
export const runFile = async (db: PGlite, path: string) =>
  db.exec(await readFile(new URL(path, directory), "utf8"));

/** A database with the migrations applied, in order, up to but not including `before`. */
export async function migratedDatabase(before?: string) {
  const db = new PGlite();
  await db.exec(SUPABASE_STUB);
  for (const file of (await readdir(new URL("migrations/", directory))).sort()) {
    if (before && file >= before) break;
    await runFile(db, `migrations/${file}`);
  }
  return db;
}

export type Person = { id: string; wallet: string; session: string };

const uuid = (kind: number, n: number) =>
  `00000000-0000-4000-8000-${kind}${String(n).padStart(11, "0")}`;

/** A fresh, fully migrated database, with ways to act in it as different people. */
export async function createDatabase() {
  const db = await migratedDatabase();
  let count = 0;

  /** Runs one statement the way the Supabase API would, with these claims in the access token. */
  const withClaims = <T>(claims: object | null, role: string, sql: string, params: unknown[]) =>
    db.transaction(async (tx) => {
      await tx.query("select set_config('request.jwt.claims', $1, true)", [
        claims ? JSON.stringify(claims) : "",
      ]);
      await tx.exec(`set local role ${role}`);
      return (await tx.query<T>(sql, params)).rows;
    });

  /** What the app's server does with the secret key, after checking a signature. */
  const server = <T>(sql: string, params: unknown[] = []) =>
    withClaims<T>(null, "service_role", sql, params);

  const newAddress = () => `0x${(++count).toString(16).padStart(40, "0")}`;

  return {
    db,
    server,
    newAddress,

    /** Someone who has signed in with a wallet of their own. */
    async person(name = ""): Promise<Person> {
      const wallet = newAddress();
      const person = { id: uuid(1, count), wallet, session: uuid(2, count) };
      await db.query("insert into auth.users values ($1, $2, now())", [
        person.id,
        `${person.id}@wallet.invalid`,
      ]);
      await server("select verify_wallet($1, $2, 'externally_owned')", [person.id, wallet]);
      await server("select start_wallet_session($1, $2, $3)", [person.session, person.id, wallet]);
      if (name)
        await db.query("update profiles set full_name = $1 where id = $2", [name, person.id]);
      return person;
    },

    /** As that person's session, or as an anonymous visitor. */
    as: <T>(person: Omit<Person, "wallet"> | null, sql: string, params: unknown[] = []) =>
      withClaims<T>(
        person && { sub: person.id, session_id: person.session },
        person ? "authenticated" : "anon",
        sql,
        params,
      ),
  };
}
