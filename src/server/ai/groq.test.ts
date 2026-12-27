import { createServer, type IncomingMessage, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterEach, describe, expect, it, vi } from "vitest";
import { groqProvider } from "./groq";
import { ModelError } from "./provider";

/*
 * The adapter against a server that answers in Groq's published format. It shows what is sent and
 * how each kind of answer and failure is read. No model is involved.
 */

type Delta = { content?: string; reasoning?: string; tool_calls?: object[] };
type Reply = {
  status?: number;
  body?: unknown;
  after?: string;
  deltas?: Delta[];
  end?: string | null;
  raw?: string;
};

let server: Server | undefined;
afterEach(() => server?.close());

async function serve(...replies: Reply[]) {
  const requests: { headers: IncomingMessage["headers"]; body: Record<string, unknown> }[] = [];
  server = createServer(async (request, response) => {
    let body = "";
    for await (const part of request) body += part;
    requests.push({ headers: request.headers, body: JSON.parse(body) });
    const reply = replies[Math.min(requests.length, replies.length) - 1]!;
    if (reply.status) {
      response.writeHead(reply.status, {
        "content-type": "application/json",
        ...(reply.after ? { "retry-after": reply.after } : {}),
      });
      response.end(JSON.stringify(reply.body ?? { error: { message: "secret detail" } }));
      return;
    }
    response.writeHead(200, { "content-type": "text/event-stream" });
    const whole = reply.raw ?? stream(reply);
    // In pieces that end anywhere, as a network does.
    for (let at = 0; at < whole.length; at += 37) response.write(whole.slice(at, at + 37));
    response.end();
  });
  await new Promise<void>((ready) => server!.listen(0, "127.0.0.1", ready));
  const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  return { requests, provider: groqProvider("gsk_test", undefined, url) };
}

function stream({ deltas = [], end = "stop" }: Reply) {
  const chunk = (delta: Delta, finish_reason: string | null, more = {}) =>
    `data: ${JSON.stringify({ id: "c", choices: [{ index: 0, delta, finish_reason }], ...more })}\n\n`;
  return [
    chunk({ content: "" }, null, { x_groq: { id: "req_1" } }),
    ...deltas.map((delta) => chunk(delta, null)),
    chunk({}, end, {
      x_groq: { id: "req_1", usage: { prompt_tokens: 42, completion_tokens: 7, total_tokens: 49 } },
    }),
    "data: [DONE]\n\n",
  ].join("");
}

const call = (id: string, name: string, args: string, index = 0) => ({
  tool_calls: [{ index, id, type: "function", function: { name, arguments: args } }],
});
const begin = ({ provider }: Awaited<ReturnType<typeof serve>>, history = 0) =>
  provider.begin({
    system: "Be brief",
    tools: [{ name: "count", description: "Counts", parameters: { type: "object" } }],
    history: Array.from({ length: history }, (_, at) => ({
      author: at % 2 ? ("copilot" as const) : ("you" as const),
      text: `said ${at}`,
    })),
    message: "How many?",
  });
const quiet = { onText: () => {}, signal: new AbortController().signal };

describe("a question", () => {
  it("goes there and back through a tool", async () => {
    const api = await serve(
      { end: "tool_calls", deltas: [{ reasoning: "Count." }, call("t1", "count", '{"of":"é"}')] },
      { deltas: [{ content: "Fo" }, { content: "ur é." }] },
    );
    const turn = begin(api);
    expect(await turn.next(quiet)).toEqual({
      text: "",
      calls: [{ id: "t1", name: "count", input: { of: "é" } }],
      usage: { input: 42, output: 7 },
    });
    const heard: string[] = [];
    const second = await turn.next({
      ...quiet,
      answers: [{ id: "t1", content: '{"people":4}', failed: false }],
      onText: (text) => heard.push(text),
    });
    expect([second.text, heard]).toEqual(["Four é.", ["Fo", "ur é."]]);

    const [one, two] = api.requests;
    expect(one!.headers.authorization).toBe("Bearer gsk_test");
    expect(one!.body).toMatchObject({
      model: "openai/gpt-oss-120b",
      stream: true,
      messages: [
        { role: "system", content: "Be brief" },
        { role: "user", content: "How many?" },
      ],
      tools: [{ type: "function", function: { name: "count", parameters: { type: "object" } } }],
    });
    expect((two!.body.messages as object[]).slice(2)).toEqual([
      {
        role: "assistant",
        content: null,
        reasoning: "Count.",
        tool_calls: [
          { id: "t1", type: "function", function: { name: "count", arguments: '{"of":"é"}' } },
        ],
      },
      { role: "tool", tool_call_id: "t1", content: '{"people":4}' },
    ]);
  });

  it("puts tool requests together that come in parts, and several at once", async () => {
    const part = (index: number, args: string) => ({
      tool_calls: [{ index, function: { arguments: args } }],
    });
    const { calls } = await begin(
      await serve({
        end: "tool_calls",
        deltas: [call("a", "count", '{"of":'), call("b", "count", "", 1), part(0, '"people"}')],
      }),
    ).next(quiet);
    expect(calls).toEqual([
      { id: "a", name: "count", input: { of: "people" } },
      { id: "b", name: "count", input: {} },
    ]);
  });

  it("lets the model write null for what it leaves out, and drops it", async () => {
    const args = '{"kind":null,"amounts":{"basis":"same","each":null},"list":[{"a":null,"b":1}]}';
    const api = await serve({ end: "tool_calls", deltas: [call("t1", "pay", args)] });
    const text = { type: "string" };
    const turn = api.provider.begin({
      system: "",
      tools: [
        {
          name: "pay",
          description: "",
          parameters: {
            type: "object",
            properties: {
              kind: { type: "string", enum: ["a"] },
              amounts: {
                oneOf: [{ type: "object", properties: { basis: text }, required: ["basis"] }],
              },
              title: text,
            },
            required: ["title"],
          },
        },
      ],
      history: [],
      message: "",
    });
    expect((await turn.next(quiet)).calls[0]!.input).toEqual({
      amounts: { basis: "same" },
      list: [{ b: 1 }],
    });
    const [tool] = api.requests[0]!.body.tools as { function: { parameters: object } }[];
    expect(tool!.function.parameters).toEqual({
      type: "object",
      properties: {
        kind: { type: ["string", "null"], enum: ["a", null] },
        amounts: {
          oneOf: [
            { type: "object", properties: { basis: text }, required: ["basis"] },
            { type: "null" },
          ],
        },
        title: text,
      },
      required: ["title"],
    });
  });

  it("takes only the end of a long conversation along", async () => {
    const api = await serve({ deltas: [{ content: "Four." }] });
    await begin(api, 20).next(quiet);
    const said = (api.requests[0]!.body.messages as { content: string }[]).map(
      ({ content }) => content,
    );
    expect(said).toHaveLength(8);
    expect(said.slice(1, 3)).toEqual(["said 14", "said 15"]);
  });
});

