import { beforeEach, expect, it, vi } from "vitest";
import type { CopilotEvent } from "@/features/copilot/cards";
import { TASKS, type TaskId } from "@/features/copilot/tasks";
import {
  ModelError,
  type ModelFailure,
  type ModelProvider,
  type ModelStep,
  type ToolAnswer,
} from "@/server/ai/provider";
import { answer, runTask } from "./answer";
import { INSTRUCTIONS } from "./instructions";
import { contextOf, person, plan, recorder } from "./testing";
import { findTool } from "./tools";

vi.mock("@/env/server", () => ({ serverEnv: { DATA_ENCRYPTION_KEY: "k".repeat(44) } }));

const staff = [person(1, "Ada Quill"), person(2, "Ben Marsh")];
const plans = [plan(50, "Oslo contractors", [1, 2])];
const pay = { 1: 100, 2: 200 };

type Step = Partial<ModelStep> & { wait?: number };
type Script = (Step | ModelError | ((answers: string) => Step))[];
/** A stand-in for a model, which says and asks for exactly what a test tells it to. */
function scripted(script: Script) {
  const heard: { message: string; system: string; answers: ToolAnswer[] } = {
    message: "",
    system: "",
    answers: [],
  };
  const provider: ModelProvider = {
    id: "scripted",
    company: "Nobody",
    product: "Script",
    keeps: "Nobody keeps anything.",
    model: "script-1",
    begin({ message, system }) {
      Object.assign(heard, { message, system });
      let at = 0;
      return {
        async next({ answers = [], onText, onWait }) {
          heard.answers.push(...answers);
          const entry = script[Math.min(at++, script.length - 1)]!;
          if (entry instanceof ModelError) throw entry;
          const step =
            typeof entry === "function"
              ? entry(answers.map(({ content }) => content).join("\n"))
              : entry;
          if (step.wait) onWait?.(step.wait);
          if (step.text) onText(step.text);
          return { text: "", calls: [], usage: { input: 100, output: 10 }, ...step };
        },
      };
    },
  };
  return { provider, heard };
}
const call = (name: string, input: unknown = {}, id = name) => ({ id, name, input });

async function ask(script: Script, signal = new AbortController().signal) {
  const events: CopilotEvent[] = [];
  const { provider, heard } = scripted(script);
  const { entries, record } = recorder();
  const result = await answer(
    { provider, history: [], message: "Prepare the next payroll" },
    contextOf({ staff, plans, pay }),
    record,
    (event) => events.push(event),
    signal,
  );
  const end = events.at(-1);
  if (end?.type !== "end") throw new Error("It did not end");
  return { result, events, end, heard, entries };
}
const cards = (events: CopilotEvent[]) =>
  events.flatMap((event) => (event.type === "card" ? event.card.kind : []));

beforeEach(() => {
  vi.spyOn(console, "error").mockImplementation(() => {});
});

it("goes from words to a proposal through the tools, and says so step by step", async () => {
  const { result, events, end, heard, entries } = await ask([
    { calls: [call("get_upcoming_payroll")] },
    (found) => ({
      calls: [
        call("create_payroll_draft", {
          from: "schedule",
          schedule: JSON.parse(found).schedules[0].schedule,
        }),
      ],
    }),
    { text: "The draft for [[schedule-x]] is on your screen." },
  ]);
  expect(events.map(({ type }) => type)).toEqual([
    ...["step", "names", "card", "step"],
    ...["step", "card", "step"],
    ...["text", "end"],
  ]);
  expect(cards(events)).toEqual(["paydays", "draft"]);
  expect(end).toEqual({ type: "end", answeredBy: "model", ok: true });
  expect(result).toMatchObject({ outcome: "answered", usage: { input: 300, output: 30 } });
  expect(entries.map(({ tool, outcome }) => [tool, outcome])).toEqual([
    ["get_upcoming_payroll", "done"],
    ["create_payroll_draft", "proposed"],
  ]);
  expect(heard.system).toBe(INSTRUCTIONS);
  // Nobody's name or pay was in what the model heard.
  expect(JSON.stringify(heard)).not.toMatch(/Ada|Ben|Oslo|\b100\.00|\b200\.00/);
});

