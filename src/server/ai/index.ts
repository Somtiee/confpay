import "server-only";
import { serverEnv } from "@/env/server";
import { anthropicProvider } from "./anthropic";
import { groqProvider } from "./groq";
import type { ModelProvider } from "./provider";

/**
 * The model the copilot uses, or null when nobody has set one up. Its key never leaves the server.
 * With both keys, the paid one was put there for a reason.
 */
export function getModelProvider(): ModelProvider | null {
  const { ANTHROPIC_API_KEY, GROQ_API_KEY, COPILOT_MODEL } = serverEnv;
  if (ANTHROPIC_API_KEY) return anthropicProvider(ANTHROPIC_API_KEY, COPILOT_MODEL);
  if (GROQ_API_KEY) return groqProvider(GROQ_API_KEY, COPILOT_MODEL);
  return null;
}
