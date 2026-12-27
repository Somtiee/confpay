import type { OAuth2Client } from "google-auth-library";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createDatabase, type Person } from "../database/harness";
import { type Firm, payroll } from "../database/payroll-fixtures";
import { CLIENT, fakeGoogle } from "./fake-google";

/*
 * The whole way of an email: the application's own code, a real database with its real rules, and
 * Google's own library. Only Google itself is played by a local server.
 */

const world = vi.hoisted(() => ({
  google: {} as Record<string, string>,
  person: null as { id: string; session: string } | null,
  setEmail: null as unknown as (
    id: string,
    email: string,
  ) => Promise<{ error: { code: string } | null }>,
  call: null as unknown as (
    name: string,
    args: Record<string, unknown>,
    person: { id: string; session: string } | "server",
  ) => Promise<{ data: unknown; error: { message: string; code: string } | null }>,
}));

vi.mock("@/env/server", () => ({
  serverEnv: {
    DATA_ENCRYPTION_KEY: Buffer.alloc(32, 7).toString("base64"),
  },
  googleEnv: {
    client: { id: "client-id.apps.googleusercontent.com", secret: "test-client-secret" },
  },
}));
vi.mock("@/env/client", () => ({
  clientEnv: { NEXT_PUBLIC_SITE_URL: "https://confpay.example/" },
}));
vi.mock("google-auth-library", async (original) => {
  const library = await original<{ OAuth2Client: typeof OAuth2Client }>();
  return {
    ...library,
    OAuth2Client: class extends library.OAuth2Client {
      constructor(options: object) {
        super({ ...options, endpoints: world.google });
      }
    },
  };
});
vi.mock("@/server/supabase/admin", () => ({
  supabaseAdmin: () => ({
    auth: {
      admin: {
        updateUserById: async (id: string, { email }: { email: string }) =>
          world.setEmail(id, email),
      },
    },
    rpc: (name: string, args: Record<string, unknown> = {}) => world.call(name, args, "server"),
  }),
}));
vi.mock("@/server/supabase/client", () => ({
  requireSupabase: async () => ({
    rpc: (name: string, args: Record<string, unknown> = {}) =>
      world.call(name, args, world.person!),
    auth: {
      getClaims: async () => ({ data: world.person && { claims: { sub: world.person.id } } }),
    },
  }),
}));
const jar = vi.hoisted(() => new Map<string, string>());
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => (jar.has(name) ? { value: jar.get(name) } : undefined),
    set: (name: string, value: string) => jar.set(name, value),
  }),
}));
vi.mock("@/server/auth/session", () => {
  const getSession = async () => world.person && { userId: world.person.id };
  return { getSession, requireSession: getSession };
});
vi.mock("@/server/supabase/upgrade", () => ({ databaseHas: async () => true }));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));
// What a page does after it answered. Here the test does that itself.
vi.mock("next/server", async (original) => ({ ...(await original<object>()), after: () => {} }));

import { GET as callback } from "@/app/api/google/callback/route";
import { POST as deliverRoute } from "@/app/api/mail/deliver/route";
import { confirmCode, confirmWithGoogle, saveEmail } from "@/features/contact-email/actions";
import { SEND_SCOPE } from "@/server/google/oauth";
import { checkMailboxes, deliverMail } from "@/server/mail/deliver";
import { disconnect, startConnecting, STATE_COOKIE } from "@/server/mail/connection";

const google = await fakeGoogle();
const database = await createDatabase();
const { db, person, as, server, newAddress } = database;
const { firm, join } = payroll(database);
const { state } = google;

let acme: Firm, globex: Firm, ada: Person, ben: Person;
const logged: string[] = [];

