import { z } from "zod";

/** `.env` files and hosts represent "not set" as an empty string. */
const emptyAsUndefined = (value: unknown) => (value === "" ? undefined : value);

const optional = <T extends z.ZodType>(schema: T) =>
  z.preprocess(emptyAsUndefined, schema.optional());

export const clientEnvSchema = z
  .object({
    NEXT_PUBLIC_SITE_URL: z.preprocess(emptyAsUndefined, z.url().default("http://localhost:3000")),
    NEXT_PUBLIC_SUPABASE_URL: optional(z.url()),
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: optional(
      z
        .string()
        .refine((key) => !key.startsWith("sb_secret_"), "is a secret key and must not be public"),
    ),
    NEXT_PUBLIC_BNB_TESTNET_RPC_URL: optional(z.url()),
    NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID: optional(z.string().regex(/^[0-9a-f]{32}$/)),
  })
  .refine(
    (env) =>
      Boolean(env.NEXT_PUBLIC_SUPABASE_URL) === Boolean(env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY),
    {
      path: ["NEXT_PUBLIC_SUPABASE_URL"],
      message: "must be set together with NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY",
    },
  );

export const serverEnvSchema = z.object({
  SUPABASE_SECRET_KEY: optional(
    z
      .string()
      .refine((key) => !key.startsWith("sb_publishable_"), "is a publishable key, not a secret"),
  ),
  /** Encrypts agreed pay and documents. Losing or changing it makes what is stored unreadable. */
  DATA_ENCRYPTION_KEY: optional(z.string().min(32, "needs at least 32 characters")),
  /** Lets the copilot use Claude. Without it, the copilot runs CONFPAY's own checks only. */
  ANTHROPIC_API_KEY: optional(
    z.string().refine((key) => key.startsWith("sk-ant-"), "does not look like an Anthropic key"),
  ),
  /** The same with an open model that Groq runs, for free within limits. */
  GROQ_API_KEY: optional(
    z.string().refine((key) => key.startsWith("gsk_"), "does not look like a Groq key"),
  ),
  /** Another model of the same provider. */
  COPILOT_MODEL: optional(z.string().regex(/^[a-z0-9][a-z0-9./-]{2,79}$/, "is not a model name")),
});

/** Both let organisations connect a Gmail account to send email from. They sign nobody in. */
const googleSchema = z.object({
  GOOGLE_CLIENT_ID: z
    .string()
    .trim()
    .regex(/^[\w-]+\.apps\.googleusercontent\.com$/, "is not a Google client ID"),
  GOOGLE_CLIENT_SECRET: z
    .string()
    .trim()
    .min(16, "is too short for a Google client secret")
    .refine((value) => !value.includes("googleusercontent"), "is a client ID, not the secret"),
});

/** Gmail is an extra. Wrong values switch it off and leave the rest of the site alone. */
export function readGoogle(values: Record<keyof z.input<typeof googleSchema>, string | undefined>) {
  if (!values.GOOGLE_CLIENT_ID && !values.GOOGLE_CLIENT_SECRET) return { client: null };
  try {
    const { GOOGLE_CLIENT_ID: id, GOOGLE_CLIENT_SECRET: secret } = parseEnv(googleSchema, values);
    return { client: { id, secret } };
  } catch (error) {
    return { client: null, problem: (error as Error).message };
  }
}

/** Parses variables, naming every invalid one without echoing its value. */
export function parseEnv<T extends z.ZodType>(schema: T, values: unknown): z.output<T> {
  const result = schema.safeParse(values);
  if (result.success) return result.data;

  const problems = result.error.issues.map(
    (issue) => `  ${issue.path.join(".")}: ${issue.message}`,
  );
  throw new Error(`Invalid environment variables:\n${problems.join("\n")}`);
}
