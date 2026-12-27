import "server-only";
import { z } from "zod";
import { ModelError, type ModelProvider, type ModelStep, type ModelTurn } from "./provider";

const DEFAULT_MODEL = "openai/gpt-oss-120b";
/** The free plan counts every word sent within a minute, so little of a long conversation goes along. */
const REMEMBERED = 6;
const LONGEST_ANSWER = 2_500;
const PATIENCE = 45_000;
/**
 * One question takes about three requests, which can be just more than a minute of the free plan
 * holds. Longer than this, someone is better off being told than waiting.
 */
const LONGEST_WAIT = 30_000;
/** Told to come back later than this, it is not the minute's allowance that is gone but the day's. */
const USED_UP = 2 * 60_000;
const ATTEMPTS = 3;

type Asked = { id: string; type: "function"; function: { name: string; arguments: string } };
type Message =
  | { role: "system" | "user"; content: string }
  | { role: "assistant"; content: string | null; reasoning?: string; tool_calls?: Asked[] }
  | { role: "tool"; tool_call_id: string; content: string };

const usageSchema = z.object({ prompt_tokens: z.number(), completion_tokens: z.number() });
const chunkSchema = z.object({
  error: z.unknown().optional(),
  choices: z
    .array(
      z.object({
        delta: z.object({
          content: z.string().nullish(),
          reasoning: z.string().nullish(),
          tool_calls: z
            .array(
              z.object({
                index: z.number(),
                id: z.string().nullish(),
                function: z
                  .object({ name: z.string().nullish(), arguments: z.string().nullish() })
                  .nullish(),
              }),
            )
            .nullish(),
        }),
        finish_reason: z.string().nullish(),
      }),
    )
    .default([]),
  x_groq: z.object({ error: z.string().nullish(), usage: usageSchema.nullish() }).nullish(),
});

/**
 * Open models that Groq runs, which it also offers for free within limits. A plain request: their
 * package would do no more for us than the few lines below.
 */
export function groqProvider(
  apiKey: string,
  model = DEFAULT_MODEL,
  baseURL = "https://api.groq.com/openai/v1",
): ModelProvider {
  return {
    id: "groq",
    company: "Groq",
    product: model.includes("gpt-oss") ? "GPT-OSS" : model,
    keeps:
      "Groq does not normally keep requests. It may store some for up to 30 days to fix a fault or look into abuse.",
    model,
    begin({ system, tools, history, message }): ModelTurn {
      const messages: Message[] = [
        { role: "system", content: system },
        ...history.slice(-REMEMBERED).map(({ author, text }) => ({
          role: author === "you" ? ("user" as const) : ("assistant" as const),
          content: text,
        })),
        { role: "user", content: message },
      ];
      const functions = tools.map(({ name, description, parameters }) => ({
        type: "function" as const,
        function: { name, description, parameters },
      }));
      return {
        async next({ answers = [], onText, signal }): Promise<ModelStep> {
          for (const { id, content } of answers) {
            messages.push({ role: "tool", tool_call_id: id, content });
          }
          const body = {
            model,
            messages,
            tools: functions,
            stream: true,
            max_completion_tokens: LONGEST_ANSWER,
            reasoning_effort: model.includes("gpt-oss") ? "medium" : undefined,
          };
          const { text, reasoning, asked, usage } = await ask(
            `${baseURL}/chat/completions`,
            apiKey,
            body,
            onText,
            signal,
          );
          messages.push({
            role: "assistant",
            content: text || null,
            // What it was thinking when it asked for a tool helps it to go on from there.
            ...(asked.length > 0 ? { tool_calls: asked, ...(reasoning ? { reasoning } : {}) } : {}),
          });
          return {
            text,
            calls: asked.map(({ id, function: { name, arguments: input } }) => ({
              id,
              name,
              input: parsed(input),
            })),
            usage,
          };
        },
      };
    },
  };
}

