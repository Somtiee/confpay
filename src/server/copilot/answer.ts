import "server-only";
import type { Card, CopilotEvent } from "@/features/copilot/cards";
import { type TaskId, taskDetails } from "@/features/copilot/tasks";
import {
  ModelError,
  type ModelFailure,
  type ModelProvider,
  type Said,
  type ToolAnswer,
  type Usage,
} from "@/server/ai/provider";
import { INSTRUCTIONS } from "./instructions";
import type { ToolContext } from "./tool";
import { findTool, TOOL_SPECS } from "./tools";
import { type Recorder, type Used, runTool } from "./run-tool";

const MAX_STEPS = 8;
const MAX_TOOLS = 14;
const MAX_PROPOSALS = 3;
const PROPOSES = new Set(["create_payroll_draft", "create_message_draft"]);
const MAX_ANSWER = 12_000;

export type Emit = (event: CopilotEvent) => void;
export type Answered = {
  outcome: "answered" | "failed" | "stopped";
  failure?: string;
  /** What was said, to keep for this conversation. */
  text: string;
  usage: Usage;
};

const MODEL_NOTICES: Record<ModelFailure, string> = {
  key_refused:
    "The AI provider did not accept this site's key. Whoever runs the site has to check it. The built-in checks still work.",
  out_of_credit:
    "The AI provider account of this site has no credit left. The built-in checks still work.",
  busy: "The AI is very busy at the moment. Wait a minute and try again, or use one of the built-in checks.",
  used_up:
    "This site has used up its AI allowance for now. Try again later. The built-in checks still work.",
  too_long:
    "That is too much for the AI at once. Press Start over and ask again, or use one of the built-in checks.",
  unavailable:
    "The AI could not be reached. Try again in a moment, or use one of the built-in checks.",
  timeout: "The AI took too long to answer. Try again, or ask for one thing at a time.",
  declined:
    "The AI declined to answer this. Ask in other words, or use one of the built-in checks.",
  cut_off: "The answer became too long and was cut off. Ask for one thing at a time.",
  unreadable: "The AI's answer could not be read, so it was not used. Try again.",
};

/** Runs tools, shows what they found, and keeps what the model wrote about it apart from that. */
function worker(context: ToolContext, record: Recorder, emit: Emit) {
  let used = 0;
  let proposals = 0;
  let question: Card | null = null;
  const failures: Used[] = [];
  return {
    failures,
    async use(id: string, name: string, input: unknown): Promise<Used> {
      const label = findTool(name)?.label ?? "Looking for a tool that is not there";
      emit({ type: "step", id, label, state: "running" });
      const known = new Set(Object.keys(context.references.names));
      const result: Used =
        used++ >= MAX_TOOLS || (PROPOSES.has(name) && proposals >= MAX_PROPOSALS)
          ? {
              outcome: "refused",
              data: { status: "refused", message: "That is enough for one question. Answer now." },
              summary: "That was too much for one question. Ask for one thing at a time.",
              cards: [],
            }
          : await runTool(name, input, context, record);
      if (result.outcome === "proposed") proposals++;
      if (result.outcome === "failed" || result.outcome === "refused") failures.push(result);

      const names = Object.entries(context.references.names).filter(([code]) => !known.has(code));
      if (names.length > 0) emit({ type: "names", names: Object.fromEntries(names) });
      // A question may still be settled by the next tool. It is asked at the end, if it stands.
      question = null;
      for (const card of result.cards) {
        if (card.kind === "question") question = card;
        else emit({ type: "card", card });
      }
      emit({
        type: "step",
        id,
        label,
        state: result.outcome === "proposed" ? "done" : result.outcome,
      });
      return result;
    },
    askWhatIsOpen() {
      if (question) emit({ type: "card", card: question });
    },
  };
}

