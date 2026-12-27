import { beforeEach, expect, it, vi } from "vitest";
import { getModelProvider } from ".";

const env = vi.hoisted((): Record<string, string | undefined> => ({}));
vi.mock("@/env/server", () => ({ serverEnv: env }));
beforeEach(() => Object.keys(env).forEach((key) => delete env[key]));

it("has no model without a key, and never makes one up", () => {
  expect(getModelProvider()).toBeNull();
});

it("uses the company whose key is there", () => {
  env.GROQ_API_KEY = "gsk_test";
  expect(getModelProvider()).toMatchObject({ company: "Groq", model: "openai/gpt-oss-120b" });
  env.ANTHROPIC_API_KEY = "sk-ant-test";
  expect(getModelProvider()).toMatchObject({ company: "Anthropic" });
});