beforeAll(async () => {
  world.google = google.endpoints as never;
  const known = (
    await db.query<{ proname: string; proretset: boolean }>(
      "select proname, proretset from pg_proc where pronamespace = 'public'::regnamespace",
    )
  ).rows;
  world.call = async (name, args, who) => {
    const names = Object.keys(args);
    const from = `from ${name}(${names.map((one, index) => `${one} => $${index + 1}`).join(", ")}) r`;
    const many = known.find(({ proname }) => proname === name)!.proretset;
    const sql = many
      ? `select coalesce(jsonb_agg(to_jsonb(r)), '[]') as data ${from}`
      : `select to_jsonb(r) as data ${from}`;
    try {
      const values = Object.values(args);
      const rows =
        who === "server"
          ? await server<{ data: unknown }>(sql, values)
          : await as<{ data: unknown }>({ ...who }, sql, values);
      return { data: rows[0]?.data ?? null, error: null };
    } catch (error) {
      const { message, code } = error as { message: string; code: string };
      return { data: null, error: { message, code } };
    }
  };
  world.setEmail = async (id, email) => {
    try {
      await db.query("update auth.users set email = $1 where id = $2", [email, id]);
      return { error: null };
    } catch {
      return { error: { code: "email_exists" } };
    }
  };
  const real = globalThis.fetch;
  vi.stubGlobal("fetch", (input: string, init: RequestInit) =>
    real(input.startsWith("https://gmail.googleapis.com/") ? google.sendUrl : input, init),
  );
  for (const level of ["error", "warn", "info", "log"] as const) {
    vi.spyOn(console, level).mockImplementation((...said) => {
      logged.push(JSON.stringify(said));
    });
  }

  [ada, ben] = [await person("Ada"), await person("Ben")];
  [acme, globex] = [await firm("Acme"), await firm("Globex")];
  await join(acme, ada);
  await join(acme, ben, "contractor");
  await join(globex, ben);
  for (const [who, address] of [
    [ada, "ada@example.com"],
    [ben, "ben@example.com"],
  ] as const) {
    await db.query("update auth.users set email = $1 where id = $2", [address, who.id]);
  }
}, 60_000);
afterAll(() => google.close());

beforeEach(async () => {
  await db.exec(
    "delete from mail_messages; delete from private.mail_connections; delete from announcements",
  );
  Object.assign(state, { emails: [], answers: [], renewal: null, revoked: [], renewals: 0 });
  logged.length = 0;
  jar.clear();
});

/** Goes to Google's page as someone, says yes there, and comes back. Gives what they are told. */
async function connect(
  at: Firm,
  address = "pay@example.com",
  {
    as: who = at.owner,
    back = (url: string) => url,
    ...consent
  }: {
    as?: Person;
    back?: (url: string) => string;
    without?: string;
  } = {},
) {
  world.person = who;
  const started = await startConnecting(at.id);
  if (!started.ok) return started.reason;
  jar.set(STATE_COOKIE.name, started.state);
  return comeBack(back(google.consent(started.url, address, consent)));
}
async function comeBack(url: string) {
  const response = await callback(new Request(url));
  const location = new URL(response.headers.get("location")!);
  expect(location.origin + location.pathname).toBe(
    "https://confpay.example/app/employer/settings/communication",
  );
  expect(response.headers.get("set-cookie")).toMatch(/confpay-google=;.*Max-Age=0/i);
  return location.searchParams.get("google");
}
const mailbox = async (at: Firm) =>
  (
    await as<{ state: string; address: string | null; because: string | null }>(
      at.owner,
      "select * from mail_status($1)",
      [at.id],
    )
  )[0];
const invite = async (at: Firm, address = "new@example.com") => {
  const [made] = await as<{ id: string }>(
    at.owner,
    "select create_invitation($1, $2, 'employee') as id",
    [at.id, newAddress()],
  );
  await as(at.owner, "select email_invitation($1, $2)", [made!.id, address]);
  return made!.id;
};
const messages = async () =>
  (
    await db.query<{ status: string; error_code: string | null; attempts: number }>(
      "select status, error_code, attempts from mail_messages order by created_at",
    )
  ).rows;
const later = () => db.exec("update mail_messages set next_try_at = now() - interval '1 second'");

