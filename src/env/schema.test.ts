import { describe, expect, it } from "vitest";
import { clientEnvSchema, parseEnv, readGoogle, serverEnvSchema } from "./schema";

describe("client environment", () => {
  it("accepts an empty environment, treating empty strings as unset", () => {
    const env = parseEnv(clientEnvSchema, {
      NEXT_PUBLIC_SITE_URL: "",
      NEXT_PUBLIC_SUPABASE_URL: "",
      NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "",
    });
    expect(env.NEXT_PUBLIC_SITE_URL).toBe("http://localhost:3000");
    expect(env.NEXT_PUBLIC_SUPABASE_URL).toBeUndefined();
  });

  it("rejects half-configured Supabase settings", () => {
    expect(() =>
      parseEnv(clientEnvSchema, { NEXT_PUBLIC_SUPABASE_URL: "https://example.supabase.co" }),
    ).toThrow(/must be set together/);
  });

  it("refuses a secret key in a public variable and does not print it", () => {
    const attempt = () =>
      parseEnv(clientEnvSchema, {
        NEXT_PUBLIC_SUPABASE_URL: "https://example.supabase.co",
        NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "sb_secret_do-not-print",
      });
    expect(attempt).toThrow(/is a secret key/);
    expect(attempt).not.toThrow(/do-not-print/);
  });
});

it("rejects a publishable key where the server expects the secret", () => {
  expect(() => parseEnv(serverEnvSchema, { SUPABASE_SECRET_KEY: "sb_publishable_x" })).toThrow(
    /not a secret/,
  );
});

it("wants an encryption key that is long enough, and does not print a short one", () => {
  const attempt = () => parseEnv(serverEnvSchema, { DATA_ENCRYPTION_KEY: "short-secret" });
  expect(attempt).toThrow(/at least 32 characters/);
  expect(attempt).not.toThrow(/short-secret/);
});

it.each([
  ["ANTHROPIC_API_KEY", /does not look like an Anthropic key/],
  ["GROQ_API_KEY", /does not look like a Groq key/],
] as const)("wants a real %s or none, and does not print a wrong one", (name, complaint) => {
  expect(parseEnv(serverEnvSchema, { [name]: "" })[name]).toBeUndefined();
  const attempt = () => parseEnv(serverEnvSchema, { [name]: "my-secret-thing" });
  expect(attempt).toThrow(complaint);
  expect(attempt).not.toThrow(/my-secret-thing/);
});

describe("the Google client", () => {
  const id = "123-abc.apps.googleusercontent.com";
  const secret = "GOCSPX-0123456789abcdef";
  it("is optional", () => {
    expect(readGoogle({ GOOGLE_CLIENT_ID: "", GOOGLE_CLIENT_SECRET: undefined })).toEqual({
      client: null,
    });
    expect(readGoogle({ GOOGLE_CLIENT_ID: ` ${id}`, GOOGLE_CLIENT_SECRET: secret })).toEqual({
      client: { id, secret },
    });
  });

  it.each([
    [id, undefined],
    [undefined, secret],
    ["my-client", secret],
    [id, id],
    [id, "short-secret"],
  ])("is off, and stops nothing else, when it is wrong: %s, %s", (one, other) => {
    const { client, problem } = readGoogle({
      GOOGLE_CLIENT_ID: one,
      GOOGLE_CLIENT_SECRET: other,
    });
    expect(client).toBeNull();
    expect(problem).toMatch(/GOOGLE_CLIENT_(ID|SECRET)/);
    expect(problem).not.toMatch(/GOCSPX|short-secret|my-client/);
  });
});
