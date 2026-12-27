import { randomUUID } from "node:crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { CopilotEvent } from "@/features/copilot/cards";
import { getModelProvider } from "@/server/ai";
import type { ModelProvider } from "@/server/ai/provider";
import { getSession } from "@/server/auth/session";
import { toolContext } from "@/server/copilot/context";
import { finishRequest, getAiPolicy, StartRefused, startRequest } from "@/server/copilot/store";
import { contextOf, person } from "@/server/copilot/testing";
import { POST } from "./route";

vi.mock("@/env/server", () => ({ serverEnv: { DATA_ENCRYPTION_KEY: "k".repeat(44) } }));
vi.mock("@/server/ai", () => ({ getModelProvider: vi.fn() }));
vi.mock("@/server/auth/session", () => ({ getSession: vi.fn() }));
vi.mock("@/server/copilot/context", () => ({ toolContext: vi.fn() }));
vi.mock("@/server/copilot/store", () => ({
  StartRefused: class extends Error {
    constructor(readonly reason: string) {
      super(reason);
    }
  },
  startRequest: vi.fn(async () => "request-1"),
  finishRequest: vi.fn(async () => {}),
  getAiPolicy: vi.fn(async () => true),
  historyFor: vi.fn(async () => ({ said: "", history: [] })),
  recorderFor: () => async () => "action-1",
}));

const organisationId = randomUUID();
const provider = {
  id: "scripted",
  company: "Nobody",
  product: "Script",
  keeps: "Nobody keeps anything.",
  model: "script-1",
  begin: () => ({
    next: async ({ onText }: { onText: (text: string) => void }) => {
      onText("Hello");
      return { text: "Hello", calls: [], usage: { input: 5, output: 1 } };
    },
  }),
} satisfies ModelProvider;

const post = (
  body: unknown,
  headers: Record<string, string> = { "sec-fetch-site": "same-origin" },
) =>
  POST(
    new Request("https://confpay.example/app/employer/copilot/ask", {
      method: "POST",
      headers: { host: "confpay.example", ...headers },
      body: typeof body === "string" ? body : JSON.stringify(body),
    }),
  );
const message = (changes: object = {}) => ({
  organisationId,
  conversationId: randomUUID(),
  ask: { type: "message", text: "Hi" },
  ...changes,
});
const eventsOf = async (response: Response) =>
  (await response.text())
    .trim()
    .split("\n")
    .map((line) => JSON.parse(line) as CopilotEvent);

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(getModelProvider).mockReturnValue(provider);
  vi.mocked(getAiPolicy).mockResolvedValue(true);
  vi.mocked(getSession).mockResolvedValue({
    memberships: [{ workspace: "employer", organisationId, role: "payroll_manager" }],
  } as never);
  vi.mocked(toolContext).mockResolvedValue(contextOf({ staff: [person(1, "Ada Quill")] }));
});

describe("who may ask", () => {
  const refused = async (response: Response, status: number) => {
    expect(response.status).toBe(status);
    expect(startRequest).not.toHaveBeenCalled();
    expect(toolContext).not.toHaveBeenCalled();
    expect(((await response.json()) as { message: string }).message).toBeTruthy();
  };

  it("is nobody from another site", async () => {
    await refused(await post(message(), { "sec-fetch-site": "cross-site" }), 403);
    await refused(await post(message(), { origin: "https://evil.example" }), 403);
    await refused(await post(message(), {}), 403);
    expect((await post(message(), { origin: "https://confpay.example" })).status).toBe(200);
  });

  it("is nobody who is signed out", async () => {
    vi.mocked(getSession).mockResolvedValue(null);
    await refused(await post(message()), 401);
  });

  it("is nobody from another organisation, and no employee", async () => {
    await refused(await post(message({ organisationId: randomUUID() })), 403);
    vi.mocked(getSession).mockResolvedValue({
      memberships: [{ workspace: "employee", organisationId, role: "employee" }],
    } as never);
    await refused(await post(message()), 403);
  });

  it("is nobody with something else than a question", async () => {
    await refused(await post("not json"), 400);
    await refused(await post(message({ ask: { type: "task", task: "approve" } })), 400);
    await refused(await post(message({ ask: { type: "message", text: "x".repeat(2001) } })), 400);
    await refused(await post("x".repeat(1_200_001)), 413);
  });
});

describe("whether a model takes part", () => {
  it("does not without a provider, and never pretends to", async () => {
    vi.mocked(getModelProvider).mockReturnValue(null);
    const response = await post(message());
    expect(response.status).toBe(503);
    expect(await response.text()).toMatch(/No AI model is connected/);
  });

  it("does not before an owner agreed", async () => {
    vi.mocked(getAiPolicy).mockResolvedValue(false);
    expect((await post(message())).status).toBe(403);
    expect(startRequest).not.toHaveBeenCalled();
  });

  it("is not needed for a built-in check", async () => {
    vi.mocked(getModelProvider).mockReturnValue(null);
    vi.mocked(getAiPolicy).mockResolvedValue(false);
    const events = await eventsOf(await post(message({ ask: { type: "task", task: "wallets" } })));
    expect(events.at(-1)).toMatchObject({ type: "end", answeredBy: "checks", ok: true });
    expect(startRequest).toHaveBeenCalledWith(organisationId, expect.any(String), null);
  });
});

it("answers line by line, and writes down how it went", async () => {
  const response = await post(message());
  expect(response.headers.get("content-type")).toMatch(/ndjson/);
  expect(await eventsOf(response)).toEqual([
    { type: "text", delta: "Hello" },
    { type: "end", answeredBy: "model", ok: true },
  ]);
  expect(finishRequest).toHaveBeenCalledWith(
    "request-1",
    expect.objectContaining({
      outcome: "answered",
      usage: { input: 5, output: 1 },
      question: "Hi",
      answer: "Hello",
    }),
  );
});

it.each([
  ["too_fast", 429],
  ["daily_limit", 429],
  ["ai_off", 403],
] as const)("explains when the database says %s", async (reason, status) => {
  vi.mocked(startRequest).mockRejectedValueOnce(new StartRefused(reason));
  expect((await post(message())).status).toBe(status);
});

it("says that something broke, without details, and does not leave it open", async () => {
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  vi.mocked(toolContext).mockRejectedValue(new Error("Ada Quill 4321"));
  const events = await eventsOf(await post(message()));
  expect(events).toEqual([expect.objectContaining({ type: "end", ok: false, answeredBy: null })]);
  expect(JSON.stringify([events, log.mock.calls])).not.toMatch(/Ada|4321/);
  expect(finishRequest).toHaveBeenCalledWith(
    "request-1",
    expect.objectContaining({ outcome: "failed" }),
  );
  log.mockRestore();
});
