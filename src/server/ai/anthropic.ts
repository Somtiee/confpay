import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import {
  ModelError,
  type ModelFailure,
  type ModelProvider,
  type ModelStep,
  type ModelTurn,
} from "./provider";

const DEFAULT_MODEL = "claude-opus-5-6";
/** If its safety filter declines a question by mistake, another Claude model answers instead. */
const HAS_FALLBACK = /^claude-(opus|sonnet|fable|mythos)-5/;
const FALLBACK_BETA = "server-side-fallback-2026-07-01";

/** Claude, through Anthropic's own SDK. It repeats a request twice by itself when that can help. */
export function anthropicProvider(
  apiKey: string,
  model = DEFAULT_MODEL,
  baseURL = "https://api.anthropic.com",
): ModelProvider {
  // The address is given, so that nothing in the environment can send questions somewhere else.
  const client = new Anthropic({
    apiKey,
    authToken: null,
    baseURL,
    maxRetries: 2,
    timeout: 60_000,
  });
  return {
    id: "anthropic",
    company: "Anthropic",
    product: "Claude",
    keeps: "Anthropic may keep requests for up to 30 days.",
    model,
    begin({ system, tools, history, message }): ModelTurn {
      // Only ever added to: Claude's thinking is valid in the conversation that produced it.
      const messages: Anthropic.Beta.BetaMessageParam[] = [
        ...history.map(({ author, text }) => ({
          role: author === "you" ? ("user" as const) : ("assistant" as const),
          content: text,
        })),
        { role: "user", content: message },
      ];
      return {
        async next({ answers, onText, signal }): Promise<ModelStep> {
          if (answers) {
            messages.push({
              role: "user",
              content: answers.map(({ id, content, failed }) => ({
                type: "tool_result" as const,
                tool_use_id: id,
                content,
                is_error: failed,
              })),
            });
          }
          const reply = await ask(
            client,
            {
              model,
              max_tokens: 16_000,
              system,
              messages,
              tools: tools.map(({ name, description, parameters }) => ({
                name,
                description,
                input_schema: parameters as Anthropic.Beta.BetaTool.InputSchema,
              })),
              output_config: { effort: "medium" },
              cache_control: { type: "ephemeral" },
              ...(HAS_FALLBACK.test(model)
                ? { betas: [FALLBACK_BETA], fallbacks: "default" as const }
                : {}),
            },
            onText,
            signal,
          );
          messages.push({ role: "assistant", content: reply.content });
          return {
            text: reply.content
              .flatMap((block) => (block.type === "text" ? block.text : []))
              .join(""),
            calls: reply.content.flatMap((block) =>
              block.type === "tool_use"
                ? [{ id: block.id, name: block.name, input: block.input }]
                : [],
            ),
            usage: {
              input:
                reply.usage.input_tokens +
                (reply.usage.cache_creation_input_tokens ?? 0) +
                (reply.usage.cache_read_input_tokens ?? 0),
              output: reply.usage.output_tokens,
            },
          };
        },
      };
    },
  };
}

async function ask(
  client: Anthropic,
  params: Parameters<typeof client.beta.messages.stream>[0],
  onText: (delta: string) => void,
  signal: AbortSignal,
) {
  let reply: Anthropic.Beta.BetaMessage;
  try {
    const stream = client.beta.messages.stream(params, { signal });
    stream.on("text", onText);
    reply = await stream.finalMessage();
  } catch (error) {
    throw new ModelError(reasonFor(error), { cause: error });
  }
  // Anything but these two may hold half a sentence or half a tool call. None of it is used.
  if (reply.stop_reason === "end_turn" || reply.stop_reason === "tool_use") return reply;
  throw new ModelError(
    reply.stop_reason === "refusal"
      ? "declined"
      : reply.stop_reason === "schema_enforcement_failed"
        ? "unreadable"
        : "cut_off",
  );
}

function reasonFor(error: unknown): ModelFailure {
  if (
    error instanceof Anthropic.APIUserAbortError ||
    error instanceof Anthropic.APIConnectionTimeoutError
  ) {
    return "timeout";
  }
  if (
    error instanceof Anthropic.AuthenticationError ||
    error instanceof Anthropic.PermissionDeniedError
  ) {
    return "key_refused";
  }
  if (error instanceof Anthropic.RateLimitError) return "busy";
  if (error instanceof Anthropic.APIError) {
    if (error.type === "billing_error") return "out_of_credit";
    if (error.type === "overloaded_error") return "busy";
    return "unavailable";
  }
  // The SDK could not make sense of what came back.
  return "unreadable";
}
