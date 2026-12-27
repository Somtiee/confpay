import { randomUUID } from "node:crypto";
import { beforeAll, describe, expect, it } from "vitest";
import type { MemberRole } from "@/features/access/roles";
import { createDatabase, migratedDatabase, type Person, runFile } from "./harness";

const { db, person, as } = await createDatabase();
const team = {} as Record<MemberRole, Person>;
let acme: string;
let rival: Person;
let rivals: string;

const words = (mark = "a") => `v1.${mark.repeat(60)}`;
const day = (offset: number) =>
  new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);

async function organisation(owner: Person, name: string) {
  const [row] = await as<{ id: string }>(owner, "select create_organisation($1, 'test') as id", [
    name,
  ]);
  return row!.id;
}
const setAi = (who: Person, on: boolean, where = acme) =>
  as(who, "select set_copilot_ai($1, $2)", [where, on]);
async function start(
  who: Person,
  { model = false, conversation = randomUUID() as string, where = acme } = {},
) {
  const [row] = await as<{ id: string }>(
    who,
    "select start_copilot_request($1, $2, $3, 'test', 'test-model') as id",
    [where, conversation, model],
  );
  return row!.id;
}
const record = async (
  who: Person,
  request: string,
  { tool = "find_people", result = "done", draft = null as string | null } = {},
) => {
  const [row] = await as<{ id: string }>(
    who,
    "select record_copilot_action($1, $2, $3, '{\"people\": 4}', $4) as id",
    [request, tool, result, draft],
  );
  return row!.id;
};
const propose = async (who: Person) =>
  record(who, await start(who), {
    tool: "create_payroll_draft",
    result: "proposed",
    draft: words("d"),
  });
const claim = async (who: Person, action: string) =>
  (await as<{ draft: string }>(who, "select claim_copilot_proposal($1) as draft", [action]))[0]!
    .draft;
const settle = (who: Person, action: string, result: string, run: string | null = null) =>
  as(who, "select settle_copilot_proposal($1, $2, $3)", [action, result, run]);
const newRun = async (who: Person, where = acme) =>
  (
    await as<{ id: string }>(
      who,
      "select create_payroll_run($1, $2, 'bonus', 'Year-end bonus', $3) as id",
      [where, randomUUID(), day(5)],
    )
  )[0]!.id;
const outcomeOf = async (action: string) =>
  (
    await db.query<{ outcome: string }>("select outcome from copilot_actions where id = $1", [
      action,
    ])
  ).rows[0]!.outcome;
/** Requests are limited to twenty in five minutes, which a test file soon reaches. */
const later = () =>
  db.query("update copilot_requests set started_at = started_at - interval '10 minutes'");

beforeAll(async () => {
  team.owner = await person("Olive");
  acme = await organisation(team.owner, "Acme");
  for (const role of ["admin", "payroll_manager", "auditor", "employee", "contractor"] as const) {
    team[role] = await person(role);
    const [row] = await as<{ id: string }>(
      team.owner,
      "select create_invitation($1, $2, $3) as id",
      [acme, team[role].wallet, role],
    );
    await as(team[role], "select * from accept_invitation($1)", [row!.id]);
  }
  rival = await person("Rival");
  rivals = await organisation(rival, "Rivals");
});

describe("letting an AI help", () => {
  it("is off until an owner says so, and only an owner can", async () => {
    await expect(start(team.owner, { model: true })).rejects.toThrow(/ai_off/);
    for (const role of ["admin", "payroll_manager", "auditor", "employee"] as const) {
      await expect(setAi(team[role], true)).rejects.toThrow(/not_allowed/);
    }
    await expect(setAi(rival, true)).rejects.toThrow(/not_allowed/);
    await setAi(team.owner, true);
    await start(team.payroll_manager, { model: true });
    const [entry] = await as<{ details: object }>(
      team.auditor,
      "select details from audit_log where action = 'copilot.ai_changed'",
    );
    expect(entry!.details).toEqual({ to: "on" });
  });

  it("can be stopped at any time, while the built-in checks go on", async () => {
    await setAi(team.owner, false);
    await expect(start(team.owner, { model: true })).rejects.toThrow(/ai_off/);
    await start(team.owner);
    await setAi(team.owner, true);
  });

  it("cannot be written past the function", async () => {
    await expect(as(team.owner, "update copilot_settings set ai_enabled = true")).rejects.toThrow(
      /permission denied/,
    );
  });
});