/** One of CONFPAY's own checks. No model has a part in it, and the answer says so. */
export async function runTask(
  { task, subject }: { task: TaskId; subject: { kind: "run" | "schedule"; id: string } | null },
  context: ToolContext,
  record: Recorder,
  emit: Emit,
): Promise<Answered> {
  const { tool, input, subject: takes } = taskDetails(task);
  const field = subject && takes?.[subject.kind];
  const work = worker(context, record, emit);
  const result = await work.use("1", tool, {
    ...input,
    ...(field ? { [field]: context.references.code(subject.kind, subject.id) } : {}),
  });
  const failed = result.outcome === "failed" || result.outcome === "refused";
  emit({ type: "text", delta: result.summary });
  work.askWhatIsOpen();
  emit({ type: "end", answeredBy: "checks", ok: !failed });
  return {
    outcome: failed ? "failed" : "answered",
    ...(failed ? { failure: result.outcome } : {}),
    text: result.summary,
    usage: { input: 0, output: 0 },
  };
}

/**
 * Lets a model answer: it asks for tools, gets their findings, and goes on until it has something to
 * say. It cannot reach past runTool(), and nothing it writes is acted on.
 */
export async function answer(
  {
    provider,
    history,
    message,
  }: { provider: ModelProvider; history: readonly Said[]; message: string },
  context: ToolContext,
  record: Recorder,
  emit: Emit,
  signal: AbortSignal,
): Promise<Answered> {
  const work = worker(context, record, emit);
  const usage: Usage = { input: 0, output: 0 };
  let text = "";
  let fresh = false;
  const onText = (delta: string) => {
    // Between two tools it may say something more. It gets a paragraph of its own.
    const part = text !== "" && fresh ? `\n\n${delta}` : delta;
    fresh = false;
    if (text.length + part.length > MAX_ANSWER) return;
    text += part;
    emit({ type: "text", delta: part });
  };

  try {
    const turn = provider.begin({ system: INSTRUCTIONS, tools: TOOL_SPECS, history, message });
    let answers: ToolAnswer[] | undefined;
    for (let step = 0; ; step++) {
      if (step === MAX_STEPS) throw new ModelError("cut_off");
      let waited: (() => void) | undefined;
      const reply = await turn
        .next({
          ...(answers ? { answers } : {}),
          onText,
          onWait: (seconds) => {
            const show = (state: "running" | "done") =>
              emit({
                type: "step",
                id: `wait-${step}`,
                label: `Waiting ${seconds} seconds, the AI has a limit per minute`,
                state,
              });
            show("running");
            waited = () => show("done");
          },
          signal,
        })
        .finally(() => waited?.());
      usage.input += reply.usage.input;
      usage.output += reply.usage.output;
      if (reply.calls.length === 0) {
        if (reply.text.trim() === "" && text.trim() === "") throw new ModelError("unreadable");
        break;
      }
      answers = [];
      // One after another: two that change the same thing should not race.
      for (const { id, name, input } of reply.calls) {
        const used = await work.use(id, name, input);
        answers.push({
          id,
          content: JSON.stringify(used.data),
          failed: used.outcome === "failed" || used.outcome === "refused",
        });
      }
      fresh = true;
    }
  } catch (error) {
    if (!(error instanceof ModelError)) throw error;
    const stopped = signal.aborted && signal.reason?.name !== "TimeoutError";
    console.error("[copilot] the model did not answer", { reason: error.reason, code: error.code });
    emit({
      type: "end",
      answeredBy: "model",
      ok: false,
      notice: stopped ? "You stopped this answer." : MODEL_NOTICES[error.reason],
    });
    return {
      outcome: stopped ? "stopped" : "failed",
      failure: [error.reason, error.code].filter(Boolean).join(" "),
      text,
      usage,
    };
  }

  work.askWhatIsOpen();
  // Said by CONFPAY, whatever the model made of it.
  const notice =
    work.failures.length > 0
      ? `${work.failures.length === 1 ? "One step" : `${work.failures.length} steps`} did not work: ${[...new Set(work.failures.map(({ summary }) => summary))].join(" ")}`
      : undefined;
  emit({ type: "end", answeredBy: "model", ok: true, ...(notice ? { notice } : {}) });
  return { outcome: "answered", text, usage };
}
