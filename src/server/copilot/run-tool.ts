import "server-only";
import type { Draft } from "./draft";
import type { Card } from "@/features/copilot/cards";
import { type Tool, type ToolContext, ToolProblem, type ToolResult } from "./tool";
import { findTool } from "./tools";

export type Outcome = "done" | "refused" | "failed" | "proposed";
/** Writes down what was done, and keeps a draft. Answers with the name of that entry. */
export type Recorder = (entry: {
  tool: string;
  outcome: Outcome;
  about?: Record<string, string | number>;
  draft?: Draft;
}) => Promise<string>;

export type Used = {
  outcome: Outcome;
  data: Record<string, unknown>;
  summary: string;
  cards: Card[];
};

const refusal = (outcome: "refused" | "failed", message: string): Used => ({
  outcome,
  data: { status: outcome, message },
  summary: message,
  cards: [],
});

/**
 * The one way to a tool, for a model and for CONFPAY's own checks alike. Who is asking comes from
 * the session. What is asked for may come from a model, so all of it is checked here. Whatever is
 * not on the list does not exist, and what cannot be written down does not happen.
 */
export async function runTool(
  name: string,
  input: unknown,
  context: ToolContext,
  record: Recorder,
): Promise<Used> {
  const tool = findTool(name);
  // What a model made up is not kept: it could be anything.
  if (!tool) return refusal("failed", "There is no such tool.");
  const used = await attempt(tool, input, context);
  if ("proposal" in used && used.proposal) {
    const { draft, card } = used.proposal;
    const id = await record({ tool: name, outcome: "proposed", ...about(used), draft });
    return { outcome: "proposed", data: used.data, summary: used.summary, cards: [card(id)] };
  }
  await record({ tool: name, outcome: used.outcome, ...about(used) });
  return { outcome: used.outcome, data: used.data, summary: used.summary, cards: used.cards ?? [] };
}
const about = (used: Attempt) => ("about" in used && used.about ? { about: used.about } : {});

type Attempt = Used | ({ outcome: "done" } & ToolResult);
async function attempt(tool: Tool, input: unknown, context: ToolContext): Promise<Attempt> {
  if (!tool.allowed(context.may)) {
    return refusal(
      "refused",
      "This person's role does not allow that here. An owner can change roles under Settings.",
    );
  }
  const parsed = tool.input.safeParse(input);
  if (!parsed.success) {
    const fields = [...new Set(parsed.error.issues.map(({ path }) => path.join(".") || "input"))];
    return refusal("failed", `Something in the request was not understood: ${fields.join(", ")}.`);
  }
  try {
    return { outcome: "done" as const, ...(await tool.run(parsed.data as never, context)) };
  } catch (error) {
    if (error instanceof ToolProblem) return refusal("failed", error.message);
    // Never the error itself: it can carry what was looked at.
    console.error("[copilot] a tool failed", { tool: tool.name, code: codeOf(error) });
    return refusal(
      "failed",
      "This could not be loaded just now. Nothing was changed. Try again in a moment.",
    );
  }
}
function codeOf(error: unknown) {
  const cause = error instanceof Error ? error.cause : undefined;
  return typeof cause === "object" && cause !== null && "code" in cause
    ? String(cause.code)
    : error instanceof Error
      ? error.name
      : "unknown";
}