const failureOf = async (...replies: Reply[]) => {
  const api = await serve(...replies);
  const failure = await begin(api)
    .next(quiet)
    .catch((error: unknown) => error);
  if (!(failure instanceof ModelError))
    throw new Error("It should have failed", { cause: failure });
  expect(failure.message).not.toContain("secret detail");
  return [failure.reason, api.requests.length];
};
const garbled: Reply = {
  status: 400,
  body: { error: { message: "secret detail", failed_generation: { reason: "not JSON" } } },
};
const answer: Reply = { deltas: [{ content: "Four." }] };

describe("when it does not work", () => {
  it.each([
    ["a refused key", { status: 401 }, "key_refused", 1],
    ["a request it cannot read", { status: 400 }, "unavailable", 1],
    ["too much at once", { status: 413 }, "too_long", 1],
    ["no more for a while", { status: 429, after: "90" }, "busy", 1],
    ["no more today", { status: 429, after: "860" }, "used_up", 1],
    ["a tool request that stays wrong", garbled, "unreadable", 3],
  ] as const)("says what %s means", async (_, reply, reason, asked) => {
    expect(await failureOf(reply)).toEqual([reason, asked]);
  });

  it("asks again when that can help", async () => {
    const api = await serve(garbled, { status: 429, after: "0.05" }, answer);
    const waits: number[] = [];
    const onWait = (seconds: number) => waits.push(seconds);
    expect((await begin(api).next({ ...quiet, onWait })).text).toBe("Four.");
    // Said to the person only when it is the limit that takes time.
    expect(waits).toEqual([1]);
    const [first, second] = api.requests.map(({ body }) => body.temperature as number);
    expect(second).toBeLessThan(first!);
  });

  it("keeps to a limit for as long as it takes, up to a minute", async () => {
    const limit = { status: 429, after: "0.1" };
    const api = await serve(limit, limit, limit, limit, { deltas: [{ content: "Four." }] });
    const waits: number[] = [];
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    try {
      const onWait = (seconds: number) => {
        waits.push(seconds);
        setImmediate(() => vi.advanceTimersByTime(seconds * 1000));
      };
      const { text } = await begin(api).next({ ...quiet, onWait });
      expect([text, waits]).toEqual(["Four.", [1, 4, 9, 16]]);
    } finally {
      vi.useRealTimers();
    }
  });

  it.each([
    ["length", "cut_off"],
    ["content_filter", "unreadable"],
    [null, "unreadable"],
  ])("uses nothing of an answer that ended with %s", async (end, reason) => {
    const deltas = [call("t1", "count", "{}")];
    expect(await failureOf({ end, deltas })).toEqual([reason, 1]);
  });

  it("does not take nonsense, half an answer or an error for an answer", async () => {
    expect(await failureOf({ raw: "data: {nonsense\n\n" })).toEqual(["unreadable", 1]);
    expect(await failureOf({ raw: stream(answer).slice(0, 180) })).toEqual(["unreadable", 1]);
  });

  const midway = (error: object) =>
    `event: error\ndata: ${JSON.stringify({ error: { message: "secret detail", ...error } })}\n\n`;
  it("reads what goes wrong in the middle of an answer, and tries again if nothing was shown", async () => {
    const wrong = midway({ code: "tool_use_failed", status_code: 400, failed_generation: "x" });
    const api = await serve({ raw: wrong }, answer);
    expect((await begin(api).next(quiet)).text).toBe("Four.");
    const said = stream(answer).split("\n\n").slice(0, 2).join("\n\n");
    expect(await failureOf({ raw: `${said}\n\n${wrong}` })).toEqual(["unreadable", 1]);
    expect(await failureOf({ raw: midway({ status_code: 400 }) })).toEqual(["unavailable", 1]);
  });

  it("keeps the company's code for it, and nothing else", async () => {
    const body = { error: { message: "secret detail", code: "model_not_found" } };
    const failure = begin(await serve({ status: 404, body })).next(quiet);
    await expect(failure).rejects.toMatchObject({
      reason: "unavailable",
      code: "404 model_not_found",
    });
  });

  it("stops when it is told to, also between two attempts", async () => {
    const stop = new AbortController();
    const turn = begin(await serve({ status: 429, after: "10" }));
    setTimeout(() => stop.abort(), 100);
    await expect(turn.next({ ...quiet, signal: stop.signal })).rejects.toMatchObject({
      reason: "timeout",
    });
  });
});