describe("connecting a mailbox", () => {
  it("asks Google for sending alone, and knows whose mailbox it is", async () => {
    world.person = acme.owner;
    const started = await startConnecting(acme.id);
    if (!started.ok) throw new Error(started.reason);
    const asked = new URL(started.url);
    expect(asked.origin).toBe("https://accounts.google.com");
    expect(asked.searchParams.get("scope")!.split(" ").sort()).toEqual(
      ["email", SEND_SCOPE, "openid"].sort(),
    );
    expect(Object.fromEntries(asked.searchParams)).toMatchObject({
      client_id: CLIENT.id,
      redirect_uri: "https://confpay.example/api/google/callback",
      access_type: "offline",
      include_granted_scopes: "false",
      code_challenge_method: "S256",
    });
    expect(started.url).not.toContain(CLIENT.secret);

    expect(await connect(acme)).toBe("connected");
    expect(await mailbox(acme)).toMatchObject({ state: "connected", address: "pay@example.com" });
    expect((await mailbox(globex))?.state ?? "none").not.toBe("connected");
  });

  it("keeps Google's keys encrypted, and out of the logs", async () => {
    await connect(acme);
    const { rows } = await db.query("select * from private.mail_connections");
    expect(JSON.stringify(rows)).not.toMatch(/refresh-|access-[0-9a-f]/);
    expect(JSON.stringify(rows)).toMatch(/v1\./);
    expect(logged.join()).not.toMatch(/refresh-|access-|code-|client-secret/);
  });

  it("is refused to people who do not run the organisation", async () => {
    for (const who of [ada, ben, globex.owner]) {
      expect(await connect(acme, "x@example.com", { as: who })).toBe("not_allowed");
    }
  });

  it("does not take an answer that was not asked for here", async () => {
    const forged = (url: string) => {
      const changed = new URL(url);
      changed.searchParams.set("state", "someone-elses");
      return changed.toString();
    };
    expect(await connect(acme, "evil@example.com", { back: forged })).toBe("invalid");

    // The right address, opened in another browser.
    world.person = acme.owner;
    const started = await startConnecting(acme.id);
    if (!started.ok) throw new Error(started.reason);
    const url = google.consent(started.url, "evil@example.com");
    jar.clear();
    expect(await comeBack(url)).toBe("invalid");
    // The right browser, but someone else is signed in.
    jar.set(STATE_COOKIE.name, started.state);
    world.person = globex.owner;
    expect(await comeBack(url)).toBe("invalid");
    world.person = null;
    expect(await mailbox(acme)).not.toMatchObject({ state: "connected" });
  });

  it("comes back to the page it was started from, and to no other", async () => {
    for (const [from, path] of [
      ["team", "/onboarding/team"],
      ["communication", "/app/employer/settings/communication"],
      ["https://evil.example", "/app/employer/settings/communication"],
    ] as const) {
      world.person = acme.owner;
      const started = await startConnecting(acme.id);
      if (!started.ok) throw new Error(started.reason);
      jar.set(STATE_COOKIE.name, `${started.state}.${from}`);
      const response = await callback(
        new Request(google.consent(started.url, "pay@example.com", { without: SEND_SCOPE })),
      );
      expect(response.headers.get("location")).toBe(
        `https://confpay.example${path}?google=not_allowed`,
      );
    }
  });

  it("takes each answer once", async () => {
    let used = "";
    await connect(acme, "pay@example.com", { back: (url) => (used = url) });
    expect(await comeBack(used)).toBe("invalid");
    expect(await mailbox(acme)).toMatchObject({ state: "connected" });
  });

  it("says so when someone declines, or leaves the box for sending empty", async () => {
    const declined = (url: string) => {
      const changed = new URL(url);
      changed.searchParams.delete("code");
      changed.searchParams.set("error", "access_denied");
      return changed.toString();
    };
    expect(await connect(acme, "pay@example.com", { back: declined })).toBe("declined");
    expect(await connect(acme, "pay@example.com", { without: SEND_SCOPE })).toBe("not_allowed");
    expect(await mailbox(acme)).not.toMatchObject({ state: "connected" });
  });

  it("does not accept keys made for another question", async () => {
    const other = await (async () => {
      world.person = acme.owner;
      const first = await startConnecting(acme.id);
      if (!first.ok) throw new Error(first.reason);
      return new URL(google.consent(first.url, "evil@example.com")).searchParams.get("code")!;
    })();
    const swapped = (url: string) => {
      const changed = new URL(url);
      changed.searchParams.set("code", other);
      return changed.toString();
    };
    expect(await connect(acme, "pay@example.com", { back: swapped })).toBe("invalid");
  });

  it("ends the access at Google, but not while another organisation uses the account", async () => {
    await connect(acme);
    await connect(globex);
    expect(await disconnect(ada.id, acme.id)).toEqual({ ok: false, reason: "not_allowed" });
    expect(await disconnect(acme.owner.id, acme.id)).toMatchObject({ ok: true });
    expect(state.revoked).toEqual([]);
    expect(await disconnect(globex.owner.id, globex.id)).toEqual({ ok: true, endedAtGoogle: true });
    expect(state.revoked).toHaveLength(1);
    expect((await db.query("select 1 from private.mail_connections")).rows).toEqual([]);
  });
});

