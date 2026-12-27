import "server-only";
import { describeAction } from "@/features/copilot/trail";
import { personHref, runHref, scheduleHref } from "@/features/copilot/findings";
import { type Names, REFERENCE } from "@/features/copilot/cards";
import type { Said, Usage } from "@/server/ai/provider";
import { openText, sealingConfigured, sealText } from "@/server/sealed";
import { requireSupabase } from "@/server/supabase/client";
import { type Draft, draftSchema } from "./draft";
import type { Records } from "./records";
import { References } from "./references";
import type { Recorder } from "./run-tool";

/*
 * What the copilot writes down. Every write is a database function that checks who is calling, and
 * what was said and drafted is encrypted here before it leaves.
 */

export class StartRefused extends Error {
  constructor(readonly reason: "ai_off" | "too_fast" | "daily_limit" | "not_allowed") {
    super(reason);
  }
}

export async function startRequest(
  organisationId: string,
  conversationId: string,
  model: { id: string; model: string } | null,
): Promise<string> {
  const { data, error } = await (
    await requireSupabase()
  ).rpc("start_copilot_request", {
    target_organisation: organisationId,
    conversation: conversationId,
    by_model: model !== null,
    ...(model ? { ai_provider: model.id, ai_model: model.model } : {}),
  });
  if (!error) return data;
  const reason = error.message;
  if (
    reason === "ai_off" ||
    reason === "too_fast" ||
    reason === "daily_limit" ||
    reason === "not_allowed"
  ) {
    throw new StartRefused(reason);
  }
  throw new Error("Could not start a request", { cause: error });
}

const wordsOf = (requestId: string, author: Said["author"]) => `${requestId}/${author}`;

export async function finishRequest(
  requestId: string,
  {
    outcome,
    failure,
    usage,
    question,
    answer,
  }: {
    outcome: "answered" | "failed" | "stopped";
    failure?: string | undefined;
    usage: Usage;
    question: string;
    answer: string;
  },
) {
  const keep = (author: Said["author"], text: string) =>
    sealingConfigured && text.trim() !== "" ? sealText(wordsOf(requestId, author), text) : null;
  const said = { question: keep("you", question), answer: keep("copilot", answer) };
  const { error } = await (
    await requireSupabase()
  ).rpc("finish_copilot_request", {
    target_request: requestId,
    outcome,
    ...(failure ? { why: failure } : {}),
    tokens_in: usage.input,
    tokens_out: usage.output,
    ...(said.question ? { question: said.question } : {}),
    ...(said.answer ? { answer: said.answer } : {}),
  });
  if (error) console.error("[copilot] could not close a request", { code: error.code });
}

const draftOf = (requestId: string) => `${requestId}/draft`;

export const recorderFor =
  (requestId: string): Recorder =>
  async ({ tool, outcome, about, draft }) => {
    const { data, error } = await (
      await requireSupabase()
    ).rpc("record_copilot_action", {
      target_request: requestId,
      tool_name: tool,
      result: outcome,
      ...(about ? { about } : {}),
      ...(draft ? { draft: sealText(draftOf(requestId), JSON.stringify(draft)) } : {}),
    });
    if (error) throw new Error("Could not write down what was done", { cause: error });
    return data;
  };

// Conversations ------------------------------------------------------------------------------

type Turn = { id: string; byModel: boolean; question: string | null; answer: string | null };
const TURNS = 12;

/** A conversation, oldest first. Only whoever had it gets anything back. */
async function loadTurns(organisationId: string, conversationId: string): Promise<Turn[]> {
  if (!sealingConfigured) return [];
  const supabase = await requireSupabase();
  const { data: requests, error } = await supabase
    .from("copilot_requests")
    .select("id, answered_by")
    .eq("organisation_id", organisationId)
    .eq("conversation_id", conversationId)
    .order("started_at", { ascending: false })
    .limit(TURNS);
  if (error) throw new Error("Could not load the conversation", { cause: error });
  if (requests.length === 0) return [];
  const { data: messages, error: failure } = await supabase
    .from("copilot_messages")
    .select("request_id, author, sealed")
    .in(
      "request_id",
      requests.map(({ id }) => id),
    );
  if (failure) throw new Error("Could not load the conversation", { cause: failure });
  const words = (id: string, author: Said["author"]) => {
    const row = messages.find((one) => one.request_id === id && one.author === author);
    if (!row) return null;
    try {
      return openText(wordsOf(id, author), row.sealed);
    } catch {
      return null;
    }
  };
  return requests
    .map(({ id, answered_by }) => ({
      id,
      byModel: answered_by === "model",
      question: words(id, "you"),
      answer: words(id, "copilot"),
    }))
    .reverse();
}

/**
 * What a model is told of the conversation so far. CONFPAY's own answers can name people and runs,
 * so of those it only hears that they were given.
 */
