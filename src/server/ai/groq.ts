import "server-only";
import { z } from "zod";
import {
  ModelError,
  type ModelFailure,
  type ModelProvider,
  type ModelStep,
  type ModelTurn,
} from "./provider";

const DEFAULT_MODEL = "openai/gpt-oss-120b";
/** The free plan counts every word sent within a minute, so little of a long conversation goes along. */
const REMEMBERED = 6;
const LONGEST_ANSWER = 1_500;
const PATIENCE = 45_000;
/** One question can take a whole minute of the free plan, so the next one may have to sit out the rest. */
const LONGEST_WAIT = 60_000;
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
        function: { name, description, parameters: allowingNull(parameters) },
      }));
      return {
        async next({ answers = [], onText, onWait, signal }): Promise<ModelStep> {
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
            { onText, onWait },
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
              input: withoutNull(parsed(input)),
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
  { onText, onWait }: Pick<Parameters<ModelTurn["next"]>[0], "onText" | "onWait">,
  signal: AbortSignal,
) {
  let temperature = 1;
  let shown = false;
  let limited = 0;
  let waited = 0;
  for (let attempt = 1; ;) {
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
      if (!response.ok || !response.body) {
        throw new Refused(
          response.status,
          await response.json().catch(() => null),
          response.headers.get("retry-after"),
        );
      }
      return await read(response.body, (delta) => {
        shown = true;
        onText(delta);
      });
    } catch (error) {
      if (error instanceof ModelError) throw error;
      if (patience.aborted) throw new ModelError("timeout", { cause: error });
      if (!(error instanceof Refused)) {
        const code = error instanceof Error ? error.name : undefined;
        throw new ModelError("unavailable", { cause: error, code });
      }
      // The time they name is when a little is allowed again, which may not be enough yet. So a limit
      // is worth asking about until the time is up, each time after a longer wait.
      const wait =
        error.wait === null ? attempt * 1_000 : Math.max(error.wait, (++limited) ** 2 * 1_000);
      if (error.wait === null) attempt++;
      else waited += wait;
      if (shown || !error.passes || attempt > ATTEMPTS || waited > LONGEST_WAIT) {
        throw new ModelError(error.reason, { code: error.code });
      }
      // Their advice for a tool request that came out wrong: ask again, a little less freely.
      if (error.garbled) temperature -= 0.3;
      else {
        if (error.wait !== null) onWait?.(Math.ceil(wait / 1000));
        await pause(wait, signal).catch((cause: unknown) => {
          throw new ModelError("timeout", { cause });
        });
      }
    }
  }
}

const errorSchema = z.object({
  error: z.object({
    code: z.string().nullish(),
    type: z.string().nullish(),
    status_code: z.number().nullish(),
    failed_generation: z.unknown().optional(),
  }),
});

/** Groq said no: before it began, or in the middle of an answer. */
class Refused extends Error {
  /** The model wrote a tool request that Groq itself could not accept. */
  readonly garbled: boolean;
  readonly code: string;
  readonly status: number;
  readonly wait: number | null;
  constructor(status: number, body: unknown, after: string | null = null) {
    super("Groq refused a request");
    const { data } = errorSchema.safeParse(body);
    this.status = data?.error.status_code ?? status;
    this.garbled =
      this.status === 422 ||
      data?.error.code === "tool_use_failed" ||
      data?.error.failed_generation !== undefined;
    this.code = `${this.status} ${data?.error.code ?? data?.error.type ?? ""}`.trim();
    this.wait = this.status === 429 ? Number(after ?? "5") * 1000 || 5_000 : null;
  }
  /** Whether asking again can help. */
  get passes() {
    return this.garbled || this.status === 429 || this.status >= 500;
  }
  get reason(): ModelFailure {
    if (this.garbled) return "unreadable";
    if (this.status === 401 || this.status === 403) return "key_refused";
    if (this.status === 413) return "too_long";
    if (this.status === 429) return (this.wait ?? 0) >= USED_UP ? "used_up" : "busy";
    return "unavailable";
  }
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
    if (error) throw new Refused(500, { error });
    if (extra?.error) throw new ModelError("unavailable", { code: `stream ${extra.error}` });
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

type Json = Record<string, unknown>;
const isObject = (value: unknown): value is Json =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/**
 * These models write null for what they leave out, and Groq refuses the whole tool request when the
 * tool did not allow that. So it is allowed here, and taken out again by `withoutNull`.
 */
function allowingNull(schema: unknown): Json {
  if (!isObject(schema)) return {};
  const required = Array.isArray(schema.required) ? schema.required : [];
  const { properties, oneOf, items } = schema;
  return {
    ...schema,
    ...(isObject(properties) && {
      properties: Object.fromEntries(
        Object.entries(properties).map(([name, property]) => {
          const inner = allowingNull(property);
          return [name, required.includes(name) ? inner : orNull(inner)];
        }),
      ),
    }),
    ...(Array.isArray(oneOf) && { oneOf: oneOf.map(allowingNull) }),
    ...(isObject(items) && { items: allowingNull(items) }),
  };
}

const orNull = (schema: Json): Json => ({
  ...schema,
  ...(typeof schema.type === "string" && { type: [schema.type, "null"] }),
  ...(Array.isArray(schema.enum) && { enum: [...schema.enum, null] }),
  ...(Array.isArray(schema.oneOf) && { oneOf: [...schema.oneOf, { type: "null" }] }),
});

function withoutNull(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(withoutNull);
  if (!isObject(value)) return value;
  return Object.fromEntries(
    Object.entries(value).flatMap(([name, part]) =>
      part === null ? [] : [[name, withoutNull(part)]],
    ),
  );
}