describe("sending", () => {
  it("delivers an invitation once, from the organisation, to one person", async () => {
    await connect(acme);
    const id = await invite(acme);
    await deliverMail();
    await deliverMail();
    expect(state.emails).toHaveLength(1);
    const [email] = state.emails;
    expect(email).toMatchObject({
      from: '"Acme via CONFPAY" <pay@example.com>',
      to: "new@example.com",
    });
    expect(email!.raw).not.toMatch(/^(Cc|Bcc):/im);
    expect(email!.text).toContain(`https://confpay.example/invite/${id}`);
    expect(await messages()).toEqual([{ status: "sent", error_code: null, attempts: 1 }]);
  });

  it("writes to each person on their own", async () => {
    await connect(acme);
    await as(acme.owner, "select post_announcement($1, 'Closed', 'On Friday.', 'everyone', true)", [
      acme.id,
    ]);
    await deliverMail();
    expect(state.emails.map(({ to }) => to).sort()).toEqual([
      '"Ada" <ada@example.com>',
      '"Ben" <ben@example.com>',
    ]);
    for (const { raw, text, to } of state.emails) {
      const other = to.includes("ada@") ? /ben/i : /ada@|Ada\b/;
      expect(raw).not.toMatch(other);
      expect(text).not.toMatch(other);
    }
  });

  it("never uses the mailbox of another organisation", async () => {
    await connect(globex, "globex@example.com");
    const made = await as<{ id: string }>(
      acme.owner,
      "select create_invitation($1, $2, 'employee') as id",
      [acme.id, newAddress()],
    );
    await expect(
      as(acme.owner, "select email_invitation($1, 'new@example.com')", [made[0]!.id]),
    ).rejects.toThrow("no_mailbox");
    await expect(
      as(globex.owner, "select email_invitation($1, 'new@example.com')", [made[0]!.id]),
    ).rejects.toThrow("not_allowed");

    await connect(acme, "acme@example.com");
    await invite(acme, "one@example.com");
    await invite(globex, "two@example.com");
    await deliverMail();
    expect(Object.fromEntries(state.emails.map(({ to, from }) => [to, from]))).toEqual({
      "one@example.com": '"Acme via CONFPAY" <acme@example.com>',
      "two@example.com": '"Globex via CONFPAY" <globex@example.com>',
    });
  });

  it("gets a new key when the old one ran out", async () => {
    await connect(acme);
    await db.exec("update private.mail_connections set access_until = now()");
    await invite(acme);
    await deliverMail();
    expect(state.renewals).toBe(1);
    expect(state.emails).toHaveLength(1);
  });

  it("stops at once when the access was taken away, and goes on after reconnecting", async () => {
    await connect(acme);
    google.takeAway("pay@example.com");
    await invite(acme, "one@example.com");
    await invite(acme, "two@example.com");
    await deliverMail();
    expect(state.emails).toEqual([]);
    expect(state.renewals).toBe(1);
    expect(await mailbox(acme)).toMatchObject({ state: "broken", because: "revoked" });
    await deliverMail();
    expect(state.renewals).toBe(1);

    expect(await connect(acme)).toBe("connected");
    await deliverMail();
    expect(state.emails.map(({ to }) => to).sort()).toEqual(["one@example.com", "two@example.com"]);
  });

  it("notices a lost mailbox even when nobody sends anything", async () => {
    await connect(acme);
    google.takeAway("pay@example.com");
    await db.exec("update private.mail_connections set checked_at = now() - interval '2 days'");
    await checkMailboxes();
    expect(await mailbox(acme)).toMatchObject({ state: "broken" });
  });

  it("stops when Google says that the account may not send", async () => {
    await connect(acme);
    state.answers = [
      { status: 403, body: { error: { errors: [{ reason: "insufficientPermissions" }] } } },
    ];
    await invite(acme);
    await deliverMail();
    expect(await mailbox(acme)).toMatchObject({ state: "broken", because: "permission" });
  });

  it("does not blame the mailbox when Google cannot be asked", async () => {
    await connect(acme);
    await db.exec("update private.mail_connections set access_until = now()");
    state.renewal = "invalid_client";
    await invite(acme);
    await deliverMail({ seconds: 1 });
    expect(await mailbox(acme)).toMatchObject({ state: "connected" });
    expect(state.emails).toEqual([]);
    expect((await messages())[0]!.status).not.toBe("failed");
  });

  it("tries again after trouble at Google, and only then", async () => {
    await connect(acme);
    state.answers = [{ status: 503 }];
    await invite(acme);
    await deliverMail();
    expect(await messages()).toMatchObject([{ status: "waiting", attempts: 1 }]);
    await deliverMail();
    expect(state.emails).toEqual([]);
    await later();
    await deliverMail();
    expect(state.emails).toHaveLength(1);
    expect(await messages()).toMatchObject([{ status: "sent", attempts: 2 }]);
  });

  it("leaves the whole mailbox alone when Google asks for a break", async () => {
    await connect(acme);
    const until = new Date(Date.now() + 1_800_000).toISOString();
    state.answers = [
      {
        status: 429,
        body: { error: { message: `User-rate limit exceeded. Retry after ${until}` } },
      },
    ];
    await invite(acme, "one@example.com");
    await invite(acme, "two@example.com");
    await deliverMail();
    await later();
    await deliverMail();
    expect(state.emails).toEqual([]);
  });

  it("does not send again what may have arrived", async () => {
    await connect(acme);
    state.answers = ["hang up"];
    await invite(acme);
    await deliverMail();
    await later();
    await deliverMail();
    expect(state.emails).toHaveLength(1);
    expect(await messages()).toMatchObject([{ status: "unclear" }]);
  });

  it("gives up on what Google will never take", async () => {
    await connect(acme);
    state.answers = [{ status: 400, body: { error: { errors: [{ reason: "invalidArgument" }] } } }];
    await invite(acme);
    await deliverMail();
    expect(await messages()).toMatchObject([{ status: "failed", error_code: "invalidArgument" }]);
  });
});