describe("asking", () => {
  it("is for the employer side of one's own organisation", async () => {
    await expect(start(team.employee)).rejects.toThrow(/not_allowed/);
    await expect(start(team.contractor)).rejects.toThrow(/not_allowed/);
    await expect(start(rival)).rejects.toThrow(/not_allowed/);
    await expect(
      as(null, "select start_copilot_request($1, $2, false)", [acme, randomUUID()]),
    ).rejects.toThrow(/permission denied/);
  });

  it("does not join someone else's conversation", async () => {
    const conversation = randomUUID();
    await start(team.owner, { conversation });
    await start(team.owner, { conversation });
    await expect(start(team.admin, { conversation })).rejects.toThrow(/not_allowed/);
  });

  it("has a limit for each person, and one for each organisation's use of AI", async () => {
    await later();
    for (let n = 0; n < 20; n++) await start(team.admin);
    await expect(start(team.admin)).rejects.toThrow(/too_fast/);
    await start(team.auditor);
    await db.query(
      `insert into copilot_requests (organisation_id, user_id, conversation_id, answered_by, started_at)
       select $1, $2, gen_random_uuid(), 'model', now() - interval '1 hour' from generate_series(1, 300)`,
      [acme, team.owner.id],
    );
    await expect(start(team.owner, { model: true })).rejects.toThrow(/daily_limit/);
    await start(team.owner);
    await db.query("delete from copilot_requests where started_at < now() - interval '30 minutes'");
    await later();
  });

  it("closes once, and only for whoever asked", async () => {
    const request = await start(team.owner);
    const finish = (who: Person) =>
      as(who, "select finish_copilot_request($1, 'answered', null, 10, 20, $2, $3)", [
        request,
        words("q"),
        words("r"),
      ]);
    await expect(finish(team.admin)).rejects.toThrow(/not_allowed/);
    await finish(team.owner);
    await expect(finish(team.owner)).rejects.toThrow(/not_allowed/);
    await expect(record(team.owner, request)).rejects.toThrow(/not_allowed/);
  });
});

describe("what was said", () => {
  const readAll = (who: Person) =>
    as<{ sealed: string }>(who, "select sealed from copilot_messages");

  it("is read by whoever said it, and by nobody else", async () => {
    expect((await readAll(team.owner)).map(({ sealed }) => sealed)).toEqual([
      words("q"),
      words("r"),
    ]);
    for (const other of [team.admin, team.auditor, team.payroll_manager, team.employee, rival]) {
      expect(await readAll(other)).toEqual([]);
    }
  });

  it("goes when they ask, and after thirty days, while the record of use stays", async () => {
    const request = await start(team.admin);
    await record(team.admin, request);
    await as(team.admin, "select finish_copilot_request($1, 'answered', null, 1, 1, $2, $3)", [
      request,
      words("x"),
      words("y"),
    ]);
    await as(team.owner, "select clear_copilot_messages($1)", [acme]);
    expect(await readAll(team.owner)).toEqual([]);
    expect(await readAll(team.admin)).toHaveLength(2);
    await db.query("update copilot_messages set created_at = now() - interval '31 days'");
    await db.query("select private.tidy_copilot()");
    expect(await readAll(team.admin)).toEqual([]);
    const { rows } = await db.query("select id from copilot_requests where id = $1", [request]);
    expect(rows).toHaveLength(1);
  });
});

describe("what it did", () => {
  const seen = async (who: Person) =>
    (await as<{ tool: string }>(who, "select tool from copilot_actions")).map(({ tool }) => tool);

  it("is seen by whoever asked and by those who oversee, never by another organisation", async () => {
    await record(team.payroll_manager, await start(team.payroll_manager), { tool: "check_import" });
    for (const role of ["owner", "admin", "auditor", "payroll_manager"] as const) {
      expect(await seen(team[role]), role).toContain("check_import");
    }
    expect(await seen(team.payroll_manager)).not.toContain("find_people");
    expect(await seen(team.employee)).toEqual([]);
    expect(await seen(rival)).toEqual([]);
  });

  it("is written by the function only, for one's own open request", async () => {
    const request = await start(team.owner);
    await expect(record(team.admin, request)).rejects.toThrow(/not_allowed/);
    await expect(record(team.owner, request, { result: "confirmed" })).rejects.toThrow(
      /not_allowed/,
    );
    await expect(record(team.owner, request, { tool: "drop table;" })).rejects.toThrow(/check/);
    await expect(
      as(team.owner, "update copilot_actions set outcome = 'confirmed'"),
    ).rejects.toThrow(/permission denied/);
    await expect(as(team.owner, "delete from copilot_actions")).rejects.toThrow(
      /permission denied/,
    );
  });
});

