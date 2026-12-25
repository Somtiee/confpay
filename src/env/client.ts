import { clientEnvSchema, parseEnv } from "./schema";

// Vercel provides the production domain by itself, so a deployment there works without setting ours.
// Set NEXT_PUBLIC_SITE_URL to use another domain.
const vercelDomain = process.env.NEXT_PUBLIC_VERCEL_PROJECT_PRODUCTION_URL;

// Next.js inlines NEXT_PUBLIC_* only where each name is written out in full.
export const clientEnv = parseEnv(clientEnvSchema, {
  NEXT_PUBLIC_SITE_URL:
    process.env.NEXT_PUBLIC_SITE_URL || (vercelDomain ? `https://${vercelDomain}` : undefined),
  NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
  NEXT_PUBLIC_BNB_TESTNET_RPC_URL: process.env.NEXT_PUBLIC_BNB_TESTNET_RPC_URL,
  NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID: process.env.NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID,
});

/** Null until a Supabase project is configured. */
export const supabaseConfig =
  clientEnv.NEXT_PUBLIC_SUPABASE_URL && clientEnv.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
    ? {
        url: clientEnv.NEXT_PUBLIC_SUPABASE_URL,
        publishableKey: clientEnv.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
      }
    : null;
