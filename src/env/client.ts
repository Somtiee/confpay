import { clientEnvSchema, parseEnv } from "./schema";

// Next.js inlines NEXT_PUBLIC_* only where each name is written out in full.
export const clientEnv = parseEnv(clientEnvSchema, {
  NEXT_PUBLIC_SITE_URL: process.env.NEXT_PUBLIC_SITE_URL,
  NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
  NEXT_PUBLIC_BNB_TESTNET_RPC_URL: process.env.NEXT_PUBLIC_BNB_TESTNET_RPC_URL,
});

/** Null until a Supabase project is configured. */
export const supabaseConfig =
  clientEnv.NEXT_PUBLIC_SUPABASE_URL && clientEnv.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
    ? {
        url: clientEnv.NEXT_PUBLIC_SUPABASE_URL,
        publishableKey: clientEnv.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
      }
    : null;

/** Whether both files in public/brand existed when the app started. See next.config.ts. */
export const hasLogo = process.env.NEXT_PUBLIC_HAS_LOGO === "1";
