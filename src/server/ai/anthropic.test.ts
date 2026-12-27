import { createServer, type IncomingMessage, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterEach, describe, expect, it } from "vitest";
import { anthropicProvider } from "./anthropic";
import { ModelError } from "./provider";

/*
 * The adapter against a server that speaks the provider's protocol, so that the real SDK runs. It
 * shows what is sent and how each kind of answer and failure is read. No model is involved.
 */

type Block =
  | { type: "text"; text: string }
  | { type: "tool_use"; id: string; name: string; input: object }
  | { type: "thinking"; thinking: string; signature: string };
type Reply = { status?: number; error?: string; stop?: string; blocks?: Block[]; body?: string };

let server: Server | undefined;
afterEach(() => server?.close());

async function serve(...replies: Reply[]) {
  const requests: { headers: IncomingMessage["headers"]; body: Record<string, never> }[] = [];
  server = createServer(async (request, response) => {
    let body = "";
    for await (const part of request) body += part;
    requests.push({ headers: request.headers, body: JSON.parse(body) });
    const reply = replies[Math.min(requests.length, replies.length) - 1]!;
    if (reply.status) {
      response.writeHead(reply.status, {
        "content-type": "application/json",
        "x-should-retry": "false",
      });
      response.end(
        JSON.stringify({ type: "error", error: { type: reply.error, message: "secret detail" } }),
      );
      return;
    }
    response.writeHead(200, { "content-type": "text/event-stream" });
    response.end(reply.body ?? stream(reply));
  });
  await new Promise<void>((ready) => server!.listen(0, "127.0.0.1", ready));
  const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  return { requests, provider: anthropicProvider("sk-ant-test", "claude-opus-5-6", url) };
}

function stream({ blocks = [], stop = "end_turn" }: Reply) {
  const events: object[] = [
    {
      type: "message_start",
      message: {
        ...{ id: "msg_1", type: "message", role: "assistant", model: "claude-opus-5-6" },
        ...{ content: [], stop_reason: null, stop_sequence: null },
        usage: { input_tokens: 40, cache_read_input_tokens: 2, output_tokens: 1 },
      },
    },
  ];
  blocks.forEach((block, index) => {
    const [empty, delta] =
      block.type === "text"
        ? [
            { type: "text", text: "" },
            { type: "text_delta", text: block.text },
          ]
        : block.type === "thinking"
          ? [
              { type: "thinking", thinking: "", signature: "" },
              { type: "signature_delta", signature: block.signature },
            ]
          : [
              { ...block, input: {} },
              { type: "input_json_delta", partial_json: JSON.stringify(block.input) },
            ];
    events.push(
      { type: "content_block_start", index, content_block: empty },
      { type: "content_block_delta", index, delta },
      { type: "content_block_stop", index },
    );
  });
  events.push(
    {
      type: "message_delta",
      delta: { stop_reason: stop, stop_sequence: null },
      usage: { output_tokens: 7 },
    },
    { type: "message_stop" },
  );
  return events
    .map(
      (event) => `event: ${(event as { type: string }).type}\ndata: ${JSON.stringify(event)}\n\n`,
    )
    .join("");
}

const begin = ({ provider }: Awaited<ReturnType<typeof serve>>) =>
  provider.begin({
    system: "Be brief",
    tools: [{ name: "count", description: "Counts", parameters: { type: "object" } }],
    history: [
      { author: "you", text: "Hello" },
      { author: "copilot", text: "Hi" },
    ],
    message: "How many?",
  });
const quiet = { onText: () => {}, signal: new AbortController().signal };

describe("a question", () => {
  it("goes there and back through a tool, with what the model wrote unchanged", async () => {
    const thinking: Block = { type: "thinking", thinking: "", signature: "signed" };
    const use: Block = { type: "tool_use", id: "t1", name: "count", input: { of: "people" } };
    const api = await serve(
      { stop: "tool_use", blocks: [thinking, use] },
      { blocks: [{ type: "text", text: "Four." }] },
    );
    const turn = begin(api);
    const first = await turn.next(quiet);
    expect(first).toEqual({
      text: "",
      calls: [{ id: "t1", name: "count", input: { of: "people" } }],
      usage: { input: 42, output: 7 },
    });
    const heard: string[] = [];
    const second = await turn.next({
      ...quiet,
      answers: [{ id: "t1", content: '{"people":4}', failed: false }],
      onText: (text) => heard.push(text),
    });
    expect(second.text).toBe("Four.");
    expect(heard.join("")).toBe("Four.");

    const [one, two] = api.requests.map(({ body }) => body as Record<string, unknown>);
    expect(one).toMatchObject({
      model: "claude-opus-5-6",
      stream: true,
      system: "Be brief",
      output_config: { effort: "medium" },
      fallbacks: "default",
      tools: [{ name: "count", input_schema: { type: "object" } }],
    });
    // Settings this model refuses.
    for (const key of ["thinking", "temperature", "tool_choice"])
      expect(one).not.toHaveProperty(key);
    expect(two!.messages).toEqual([
      ...(one!.messages as object[]),
      { role: "assistant", content: [thinking, use] },
      {
        role: "user",
        content: [
          { type: "tool_result", tool_use_id: "t1", content: '{"people":4}', is_error: false },
        ],
      },
    ]);
    expect(api.requests[0]!.headers.authorization).toBe("Bearer sk-ant-test");
  });
});

const reasonOf = async (reply: Reply) => {
  const failure = await begin(await serve(reply))
    .next(quiet)
    .catch((error: unknown) => error);
  if (!(failure instanceof ModelError))
    throw new Error("It should have failed", { cause: failure });
  expect(failure.message).not.toContain("secret detail");
  return failure.reason;
};

describe("when it does not work", () => {
  it.each([
    [401, "authentication_error", "key_refused"],
    [403, "permission_error", "key_refused"],
    [402, "billing_error", "out_of_credit"],
    [429, "rate_limit_error", "busy"],
    [529, "overloaded_error", "busy"],
    [500, "api_error", "unavailable"],
    [400, "invalid_request_error", "unavailable"],
  ])("reads %i as what it means", async (status, error, reason) => {
    expect(await reasonOf({ status, error })).toBe(reason);
  });

  it.each([
    ["refusal", "declined"],
    ["max_tokens", "cut_off"],
    ["schema_enforcement_failed", "unreadable"],
  ])("uses nothing of an answer that ended with %s", async (stop, reason) => {
    const blocks: Block[] = [{ type: "tool_use", id: "t1", name: "count", input: {} }];
    expect(await reasonOf({ stop, blocks })).toBe(reason);
  });

  it("does not take nonsense for an answer", async () => {
    expect(await reasonOf({ body: "event: message_start\ndata: {nonsense\n\n" })).toBe(
      "unreadable",
    );
  });

  it("stops waiting when it is told to", async () => {
    const stop = new AbortController();
    stop.abort();
    const turn = begin(await serve({ blocks: [{ type: "text", text: "Late" }] }));
    await expect(turn.next({ ...quiet, signal: stop.signal })).rejects.toMatchObject({
      reason: "timeout",
    });
  });
});
