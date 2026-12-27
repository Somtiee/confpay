import "server-only";
import { serverEnv } from "@/env/server";
import { anthropicProvider } from "./anthropic";
import type { ModelProvider } from "./provider";

/** The model the copilot uses, or null when nobody has set one up. Its key never leaves the server. */
export function getModelProvider(): ModelProvider | null {
  const { ANTHROPIC_API_KEY, COPILOT_MODEL } = serverEnv;
  return ANTHROPIC_API_KEY ? anthropicProvider(ANTHROPIC_API_KEY, COPILOT_MODEL) : null;
}
