import { readFile, readdir } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";

/** The parts of a Supabase database that the migrations rely on. */
const SUPABASE_STUB = `
  create role anon; create role authenticated; create role service_role bypassrls;
  create schema auth;
  create table auth.users (
    id uuid primary key, email text unique, email_confirmed_at timestamptz, raw_user_meta_data jsonb
  );
  create function auth.uid() returns uuid language sql stable
    as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  grant usage on schema public, auth to anon, authenticated, service_role;
  alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
  alter default privileges in schema public grant execute on functions to anon, authenticated, service_role;
`;

/** A fresh database with every migration applied. */
export async function createDatabase() {
  const db = new PGlite();
  await db.exec(SUPABASE_STUB);
  const directory = new URL("../../supabase/migrations/", import.meta.url);
  for (const file of (await readdir(directory)).sort()) {
    await db.exec(await readFile(new URL(file, directory), "utf8"));
  }

  let people = 0;
  return {
    db,

    /** Signs someone up. Their address counts as verified unless told otherwise. */
    async person(name: string, { verified = true } = {}) {
      const id = `00000000-0000-4000-8000-${String(++people).padStart(12, "0")}`;
      const email = `${name.toLowerCase()}@example.com`;
      await db.query("insert into auth.users values ($1, $2, $3, $4)", [
        id,
        email,
        verified ? new Date() : null,
        { full_name: name },
      ]);
      return { id, email };
    },

    /** Runs one statement the way the Supabase API would for that person, or an anonymous visitor. */
    as<T>(person: { id: string } | null, sql: string, params: unknown[] = []) {
      return db.transaction(async (tx) => {
        await tx.query("select set_config('request.jwt.claim.sub', $1, true)", [person?.id ?? ""]);
        await tx.exec(`set local role ${person ? "authenticated" : "anon"}`);
        return (await tx.query<T>(sql, params)).rows;
      });
    },
  };
}