export async function historyFor(organisationId: string, conversationId: string) {
  const turns = await loadTurns(organisationId, conversationId);
  return {
    said: turns.flatMap(({ question }) => question ?? []).join("\n"),
    history: turns.flatMap(({ byModel, question, answer }): Said[] =>
      question && answer
        ? [
            { author: "you", text: question },
            {
              author: "copilot",
              text: byModel ? answer : "(CONFPAY ran this check itself and showed the result.)",
            },
          ]
        : [],
    ),
  };
}

export type PastTurn = {
  id: string;
  question: string;
  answer: string;
  answeredBy: "model" | "checks";
};

/** The last conversation someone had here, to go on with, and what its references stand for. */
export async function getLastConversation(
  organisationId: string,
  userId: string,
  records: Records,
): Promise<{ id: string; turns: PastTurn[]; names: Names } | null> {
  const { data, error } = await (
    await requireSupabase()
  )
    .from("copilot_requests")
    .select("conversation_id")
    .eq("organisation_id", organisationId)
    .eq("user_id", userId)
    .gte("started_at", new Date(Date.now() - 24 * 3_600_000).toISOString())
    .order("started_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw new Error("Could not load the conversation", { cause: error });
  if (!data) return null;
  const id = data.conversation_id;
  const turns = (await loadTurns(organisationId, id)).flatMap(
    ({ id: turn, byModel, question, answer }): PastTurn[] =>
      question && answer
        ? [{ id: turn, question, answer, answeredBy: byModel ? "model" : "checks" }]
        : [],
  );
  if (turns.length === 0) return null;
  return { id, turns, names: await namesIn(turns, id, records) };
}

async function namesIn(turns: readonly PastTurn[], conversationId: string, records: Records) {
  const used = new Set(
    turns.flatMap(({ answer }) => [...answer.matchAll(REFERENCE)].map(([, code]) => code!)),
  );
  if (used.size === 0) return {};
  const [staff, runs, plans] = await Promise.all([
    records.staff(),
    records.runs(),
    records.schedules(),
  ]);
  const references = new References(conversationId);
  for (const { id, name } of staff) references.give("person", { id, name, href: personHref(id) });
  for (const { id, name } of runs) references.give("run", { id, name, href: runHref(id) });
  for (const { id, name } of plans) {
    references.give("schedule", { id, name, href: scheduleHref(id) });
  }
  return Object.fromEntries(Object.entries(references.names).filter(([code]) => used.has(code)));
}

// Proposals ----------------------------------------------------------------------------------

/** Takes a proposal to save it. Answers with the draft, or with why it cannot be taken. */
export async function claimDraft(actionId: string): Promise<Draft | { refused: string }> {
  const supabase = await requireSupabase();
  const action = await supabase
    .from("copilot_actions")
    .select("request_id")
    .eq("id", actionId)
    .maybeSingle();
  if (action.error) throw new Error("Could not load the draft", { cause: action.error });
  if (!action.data) return { refused: "not_allowed" };
  const { data, error } = await supabase.rpc("claim_copilot_proposal", { target_action: actionId });
  if (error) return { refused: error.message };
  return draftSchema.parse(JSON.parse(openText(draftOf(action.data.request_id), data)));
}

export async function settleDraft(
  actionId: string,
  result: "confirmed" | "discarded" | "proposed",
  saved: { runId?: string; announcementId?: string; note?: boolean } = {},
): Promise<string | null> {
  const { error } = await (
    await requireSupabase()
  ).rpc("settle_copilot_proposal", {
    target_action: actionId,
    result,
    ...(saved.runId ? { saved_run: saved.runId } : {}),
    ...(saved.announcementId ? { saved_announcement: saved.announcementId } : {}),
    ...(saved.note ? { saved_note: true } : {}),
  });
  return error?.message ?? null;
}

// The trail ----------------------------------------------------------------------------------

export async function getTrail(organisationId: string, limit = 200) {
  const { data, error } = await (
    await requireSupabase()
  )
    .from("copilot_actions")
    .select(
      "id, tool, outcome, details, run_id, created_at, decided_at, user_id, profiles(full_name), copilot_requests(answered_by, model), payroll_runs(name)",
    )
    .eq("organisation_id", organisationId)
    .order("created_at", { ascending: false })
    .limit(limit);
  if (error) throw new Error("Could not load what the copilot did", { cause: error });
  return data.map((row) => ({
    id: row.id,
    at: row.created_at,
    outcome: row.outcome,
    byModel: row.copilot_requests.answered_by === "model",
    who: row.profiles.full_name || "Someone on your team",
    userId: row.user_id,
    what: describeAction(row),
    run: row.run_id && row.payroll_runs ? { id: row.run_id, name: row.payroll_runs.name } : null,
  }));
}
export type TrailEntry = Awaited<ReturnType<typeof getTrail>>[number];

export async function getAiPolicy(organisationId: string) {
  const { data, error } = await (
    await requireSupabase()
  )
    .from("copilot_settings")
    .select("ai_enabled")
    .eq("organisation_id", organisationId)
    .maybeSingle();
  if (error) throw new Error("Could not load the copilot's settings", { cause: error });
  return data?.ai_enabled ?? false;
}