/** One request, repeated when that can help and nobody has been shown a word of it yet. */
async function ask(
  url: string,
  apiKey: string,
  body: object,
  onText: (delta: string) => void,
  signal: AbortSignal,
) {
  let temperature = 1;
  for (let attempt = 1; ; attempt++) {
    const patience = AbortSignal.any([signal, AbortSignal.timeout(PATIENCE)]);
    try {
      const response = await fetch(url, {
        method: "POST",
        headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
        body: JSON.stringify({ ...body, temperature }),
        signal: patience,
        cache: "no-store",
        redirect: "error",
      });
      if (response.ok && response.body) return await read(response.body, onText);

      const { status } = response;
      const garbled = status === 422 || (status === 400 && (await wroteBadly(response)));
      if (status === 401 || status === 403) throw new ModelError("key_refused");
      if (status === 413) throw new ModelError("too_long");
      const wait =
        status === 429
          ? Number(response.headers.get("retry-after") ?? "5") * 1000 || 5_000
          : attempt * 1_000;
      if (status === 429 && wait >= USED_UP) throw new ModelError("used_up");
      const helps = garbled || status === 429 || status >= 500;
      if (!helps || attempt === ATTEMPTS || wait > LONGEST_WAIT) {
        throw new ModelError(garbled ? "unreadable" : status === 429 ? "busy" : "unavailable");
      }
      // Their advice for a tool request that came out wrong: ask again, a little less freely.
      if (garbled) temperature -= 0.3;
      else await pause(wait, patience);
    } catch (error) {
      if (error instanceof ModelError) throw error;
      if (patience.aborted) throw new ModelError("timeout", { cause: error });
      throw new ModelError("unavailable", { cause: error });
    }
  }
}

/** Whether the model wrote a tool request that Groq itself could not accept. */
async function wroteBadly(response: Response) {
  const body = z
    .object({ error: z.object({ failed_generation: z.unknown() }) })
    .safeParse(await response.json().catch(() => null));
  return body.success && body.data.error.failed_generation !== undefined;
}

const pause = (time: number, signal: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    const stop = () => {
      clearTimeout(timer);
      reject(signal.reason);
    };
    const timer = setTimeout(() => {
      signal.removeEventListener("abort", stop);
      resolve();
    }, time);
    signal.addEventListener("abort", stop, { once: true });
  });

async function read(body: ReadableStream<Uint8Array>, onText: (delta: string) => void) {
  let text = "";
  let reasoning = "";
  let ended: string | null = null;
  let usage = { input: 0, output: 0 };
  const asked: Asked[] = [];
  for await (const data of events(body)) {
    const chunk = chunkSchema.safeParse(parsed(data));
    if (!chunk.success) throw new ModelError("unreadable");
    const { choices, error, x_groq: extra } = chunk.data;
    if (error || extra?.error) throw new ModelError("unavailable");
    if (extra?.usage) {
      usage = { input: extra.usage.prompt_tokens, output: extra.usage.completion_tokens };
    }
    const [choice] = choices;
    if (!choice) continue;
    const { content, reasoning: thought, tool_calls: calls } = choice.delta;
    if (content) {
      text += content;
      onText(content);
    }
    reasoning += thought ?? "";
    for (const { index, id, function: part } of calls ?? []) {
      const call = (asked[index] ??= {
        id: "",
        type: "function",
        function: { name: "", arguments: "" },
      });
      if (id) call.id = id;
      if (part?.name) call.function.name = part.name;
      call.function.arguments += part?.arguments ?? "";
    }
    ended = choice.finish_reason ?? ended;
  }
  // Anything but these two may hold half a sentence or half a tool request. None of it is used.
  if (ended === "length") throw new ModelError("cut_off");
  const whole = Array.from(asked).every((call) => call?.id && call.function.name);
  if ((ended !== "stop" && ended !== "tool_calls") || !whole) throw new ModelError("unreadable");
  // A tool without arguments may come with none at all.
  for (const { function: part } of asked) part.arguments ||= "{}";
  return { text, reasoning, asked, usage };
}

/** The data of server-sent events, one by one, up to the word that ends them. */
async function* events(body: ReadableStream<Uint8Array>) {
  const decoder = new TextDecoder();
  let rest = "";
  for await (const part of body) {
    rest += decoder.decode(part, { stream: true });
    const lines = rest.split("\n");
    rest = lines.pop() ?? "";
    for (const line of lines) {
      if (!line.startsWith("data:")) continue;
      const data = line.slice(5).trim();
      if (data === "[DONE]") return;
      yield data;
    }
  }
}

/** What it is, if it is JSON. Whoever gets `undefined` refuses it, as they do anything unexpected. */
function parsed(json: string): unknown {
  try {
    return JSON.parse(json);
  } catch {
    return undefined;
  }
}