describe("a proposed draft", () => {
  it("cannot be read from the table, not even by whoever asked for it", async () => {
    await propose(team.owner);
    await expect(as(team.owner, "select * from copilot_proposals")).rejects.toThrow(
      /permission denied/,
    );
  });

  it("takes permission to prepare payroll", async () => {
    await expect(propose(team.auditor)).rejects.toThrow(/not_allowed/);
    // Administrators cannot read pay until an owner lets them.
    await expect(propose(team.admin)).rejects.toThrow(/not_allowed/);
    await propose(team.payroll_manager);
  });

  it("is saved once, by the person it was made for, and forgotten then", async () => {
    const action = await propose(team.payroll_manager);
    await expect(claim(team.owner, action)).rejects.toThrow(/not_allowed/);
    await expect(claim(rival, action)).rejects.toThrow(/not_allowed/);
    expect(await claim(team.payroll_manager, action)).toBe(words("d"));
    // A second click while the first is at work.
    await expect(claim(team.payroll_manager, action)).rejects.toThrow(/proposal_busy/);

    const run = await newRun(team.payroll_manager);
    await settle(team.payroll_manager, action, "confirmed", run);
    expect(await outcomeOf(action)).toBe("confirmed");
    await expect(claim(team.payroll_manager, action)).rejects.toThrow(/proposal_decided/);
    const kept = await db.query("select 1 from copilot_proposals where action_id = $1", [action]);
    expect(kept.rows).toEqual([]);
    const [entry] = await as<{ details: object }>(
      team.owner,
      "select details from audit_log where action = 'copilot.draft_saved'",
    );
    expect(entry!.details).toEqual({ run: "Year-end bonus" });
    // It is an ordinary draft: nobody approved it, and nothing is on its way.
    const { rows } = await db.query("select status, submitted_at from payroll_runs where id = $1", [
      run,
    ]);
    expect(rows).toEqual([{ status: "draft", submitted_at: null }]);
  });

  it("is not confirmed without a run of this organisation, or without being claimed", async () => {
    const action = await propose(team.owner);
    const theirs = await newRun(rival, rivals);
    await expect(settle(team.owner, action, "confirmed", theirs)).rejects.toThrow(
      /proposal_decided/,
    );
    await claim(team.owner, action);
    await expect(settle(team.owner, action, "confirmed", theirs)).rejects.toThrow(/not_allowed/);
    await expect(settle(team.owner, action, "confirmed")).rejects.toThrow(/not_allowed/);
    // Saving did not work, so it is open again.
    await settle(team.owner, action, "proposed");
    expect(await claim(team.owner, action)).toBe(words("d"));
  });

  it("can be discarded, and is gone after a day", async () => {
    const [first, second] = [await propose(team.owner), await propose(team.owner)];
    await settle(team.owner, first, "discarded");
    await expect(claim(team.owner, first)).rejects.toThrow(/proposal_decided/);
    await db.query("update copilot_proposals set expires_at = now() where action_id = $1", [
      second,
    ]);
    await expect(claim(team.owner, second)).rejects.toThrow(/proposal_expired/);
    await db.query("select private.tidy_copilot()");
    expect(await outcomeOf(second)).toBe("expired");
  });

  it("is out of reach once someone has left the team", async () => {
    const action = await propose(team.payroll_manager);
    await as(team.owner, "select remove_member_role($1, $2, 'employer')", [
      acme,
      team.payroll_manager.id,
    ]);
    await expect(claim(team.payroll_manager, action)).rejects.toThrow(/not_allowed/);
    expect(await as(team.payroll_manager, "select id from copilot_actions")).toEqual([]);
  });
});

it("has no function that could approve, sign or pay, and no table without row level security", async () => {
  const { rows } = await db.query<{ source: string }>(
    "select prosrc as source from pg_proc where proname like '%copilot%'",
  );
  expect(rows.length).toBeGreaterThan(6);
  for (const { source } of rows) {
    expect(source).not.toMatch(
      /payment_|submit_payroll_run|decide_payment|authorise|transfer|member_roles|executors/,
    );
  }
  const open = await db.query(
    "select relname from pg_class where relname like 'copilot%' and relkind = 'r' and not relrowsecurity",
  );
  expect(open.rows).toEqual([]);
});

it("can be rolled back and applied again", async () => {
  const other = await migratedDatabase("20270104");
  await runFile(other, "rollback/20270101000000_copilot.sql");
  await runFile(other, "migrations/20270101000000_copilot.sql");
  await other.close();
});
