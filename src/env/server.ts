import "server-only";
import { parseEnv, readGoogle, serverEnvSchema } from "./schema";

export const serverEnv = parseEnv(serverEnvSchema, {
  SUPABASE_SECRET_KEY: process.env.SUPABASE_SECRET_KEY,
  DATA_ENCRYPTION_KEY: process.env.DATA_ENCRYPTION_KEY,
  ANTHROPIC_API_KEY: process.env.ANTHROPIC_API_KEY,
  GROQ_API_KEY: process.env.GROQ_API_KEY,
  COPILOT_MODEL: process.env.COPILOT_MODEL,
});

export const googleEnv = readGoogle({
  GOOGLE_CLIENT_ID: process.env.GOOGLE_CLIENT_ID,
  GOOGLE_CLIENT_SECRET: process.env.GOOGLE_CLIENT_SECRET,
});
if (googleEnv.problem) console.error(`Gmail is off. ${googleEnv.problem}`);