describe("an address of one's own", () => {
  const emailOf = async (who: Person) =>
    (
      await as<{ email: string | null }>(who, "select email from profiles where id = $1", [who.id])
    )[0]?.email;
  /** Asks for a code as someone, and reads it in the inbox it was sent to. */
  const ask = async (who: Person, email: string) => {
    world.person = who;
    const asked = await saveEmail({ email });
    await deliverMail();
    const last = state.emails.at(-1);
    return { asked, to: last?.to, code: /^[A-Z0-9]{4}-[A-Z0-9]{4}$/m.exec(last?.text ?? "")?.[0] };
  };

  it("is confirmed with a code, by whoever asked for it, once", async () => {
    await connect(acme);
    const { asked, to, code } = await ask(ada, "ada.new@example.com");
    expect(asked).toEqual({ ok: true, data: "code" });
    expect(to).toContain("ada.new@example.com");
    expect(await emailOf(ada)).toBe("ada@example.com");

    expect(await confirmCode({ code: "AAAA-AAAA" })).toMatchObject({ ok: false });
    // Someone else who got hold of the code can do nothing with it, and does not use it up.
    world.person = ben;
    expect(await confirmCode({ code: code! })).toMatchObject({ ok: false });
    expect(await emailOf(ben)).toBe("ben@example.com");

    world.person = ada;
    // The way people type.
    expect(await confirmCode({ code: ` ${code!.toLowerCase().replace("-", " ")} ` })).toEqual({
      ok: true,
      data: undefined,
    });
    expect(await emailOf(ada)).toBe("ada.new@example.com");
    expect(await confirmCode({ code: code! })).toMatchObject({ ok: false });
    expect(logged.join()).not.toContain(code);
  });

  it("does not accept a code after an hour", async () => {
    await connect(acme);
    const { code } = await ask(ada, "late@example.com");
    await db.exec("update private.address_checks set expires_at = now() - interval '1 second'");
    expect(await confirmCode({ code: code! })).toMatchObject({ ok: false });
    expect(await emailOf(ada)).not.toBe("late@example.com");
  });

  /** Asks Google as someone, says who they are there, and comes back. */
  const prove = async (
    who: Person,
    address: string,
    { then = () => {}, back = (url: string) => url } = {},
  ) => {
    world.person = who;
    const page = await confirmWithGoogle("settings");
    if (!page.ok) throw new Error(page.message);
    then();
    const response = await callback(new Request(back(google.consent(page.data, address))));
    const { pathname, hash, searchParams } = new URL(response.headers.get("location")!);
    return { asked: new URL(page.data).searchParams, at: pathname + hash, searchParams };
  };

  it("is confirmed by Google without a mailbox, and without access to anything", async () => {
    const { asked, at, searchParams } = await prove(ada, "ada.google@example.com");
    expect(asked.get("scope")).toBe("openid email");
    expect(asked.get("access_type")).toBe("online");
    expect(at).toBe("/app/employee/settings#email");
    expect(searchParams.get("email")).toBe("confirmed");
    expect(await emailOf(ada)).toBe("ada.google@example.com");
    expect((await db.query("select 1 from private.mail_connections")).rows).toEqual([]);
  });

  it("takes Google's answer only from the person and browser that asked", async () => {
    const before = await emailOf(ada);
    const other = await prove(ada, "evil@example.com", { then: () => (world.person = ben) });
    expect(other.searchParams.get("email")).toBe("invalid");
    const elsewhere = await prove(ada, "evil@example.com", { then: () => jar.clear() });
    expect(elsewhere.searchParams.get("google")).toBe("invalid");
    const forged = await prove(ada, "evil@example.com", {
      back: (url) => url.replace(/state=[^&]+/, "state=someone-elses"),
    });
    expect(forged.searchParams.get("google")).toBe("invalid");
    expect(await emailOf(ada)).toBe(before);
    expect(await emailOf(ben)).toBe("ben@example.com");
  });
});

describe("the address the database calls", () => {
  const knock = (authorization?: string) =>
    deliverRoute(
      new Request("https://confpay.example/api/mail/deliver", {
        method: "POST",
        ...(authorization && { headers: { authorization } }),
      }),
    );
  it("does nothing without a ticket from the database", async () => {
    await connect(acme);
    await invite(acme);
    for (const ticket of [undefined, "Bearer x", `Bearer ${"a".repeat(64)}`]) {
      expect((await knock(ticket)).status).toBe(401);
    }
    expect(state.emails).toEqual([]);
  });
});
