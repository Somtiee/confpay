import "server-only";
import { parseEnv, serverEnvSchema } from "./schema";

export const serverEnv = parseEnv(serverEnvSchema, {
  SUPABASE_SECRET_KEY: process.env.SUPABASE_SECRET_KEY,
  DATA_ENCRYPTION_KEY: process.env.DATA_ENCRYPTION_KEY,
});