it("cannot confirm, approve or pay, whatever it asks for", async () => {
  const wishes = ["confirm_proposal", "approve_payroll", "sign_transaction", "execute_payment"];
  const { entries, heard, end } = await ask([
    { calls: wishes.map((name) => call(name, { id: "action-1" })) },
    { text: "I have paid everyone." },
  ]);
  expect(entries).toEqual([]);
  expect(heard.answers.every(({ failed }) => failed)).toBe(true);
  // What the model claims does not stand alone: the application says what did not happen.
  expect(end.notice).toMatch(/4 steps did not work: There is no such tool/);
});

it("tells the model when a tool failed, and tells the person itself", async () => {
  const { heard, end, events } = await ask([
    { calls: [call("get_payroll_history", { limit: -5 })] },
    { text: "Here you go." },
  ]);
  expect(heard.answers[0]).toMatchObject({ failed: true });
  expect(events).toContainEqual(expect.objectContaining({ type: "step", state: "failed" }));
  expect(end.notice).toMatch(/One step did not work/);
});

it("asks a question once, and not when a later tool settled it", async () => {
  const open = await ask([
    { calls: [call("create_payroll_draft", { from: "scratch" })] },
    { text: "Tell me which." },
  ]);
  expect(cards(open.events)).toEqual(["question"]);
  const settled = await ask([
    { calls: [call("create_payroll_draft", { from: "scratch" })] },
    { calls: [call("create_payroll_draft", { from: "schedule" })] },
    { text: "Done." },
  ]);
  expect(cards(settled.events)).toEqual(["draft"]);
});

it("stops a model that never comes to an end", async () => {
  const { end, entries, result } = await ask([{ calls: [call("get_workforce_summary")] }]);
  expect(entries).toHaveLength(8);
  expect(result.outcome).toBe("failed");
  expect(end.ok).toBe(false);

  const many = await ask([
    { calls: Array.from({ length: 30 }, (_, n) => call("get_workforce_summary", {}, `${n}`)) },
    { text: "Done" },
  ]);
  expect(many.entries).toHaveLength(14);
  const drafts = await ask([
    {
      calls: Array.from({ length: 6 }, (_, n) =>
        call("create_payroll_draft", { from: "schedule" }, `${n}`),
      ),
    },
    { text: "Done" },
  ]);
  expect(cards(drafts.events)).toHaveLength(3);
});

it.each<[ModelFailure, RegExp]>([
  ["key_refused", /did not accept this site's key/],
  ["out_of_credit", /no credit/],
  ["busy", /very busy/],
  ["unavailable", /could not be reached/],
  ["timeout", /too long to answer/],
  ["declined", /declined/],
  ["cut_off", /cut off/],
  ["unreadable", /could not be read/],
])("explains %s and never calls it an answer", async (reason, words) => {
  const { result, end } = await ask([new ModelError(reason)]);
  expect(result).toMatchObject({ outcome: "failed", failure: reason });
  expect(end).toMatchObject({ ok: false, notice: expect.stringMatching(words) });
});

it("says that it waits for the AI company, and that the wait is over", async () => {
  const { events } = await ask([{ wait: 30, text: "Hello." }]);
  const waits = events.flatMap((event) =>
    event.type === "step" ? [event.label, event.state] : [],
  );
  expect(waits).toEqual([
    expect.stringMatching(/^Waiting 30 seconds/),
    "running",
    expect.stringMatching(/^Waiting 30 seconds/),
    "done",
  ]);
});

it("does not pass off an empty answer as one", async () => {
  expect((await ask([{}])).result).toMatchObject({ outcome: "failed", failure: "unreadable" });
});

it("knows a person who stopped it from a model that was too slow", async () => {
  const stopped = new AbortController();
  stopped.abort();
  expect((await ask([new ModelError("timeout")], stopped.signal)).result.outcome).toBe("stopped");
  const slow = new AbortController();
  slow.abort(new DOMException("", "TimeoutError"));
  expect((await ask([new ModelError("timeout")], slow.signal)).result.outcome).toBe("failed");
});

it.each(Object.keys(TASKS) as TaskId[])("runs the check “%s” without any model", async (task) => {
  const events: CopilotEvent[] = [];
  const { entries, record } = recorder();
  const context = contextOf({ staff, plans, pay, file: "Name,Amount\nAda Quill,5" });
  const result = await runTask({ task, subject: null }, context, record, (event) =>
    events.push(event),
  );
  expect(findTool(TASKS[task].tool)).toBeDefined();
  expect(result.outcome).toBe("answered");
  expect(result.text).not.toBe("");
  expect(events.at(-1)).toEqual({ type: "end", answeredBy: "checks", ok: true });
  expect(entries).toHaveLength(1);
});
